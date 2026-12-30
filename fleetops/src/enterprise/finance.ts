import { day, get, round, amount, stats, active, type Db, type Vehicle } from '../domain.ts'
import { record, records, entry, ensure, type Entry } from './access.ts'
import { feature, unique, total, sheet } from './workflow.ts'
const num = (n: number) => String(round(n))
export function asset(d: Db, v: Vehicle) {
  const a = records(d, 'asset').find((x) => x.vehicle === v.id),
    s = stats(d, { vehicle: v.id, from: a?.date })
  const capital = a ? +a.price + +a.setup : 0
  const disposed = records(d, 'disposal').find((x) => x.vehicle === v.id && x.state === 'Approved')
  const months = a
    ? Math.max(
        0,
        Math.floor((Date.parse(disposed?.date || day()) - Date.parse(a.date)) / 86400000 / 30.4375),
      )
    : 0
  const depreciation = a ? round((capital - +a.residual) * Math.min(months / +a.months, 1)) : 0
  const interest = a ? Math.min(months, +a.installments) * +a.interest : 0
  const extra = total(
    records(d, 'overhead').filter((x) => x.vehicle === v.id),
    'amount',
  )
  const shared = records(d, 'allocation').reduce(
    (n, x) => n + Number(JSON.parse(x.shares)[v.id] || 0),
    0,
  )
  const recovery = total(
    records(d, 'warranty').filter((x) => x.vehicle === v.id),
    'recovered',
  )
  const tco = round(s.cost + extra + interest + shared + depreciation - recovery)
  const book = round(capital - depreciation)
  const net = round(s.revenue - tco + (disposed ? +disposed.sale - book : 0))
  return {
    extra,
    shared,
    recovery,
    saleNet: disposed ? round(+disposed.sale - book) : 0,
    capital,
    months,
    depreciation,
    interest,
    book,
    tco,
    net,
    roi: capital ? round((net * 100) / capital) : null,
    margin: s.revenue ? round((s.profit * 100) / s.revenue) : null,
    operating: s.roi,
  }
}
export function due(d: Db, invoice: Entry) {
  return round(
    +invoice.amount -
      total(
        records(d, 'credit').filter((x) => x.invoice === invoice.id),
        'amount',
      ) -
      total(
        records(d, 'collection').filter((x) => x.invoice === invoice.id),
        'amount',
      ),
  )
}
const money = (d: Db, e: Entry) => {
  unique(records(d, e.kind), e)
  const inv = entry(d, e.invoice)!
  ensure(due(d, inv) >= Number(inv.held || 0), 'Amount exceeds remaining invoice or retention')
}
export function budget(d: Db, id: string) {
  const allocated = +(records(d, 'budget').find((x) => x.project === id)?.budget || 0)
  const orders = records(d, 'order').filter(
    (x) => x.project === id && x.state === 'Approved' && !x.cancelled,
  )
  const spent =
    stats(d, { project: id }).cost +
    total(
      records(d, 'siteSpend').filter((x) => x.project === id),
      'expenses',
    ) +
    total(
      records(d, 'allocation').filter((x) => x.project === id),
      'amount',
    )
  const committed = orders.reduce(
    (n, x) =>
      n +
      +x.amount *
        (1 -
          total(
            records(d, 'receiptNote').filter((y) => y.order === x.id),
            'accepted',
          ) /
            +x.qty),
    0,
  )
  return {
    allocated,
    spent: round(spent),
    committed: round(committed),
    available: round(allocated - spent - committed),
  }
}
import { assetEntries, included, plantSheet } from './assetRegister.ts'
export const financeFeatures = [
  feature(
    'reports',
    'plantExceptions',
    'Master Plant outside Assets',
    'Current plant excluded from the Asset register. Enable company plant in Master Plant. Hired plant stays with its supplier.',
    '',
    undefined,
    '',
    undefined,
    (d) => [plantSheet(d, true)],
  ),
  feature(
    'finance',
    'asset',
    'Asset register',
    'Master Plant adds company plant automatically. Use New record to enter purchase terms once. Straight-line depreciation uses completed average months from purchase. Lease principal is excluded from cost to avoid counting capital twice.',
    'vehicle:vehicle date:date price:positive setup:num residual:num months:int:Useful_months source:Cash|Lease|Loan installments:int principal:num interest:num:Monthly_interest',
    (d, e) => {
      ensure(included(get(d.vehicles, e.vehicle)), 'Enable this company plant in Master Plant first')
      unique(records(d, e.kind), e, 'vehicle')
      ensure(
        !e.owner && +e.months > 0 && +e.residual <= +e.price + +e.setup && e.date <= day(),
        'Choose a company asset and valid terms',
      )
    },
    '',
    undefined,
    (d) => {
      const valued = new Set(assetEntries(d).map((x) => x.vehicle))
      return [
        plantSheet(d),
        sheet(
          'Asset return since purchase',
          'Plate|Capital|Depreciation|Book value|Total cost|Net|Asset ROI %|Margin %|Operating %',
          d.vehicles
            .filter((v) => included(v) && valued.has(v.id))
            .map((v) => {
              const x = asset(d, v)
              return [
                v.assetLabel!,
                x.capital,
                x.depreciation,
                x.book,
                x.tco,
                x.net,
                x.roi ?? '—',
                x.margin ?? '—',
                x.operating ?? '—',
              ]
            }),
        ),
        sheet(
          'Lease projection',
          'Vehicle|Installment|Principal|Interest|Payment',
          assetEntries(d).flatMap((x) =>
            Array.from({ length: Math.min(+x.installments, 600) }, (_, i) => [
              get(d.vehicles, x.vehicle).assetLabel!,
              i + 1,
              +x.principal,
              +x.interest,
              round(+x.principal + +x.interest),
            ]),
          ),
        ),
      ]
    },
  ),
  feature(
    'finance',
    'overhead',
    'Ownership costs',
    'Add costs outside fuel, completed jobs and parts. These feed total cost of ownership only.',
    'vehicle:vehicle type:Insurance|Driver_pay|Registration|Other ref amount:positive date:date',
    (d, e) => unique(records(d, e.kind), e),
  ),
  feature(
    'finance',
    'allocation',
    'Shared costs',
    'Freeze a proportional allocation using approved distance, hours or equal shares for the current site fleet.',
    'project:project basis:KM|HR|Equal amount:positive ref',
    (d, e) => {
      unique(records(d, e.kind), e)
      const rows = d.vehicles
        .filter((v) => v.project === e.project && (e.basis === 'Equal' || e.basis === v.unit))
        .map((v) => {
          const s = stats(d, { project: e.project, vehicle: v.id })
          return { id: v.id, units: e.basis === 'Equal' ? 1 : e.basis === 'KM' ? s.km : s.hr }
        })
        .filter((x) => x.units > 0)
      const sum = rows.reduce((n, x) => n + x.units, 0)
      ensure(sum > 0, 'No allocation basis')
      let balance = +e.amount
      e.shares = JSON.stringify(
        Object.fromEntries(
          rows.map((x, i) => {
            const portion = i === rows.length - 1 ? round(balance) : round((+e.amount * x.units) / sum)
            balance -= portion
            return [x.id, portion]
          }),
        ),
      )
    },
  ),
  feature(
    'finance',
    'scenario',
    'Replace, repair or hire',
    'Compare the same workload and horizon. Payback uses the extra capital divided by monthly operating savings.',
    'vehicle:vehicle years:int monthlyUnits:positive repair:num existingRate:num purchase:positive newRate:num residual:num hireRate:positive unitCharge:num',
    (d, e) => {
      ensure(+e.years > 0 && +e.purchase >= +e.residual, 'Check horizon or residual')
      const units = +e.years * 12 * +e.monthlyUnits
      e.keep = num(+e.repair + units * +e.existingRate)
      e.buy = num(+e.purchase + units * +e.newRate - +e.residual)
      e.hire = num(units * +e.hireRate)
      const savings = +e.monthlyUnits * (+e.existingRate - +e.newRate)
      e.paybackMonths =
        savings > 0 ? num(Math.max(0, +e.purchase - +e.repair) / savings) : 'No operating savings'
      e.hireMargin = num(units * (+e.unitCharge - +e.hireRate))
      e.lowest = ['keep', 'buy', 'hire'].sort((a, b) => +e[a] - +e[b])[0]
    },
    '',
    undefined,
    (d) => [
      sheet(
        'Scenario costs',
        'Vehicle|Keep|Buy|Hire|Months|Lowest',
        records(d, 'scenario').map((e) => [
          get(d.vehicles, e.vehicle).assetLabel!,
          +e.keep,
          +e.buy,
          +e.hire,
          e.paybackMonths,
          e.lowest,
        ]),
      ),
    ],
  ),
  feature(
    'finance',
    'disposal',
    'Asset disposal',
    'Independent approval blocks future runs and allocation. Keep sale evidence and the final meter.',
    'vehicle:vehicle date:date finalMeter:num sale:num buyer ref',
    (d, e) => {
      unique(records(d, e.kind), e, 'vehicle')
      ensure(
        included(get(d.vehicles, e.vehicle)) && e.date <= day(),
        'Select an enabled company asset and valid date',
      )
    },
    'Requested>Approved',
    (d, e) => {
      const v = get(d.vehicles, e.vehicle)
      ensure(!active(d, v.id) && v.meter <= +e.finalMeter, 'End the run or check final reading')
      v.meter = +e.finalMeter
      v.project = ''
    },
  ),
  feature(
    'finance',
    'budget',
    'Project financial plan',
    'Unreceived purchase orders count as committed. Direct operating costs, site expenses and allocations count as spent.',
    'project:project budget:positive revision',
    undefined,
    '',
    undefined,
    (d) => [
      sheet(
        'Budget control',
        'Project|Budget|Spent|Committed|Remaining',
        d.projects.map((p) => [p.name, ...Object.values(budget(d, p.id))]),
      ),
    ],
  ),
  feature(
    'finance',
    'tariff',
    'Client rate cards',
    'New work certificates use the most recent effective rate for that customer, project and task.',
    'project:project client task date:date unit:KM|HR|Tonnes|Trip rate:positive billing:Internal|External',
  ),
  feature(
    'finance',
    'cert',
    'Work certification',
    'Link an approved run to a customer. Tonnes and trips use attached load tickets.',
    'run:run tariff:@tariff engineer',
    (d, e) => {
      unique(records(d, e.kind), e, 'run')
      const r = get(d.runs, e.run),
        t = entry(d, e.tariff)!,
        tickets = records(d, 'load').filter((x) => x.run === r.id)
      ensure(
        r.state === 'Approved' && r.project === t.project && day(r.start) >= t.date,
        'Unapproved run, wrong project or inactive tariff',
      )
      ensure(
        !records(d, 'tariff').some(
          (x) =>
            x.project === t.project &&
            x.client === t.client &&
            x.task === t.task &&
            x.date > t.date &&
            x.date <= day(r.start),
        ),
        'Select current tariff',
      )
      e.vehicle = r.vehicle
      e.client = t.client
      e.billing = t.billing
      const units =
        t.unit === 'Trip'
          ? tickets.length
          : t.unit === 'Tonnes'
            ? total(tickets, 'tonnes')
            : r.unit === t.unit
              ? amount(r)
              : 0
      ensure(units > 0, 'Check units or add load tickets')
      e.units = num(units)
      e.amount = num(units * +t.rate)
    },
    'Submitted>Certified',
    undefined,
    (d) => [
      sheet(
        'Certified charge mix',
        'Project|Internal|External',
        d.projects.map((p) => [
          p.name,
          ...['Internal', 'External'].map((k) =>
            total(
              records(d, 'cert').filter(
                (x) => x.project === p.id && x.billing === k && x.state === 'Certified',
              ),
              'amount',
            ),
          ),
        ]),
      ),
    ],
  ),
  feature(
    'finance',
    'invoice',
    'Client invoices',
    'Certified external work can be invoiced only once. The statement updates for credits and receipts.',
    'certificate:@cert additional?:certificates:Other_certified_lines ref date:date due:date retention?:num:Retention_percent stage?:text',
    (d, e) => {
      unique(records(d, e.kind), e)
      const c = entry(d, e.certificate)!
      const ids = [e.certificate, ...(e.additional || '').split(',').filter(Boolean)]
      ensure(
        ids.length === new Set(ids).size && e.due >= e.date && Number(e.retention || 0) <= 100,
        'Duplicate line or invalid retention or dates',
      )
      const past = new Set(
        records(d, 'invoice')
          .filter((x) => x.id !== e.id)
          .flatMap((x) => [x.certificate, ...(x.additional || '').split(',')]),
      )
      const lines = ids.map((id) => {
        const x = entry(d, id)
        ensure(
          x?.kind === 'cert' &&
            x.state === 'Certified' &&
            x.billing === 'External' &&
            x.project === c.project &&
            x.client === c.client &&
            !past.has(x.id),
          'Use unbilled certified work from one project and client',
        )
        return {
          certificate: id,
          run: x.run,
          engineer: x.engineer,
          decision: x.decision,
          amount: x.amount,
          tariff: x.tariff,
        }
      })
      e.lines = JSON.stringify(lines)
      e.amount = num(lines.reduce((n, x) => n + +x.amount, 0))
      e.held = num((+e.amount * Number(e.retention || 0)) / 100)
      e.client = c.client
    },
    '',
    undefined,
    (d) => [
      sheet(
        'Billing evidence',
        'Invoice|Certificate|Run|Engineer|Approval|Amount',
        records(d, 'invoice').flatMap((x) =>
          (x.lines ? JSON.parse(x.lines) : [entry(d, x.certificate)])
            .filter(Boolean)
            .map((l: Entry) => [
              x.ref,
              l.certificate || x.certificate,
              l.run,
              l.engineer,
              l.decision || '—',
              l.amount,
            ]),
        ),
      ),
      sheet(
        'Receivables',
        'Invoice|Client|Stage|Amount|Retention|Collectible|Outstanding|Overdue days',
        records(d, 'invoice').map((x) => [
          x.ref,
          x.client,
          x.stage || '—',
          +x.amount,
          Number(x.held || 0),
          Math.max(0, round(due(d, x) - Number(x.held || 0))),
          due(d, x),
          due(d, x) > 0 ? Math.max(0, (Date.parse(day()) - Date.parse(x.due)) / 86400000) : 0,
        ]),
      ),
    ],
  ),
  feature(
    'finance',
    'releaseRetention',
    'Release retention',
    'Release the held amount once the client confirms the named milestone.',
    'invoice:@invoice milestone ref',
    (d, e) => {
      const inv = entry(d, e.invoice)!
      ensure(+inv.held > 0, 'No outstanding retention')
      e.amount = inv.held
      inv.held = '0'
      inv.release = e.ref
    },
  ),
  feature(
    'finance',
    'credit',
    'Credit notes',
    'Adjust billed work against the original invoice.',
    'invoice:@invoice ref amount:positive reason',
    money,
  ),
  feature(
    'finance',
    'collection',
    'Collections',
    'Apply a partial or final receipt to one invoice.',
    'invoice:@invoice ref amount:positive date:date',
    money,
  ),
  feature(
    'finance',
    'siteSpend',
    'Site & driver expenses',
    'Reconcile petty cash, tolls and advances. Positive balances are due back from the driver.',
    'project:project driver:driver ref date:date advance:num expenses:num type:Toll|Petty_cash|Travel receipt?:photo',
    (d, e) => {
      unique(records(d, e.kind), e)
      e.returnDue = num(+e.advance - +e.expenses)
    },
  ),
  feature(
    'finance',
    'batchExport',
    'Accounting & payroll',
    'Freeze a monthly batch once per project. Export the snapshot below as CSV for downstream review.',
    'project:project month:month',
    (d, e, a) => {
      ensure(
        !records(d, e.kind).some((x) => x.id !== e.id && x.project === e.project && x.month === e.month),
        'Already exported',
      )
      const s = stats(d, { project: e.project, from: e.month + '-01', until: e.month + '-31' })
      e.cost = num(s.cost)
      const runs = d.runs.filter(
        (x) => x.project === e.project && x.state === 'Approved' && day(x.start).startsWith(e.month),
      )
      const staff = new Map<string, number>()
      for (const r of runs)
        staff.set(
          r.driver,
          (staff.get(r.driver) || 0) + (Date.parse(r.end!) - Date.parse(r.start)) / 36e5,
        )
      const actor = a
      const line = (ref: string, value: string, unit: string) =>
        record(
          d,
          actor,
          'exportLine',
          { batch: e.id, project: e.project, month: e.month, ref, value, unit },
          'Pending',
        )
      line('Operating cost · ' + e.month, e.cost, 'LKR')
      let hours = 0
      for (const [driver, value] of staff) {
        line(driver + ' · ' + e.month, num(value), 'Hours')
        hours += round(value)
      }
      e.hours = num(hours)
    },
    '',
    undefined,
    (d) => [
      sheet(
        'Payroll batches',
        'ID|Project|Period|Elapsed h|Operating cost',
        records(d, 'batchExport').map((x) => [
          x.id,
          get(d.projects, x.project).name,
          x.month,
          +x.hours,
          +x.cost,
        ]),
      ),
    ],
  ),
]
