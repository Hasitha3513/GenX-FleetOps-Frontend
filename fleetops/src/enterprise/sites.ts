import { contractDays, remittance } from './commercial.ts'
import { checkClearance } from './clearance.ts'
import {
  day,
  round,
  shift,
  active,
  allocate,
  get,
  stats,
  status,
  fuelEntry,
  amount,
  type Db,
  type Vehicle,
} from '../domain.ts'
import { ensure, entry, records, type Entry } from './access.ts'
import { feature, sheet, total, unique } from './workflow.ts'
import { isClosed } from './running.ts'
const n = (v: number) => String(round(v))
const overlap = (a: Entry, b: Entry) => a.id !== b.id && a.start < b.end && b.start < a.end
function noOverlap(d: Db, e: Entry) {
  ensure(e.start < e.end, 'End must follow start')
  ensure(
    !records(d, e.kind).some(
      (x) =>
        !x.unused &&
        overlap(e, x) &&
        (x.driver === e.driver || (!!e.vehicle && e.vehicle === x.vehicle)),
    ),
    'Overlapping driver or vehicle assignment',
  )
}
import {
  ownerAccount,
  availableSettlement,
  postPayment,
  updateStatement,
  confirmStatement,
} from './payments.ts'
export { ownerAccount } from './payments.ts'
function statements(d: Db) {
  const m = day().slice(0, 7)
  return [
    sheet(
      'Owner balances · ' + m,
      'Owner|Opening|Gross|Fuel|Extras|Net|Paid|Outstanding',
      d.owners.map((o) => [o.name, ...Object.values(ownerAccount(d, o.id, m))]),
    ),
    sheet(
      'Approved statements · available to pay',
      'Owner|Reference|Period|Approved balance|Available LKR',
      records(d, 'statement')
        .filter((x) => x.state === 'Approved')
        .map((x) => [
          get(d.owners, x.owner)?.name || '',
          x.ref,
          x.month,
          +x.balance,
          availableSettlement(d, x),
        ]),
    ),
    sheet(
      'Contract vehicles',
      'Plate|Owner|Project|Rate|Meter',
      d.vehicles
        .filter((v) => v.owner)
        .map((v) => [
          v.assetLabel!,
          get(d.owners, v.owner)?.name || '',
          get(d.projects, v.project)?.name || '—',
          v.hire,
          v.unit,
        ]),
    ),
  ]
}
function tank(d: Db, id: string) {
  const t = entry(d, id)
  ensure(t?.kind === 'tank', 'Invalid tank')
  return t
}
export function requireReceipt(image?: string) {
  ensure(
    image && /^data:image\/jpeg;base64,\/9j\/[a-z0-9+/]+=*$/i.test(image),
    'Attach the station receipt photo before posting',
  )
}
function issueVoucher(d: Db, e: Entry) {
  const r = get(d.runs, e.run),
    v = get(d.vehicles, e.vehicle)
  ensure(
    !e.issue && r && v.project === e.project && v.owner === e.owner,
    'Check vehicle assignment and prior issue',
  )
  ensure(!isClosed(d, e.date.slice(0, 7), e.project), 'Fuel period closed')
  const t = e.payer === 'Site' ? tank(d, e.tank) : null
  if (t) {
    ensure(
      t.grade === e.grade && t.project === e.project && +t.level >= +e.litres,
      'Wrong grade, site or quantity',
    )
    e.price = t.price
  } else requireReceipt(e.receipt)
  fuelEntry(
    d,
    e.project,
    e.vehicle,
    e.payer === 'Owner' ? 'Owner' : 'Station',
    +e.litres,
    +e.price,
    e.date,
    r.id,
  )
  if (t) t.level = n(+t.level - +e.litres)
  d.fuel[0].voucher = e.id
  e.terms = r.included ? 'Included' : 'Deduct'
  e.deducted = n(e.payer !== 'Owner' && r.owner && !r.included ? +e.price * +e.litres : 0)
  e.issue = d.fuel[0].id
}
export function usage(d: Db, v: Vehicle) {
  const fills = records(d, 'voucher')
    .filter((x) => !!x.issue && x.state !== 'Reversed' && x.vehicle === v.id && x.full === 'Yes')
    .sort((a, b) => +b.meter - +a.meter)
  const span = fills.length > 1 ? +fills[0].meter - +fills[1].meter : 0
  const l = span
    ? total(
        records(d, 'voucher').filter(
          (x) =>
            !!x.issue &&
            x.state !== 'Reversed' &&
            x.vehicle === v.id &&
            +x.meter > +fills[1].meter &&
            +x.meter <= +fills[0].meter,
        ),
        'litres',
      )
    : 0
  const s = stats(d, { vehicle: v.id })
  return [
    v.assetLabel!,
    v.unit === 'KM' ? 'KM/L' : 'L/HR',
    v.unit === 'KM' ? s.km : s.hr,
    s.litres,
    v.unit === 'KM' ? (s.litres ? round(s.km / s.litres) : '—') : s.hr ? round(s.litres / s.hr) : '—',
    l ? round(v.unit === 'KM' ? span / l : l / span) : 'Need two fills',
  ]
}
export const sitesFeatures = [
  feature(
    'dispatch',
    'request',
    'Vehicle requests',
    'Authorize the work and duration before allocating a vehicle.',
    'project:project type task start:datetime-local end:datetime-local previous?:@request',
    (d, e, a) => {
      ensure(e.start < e.end, 'Check dates')
      if (e.previous) {
        const old = entry(d, e.previous)!
        ensure(
          old.id !== e.id && old.by === a.id && old.project === e.project && old.state === 'Returned',
          'Select your returned request',
        )
        old.state = 'Superseded'
        e.previousDecision = old.reason
      }
    },
    'Requested>Approved',
  ),
  feature(
    'dispatch',
    'shift',
    'Shift roster',
    'Record qualifications, leave and rest. A blocked shift prevents a booking.',
    'driver:driver project:project start:datetime-local end:datetime-local eligibility:Qualified|Leave|Unqualified|Rest class',
    noOverlap,
  ),
  feature(
    'dispatch',
    'booking',
    'Booking calendar',
    'Choose a vehicle and driver. Overlapping bookings, leave and unqualified shifts are blocked.',
    'vehicle:vehicle driver:driver request?:@request start:datetime-local end:datetime-local task',
    (d, e) => {
      noOverlap(d, e)
      checkClearance(d, get(d.vehicles, e.vehicle), e.driver, e.start, e.end)
      if (e.request) {
        const r = entry(d, e.request)
        ensure(
          r?.state === 'Approved' && r.project === e.project && r.start <= e.start && r.end >= e.end,
          'Use an approved matching request window',
        )
      }
    },
    '',
    undefined,
    (d) => [
      sheet(
        'Scheduled assignments',
        'Planned start|Planned end|Vehicle|Driver|Task|Run ID|Actual start (UTC)|Actual end (UTC)|Outcome',
        records(d, 'booking')
          .sort((a, b) => a.start.localeCompare(b.start))
          .map((x) => [
            x.start,
            x.end,
            get(d.vehicles, x.vehicle)?.assetLabel! || '',
            get(d.drivers, x.driver)?.name || '',
            x.task,
            x.run || '—',
            get(d.runs, x.run)?.start || '—',
            get(d.runs, x.run)?.end || '—',
            x.unused || get(d.runs, x.run)?.state || 'Scheduled',
          ]),
      ),
    ],
  ),
  feature(
    'dispatch',
    'handover',
    'Site handover',
    'Receiving staff confirm the condition before project allocation changes.',
    'vehicle:vehicle destination:project meter:num level:num:Litres damage photo?:photo',
    (d, e) => {
      ensure(
        e.destination !== e.project && !active(d, e.vehicle),
        'Select an idle vehicle and another site',
      )
      ensure(+e.meter >= get(d.vehicles, e.vehicle).meter, 'Meter regression')
    },
    'In transit>Received',
    (d, e) => {
      const v = get(d.vehicles, e.vehicle)
      ensure(v.project === e.project && v.meter <= +e.meter, 'Vehicle has changed')
      allocate(d, e.vehicle, e.destination)
      v.meter = +e.meter
    },
  ),
  feature(
    'dispatch',
    'load',
    'Load tickets',
    'Manual or simulated scale inputs. Net tonnes and project cost per unit recalculate on save.',
    'run:run material pickup drop gross:positive:Gross_kg tare:num:Tare_kg volume:positive:Volume_m³ scale:Manual|Simulated ref',
    (d, e) => {
      unique(records(d, e.kind), e)
      ensure(+e.gross > +e.tare, 'Gross must exceed tare')
      const r = get(d.runs, e.run)
      e.vehicle = r.vehicle
      e.project = r.project
      e.tonnes = String((+e.gross - +e.tare) / 1000)
    },
    '',
    undefined,
    (d) => [
      sheet(
        'Output costs · all time',
        'Site|Tickets|Tonnes|m³|Rs/trip|Rs/t|Rs/m³',
        d.projects.map((p) => {
          const list = records(d, 'load').filter((x) => x.project === p.id),
            cost = stats(d, { project: p.id }).cost,
            t = total(list, 'tonnes'),
            m = total(list, 'volume')
          return [
            p.name,
            list.length,
            t,
            m,
            ...[list.length, t, m].map((x) => (x ? round(cost / x) : '—')),
          ]
        }),
      ),
    ],
  ),
  feature(
    'dispatch',
    'compare',
    'Transfer vs hire',
    'Compare relocation and running costs with an outside quotation.',
    'project:project vehicle:vehicle transfer:num units:positive runningRate:num hireRate:positive',
    (d, e) => {
      ensure(status(d, get(d.vehicles, e.vehicle)) === 'Available', 'Choose an available vehicle')
      e.saving = n(+e.units * (+e.hireRate - +e.runningRate) - +e.transfer)
      e.choice = +e.saving > 0 ? 'Transfer' : 'Hire'
    },
    '',
    undefined,
    (d) => [
      sheet(
        'Available capacity',
        'Plate|Site|Type',
        d.vehicles
          .filter((v) => status(d, v) === 'Available')
          .map((v) => [v.assetLabel!, get(d.projects, v.project)?.name || '', v.model]),
      ),
    ],
  ),
  feature(
    'contracts',
    'contract',
    'Hire agreements',
    'Rates apply to new runs in the inclusive date range. Minimums and special charges are settled separately.',
    'vehicle:vehicle ref start:date end:date rate:positive minimum:num overtime:num standby:num daily:num monthly:num fuelPolicy:Deduct|Included previous?:@contract:Amends_agreement',
    (d, e) => {
      unique(records(d, e.kind), e)
      ensure(e.owner && e.end >= e.start, 'Choose a hired vehicle and valid term')
      const prior = entry(d, e.previous)
      if (prior) {
        ensure(
          prior.vehicle === e.vehicle &&
            e.start > prior.start &&
            e.start <= prior.end &&
            !d.runs.some((r) => r.contract === prior.id && day(r.start) >= e.start),
          'Amend only unused future dates of this agreement',
        )
        ensure(
          !['special', 'offHire'].some((k) =>
            records(d, k).some((x) => x.agreement === prior.id && (x.end || x.month + '-31') >= e.start),
          ),
          'Existing adjustment or pause conflicts',
        )
      }
      ensure(
        !records(d, e.kind).some(
          (x) =>
            x.id !== e.id &&
            x.id !== prior?.id &&
            x.vehicle === e.vehicle &&
            e.start <= x.end &&
            x.start <= e.end,
        ),
        'Contract dates overlap',
      )
      if (prior) {
        prior.originalEnd = prior.end
        prior.end = shift(e.start, -1)
        prior.successor = e.id
      }
    },
  ),
  feature(
    'contracts',
    'special',
    'Special charges',
    'Calculate agreed minimum, day, month, standby, breakdown and overtime adjustments against metered hire.',
    'agreement:@contract month:month basis:Meter|Day|Month days:int overtime:num standby:num breakdown:num:Breakdown_credit',
    (d, e) => {
      const c = entry(d, e.agreement)!
      e.vehicle = c.vehicle
      ensure(
        e.month >= c.start.slice(0, 7) &&
          e.month <= c.end.slice(0, 7) &&
          !isClosed(d, e.month, e.project),
        'Outside contract or closed month',
      )
      ensure(
        !records(d, e.kind).some(
          (x) => x.id !== e.id && e.month === x.month && e.agreement === x.agreement,
        ),
        'Already calculated',
      )
      const list = d.runs.filter(
        (x) => x.contract === c.id && x.state === 'Approved' && day(x.start).startsWith(e.month),
      )
      const base = list.reduce((s, r) => s + amount(r) * r.hire, 0)
      const { active, days } = contractDays(d, c, e.month)
      ensure(e.basis !== 'Day' || +e.days <= active, 'Exceeds active hire days')
      e.eligibleDays = String(active)
      e.calendarDays = String(days)
      e.amount = n(
        (e.basis === 'Day'
          ? +e.days * +c.daily
          : e.basis === 'Month'
            ? (+c.monthly * active) / days
            : Math.max(base, (+c.minimum * +c.rate * active) / days)) -
          base +
          +e.overtime * +c.overtime +
          +e.standby * +c.standby -
          +e.breakdown,
      )
    },
    'Pending>Approved',
  ),
  feature(
    'contracts',
    'payment',
    'Advances & payments',
    'Advances use the monthly owner limit from Settings. Partial or final payments require an approved statement. Open disputes reduce the available balance.',
    'owner:owner ref date:date type:Advance|Partial|Settlement statement?:@statement:Approved_statement amount:positive',
    (d, e) => {
      unique(records(d, e.kind), e)
      postPayment(d, e)
      e.advice = JSON.stringify(remittance(d, e))
    },
    '',
    undefined,
    statements,
  ),
  feature(
    'contracts',
    'statement',
    'Invoice matching',
    'Check owner invoices against recorded fuel, usage and approved adjustments before sign-off.',
    'owner:owner month:month ref billed:num',
    (d, e) => {
      unique(records(d, e.kind), e)
      updateStatement(d, e)
    },
    'Submitted>Approved',
    confirmStatement,
  ),
  feature(
    'portal',
    'dispute',
    'My statements',
    'Select a statement and specify the amount under dispute. The undisputed balance remains visible.',
    'statement:@statement contested:positive reason',
    (d, e) => {
      const s = entry(d, e.statement)!
      const held = total(
        records(d, 'dispute').filter((x) => x.id !== e.id && x.statement === s.id && x.state === 'Open'),
        'contested',
      )
      ensure(+e.contested + held <= +s.billed, 'Exceeds invoice')
      if (s.state === 'Approved')
        ensure(
          +e.contested +
            held +
            total(
              records(d, 'payment').filter((x) => x.statement === s.id),
              'amount',
            ) <=
            Number(s.authorized ?? s.balance),
          'Dispute exceeds unpaid statement',
        )
      e.undisputed = n(+s.billed - +e.contested - held)
    },
    'Open>Resolved',
    (_, e, a) => ensure(a.role !== 'Owner', 'An accounts reviewer must resolve this'),
    (d) => [
      ...statements(d),
      sheet(
        'My payment history',
        'Date|Reference|Paid',
        records(d, 'payment').map((e) => [e.date, e.ref, +e.amount]),
      ),
      sheet(
        'Hire terms',
        'Reference|Start|End|Rate',
        records(d, 'contract').map((e) => [e.ref, e.start, e.end, +e.rate]),
      ),
    ],
  ),
  feature(
    'energy',
    'tank',
    'Additional tanks',
    'Use the original project tank in Fuel management. Additional tanks track grade, litre capacity and weighted unit value.',
    'project:project name grade:Diesel|Petrol|Kerosene capacity:positive level:num price:positive',
    (d, e) => {
      ensure(+e.level <= +e.capacity, 'Above capacity')
      const p = get(d.projects, e.project)
      ensure(
        (p.storage?.name || 'Main tank').toLowerCase() !== e.name.toLowerCase() &&
          !records(d, 'tank').some(
            (t) =>
              t.id !== e.id && t.project === e.project && t.name.toLowerCase() === e.name.toLowerCase(),
          ),
        'Tank name already used at this site.',
      )
    },
    '',
    undefined,
    (d) => [
      sheet(
        'Stock and refill forecast',
        'Tank|Stock L|L/day · 30d|Days left|Order L · 7 days',
        d.projects.map((p) => {
          const rate =
            d.fuel
              .filter((x) => x.project === p.id && x.source === 'Tank' && x.day >= shift(day(), -29))
              .reduce((n, x) => n + x.qty, 0) / 30
          return [
            p.name,
            p.level,
            round(rate),
            rate ? round(p.level / rate) : '—',
            round(Math.max(0, Math.min(p.cap, rate * 7) - p.level)),
          ]
        }),
      ),
    ],
  ),
  feature(
    'energy',
    'receipt',
    'Tanker receipts',
    'Receive actual litres, compare the waybill and recalculate weighted price.',
    'tank:@tank ref expected:positive actual:positive price:positive receivedBy',
    (d, e) => {
      unique(records(d, e.kind), e)
      const t = tank(d, e.tank),
        level = +t.level + +e.actual
      ensure(level <= +t.capacity, 'Insufficient capacity')
      t.price = n((+t.level * +t.price + +e.actual * +e.price) / level)
      t.level = n(level)
      e.shortage = n(+e.expected - +e.actual)
    },
  ),
  feature(
    'energy',
    'tankMove',
    'Tank transfers',
    'Dispatch stock first. A second user confirms receipt and measured losses.',
    'tank:@tank target:@tank sent:positive',
    (d, e) => {
      const t = tank(d, e.tank),
        to = tank(d, e.target)
      ensure(t.project && t.project === to.project, 'Use Project transfers for cross-project fuel.')
      ensure(
        t.id !== to.id && t.grade === to.grade && +e.sent <= +t.level,
        'Check grade, quantity and destination',
      )
      e.price = t.price
      t.level = n(+t.level - +e.sent)
    },
    'Dispatched>Received',
    (d, e) => {
      const t = tank(d, e.target),
        level = +t.level + +e.received
      ensure(level <= +t.capacity, 'Insufficient capacity')
      if (level) t.price = n((+t.price * +t.level + +e.price * +e.received) / level)
      t.level = n(level)
    },
  ),
  feature(
    'energy',
    'dip',
    'Dip & pump check',
    'Compare a physical reading to the book balance and the pump register to reported issues.',
    'project:project tank?:@tank dip:num pumpStart:num pumpEnd:num issues:num calibration:date',
    (d, e) => {
      const t = e.tank ? tank(d, e.tank) : get(d.projects, e.project)
      ensure(!e.tank || tank(d, e.tank).project === e.project, 'Wrong site')
      ensure(+e.pumpEnd >= +e.pumpStart, 'Pump regression')
      e.book = String(t.level)
      e.variance = n(+e.dip - +t.level)
      e.pumpGap = n(+e.pumpEnd - +e.pumpStart - +e.issues)
    },
    'Counted>Verified',
  ),
  feature(
    'energy',
    'voucher',
    'Fuel vouchers',
    'Link an issue to one run. For an extra tank choose Site and its matching grade. Station and Owner require a receipt. Over-capacity vouchers stay on hold until another reviewer approves or cancels them.',
    'run:run ref payer:Station|Owner|Site station tank?:@tank grade:Diesel|Petrol|Kerosene litres:positive price:positive meter:num full:Yes|No capacity:positive receipt?:photo',
    (d, e) => {
      unique(records(d, e.kind), e)
      const r = get(d.runs, e.run)
      e.vehicle = r.vehicle
      e.project = r.project
      e.owner = r.owner
      ensure(r.state !== 'Cancelled', 'Cancelled run')
      e.contract = r.contract || ''
      e.terms = r.included ? 'Included' : 'Deduct'
      const last = records(d, e.kind).find(
        (x) => x.id !== e.id && x.vehicle === e.vehicle && x.issue && x.state !== 'Reversed',
      )
      e.flag =
        +e.litres > +e.capacity
          ? 'Above capacity'
          : last && +e.meter <= +last.meter
            ? 'Meter check'
            : last?.date === e.date
              ? 'Repeat fill'
              : 'Normal'
      if (e.payer === 'Site') {
        const t = tank(d, e.tank)
        ensure(t.grade === e.grade && t.project === e.project, 'Wrong grade or project')
      } else {
        ensure(!e.tank, 'Choose Site for a tank issue')
        requireReceipt(e.receipt)
        ensure(e.payer !== 'Owner' || e.owner, 'Owner-paid fuel requires a hired vehicle')
      }
      ensure(!isClosed(d, e.date.slice(0, 7), e.project), 'Fuel period closed')
      if (e.flag === 'Above capacity') return
      e.state = 'Posted'
      issueVoucher(d, e)
    },
    'Held>Approved',
    issueVoucher,
    (d) => [
      sheet(
        'Efficiency',
        'Plate|Unit|Usage|Litres|Overall|Full to full',
        d.vehicles.map((v) => usage(d, v)),
      ),
      sheet(
        'Check before settlement',
        'Voucher|Date|Flag',
        records(d, 'voucher')
          .filter((x) => x.flag !== 'Normal' && !['Reversed', 'Approved'].includes(x.state))
          .map((x) => [x.ref, x.date, x.flag]),
      ),
    ],
  ),
  feature(
    'energy',
    'reverse',
    'Correct fuel',
    'Reverse one voucher, restore its tank balance and remove its cost and deduction. Post the corrected amount separately.',
    'voucher:@voucher reason',
    (d, e) => {
      const v = entry(d, e.voucher)!
      if (v.state === 'Held') {
        v.state = 'Reversed'
        return
      }
      const f = get(d.fuel, v.issue)
      ensure(f, 'No posted voucher to reverse')
      ensure(!f.void && !isClosed(d, f.day.slice(0, 7), f.project), 'Closed period or already reversed')
      if (v.payer === 'Site') {
        const t = tank(d, v.tank)
        ensure(+t.level + f.qty <= +t.capacity, 'Tank would overflow')
        t.level = n(+t.level + f.qty)
      }
      v.state = 'Reversed'
      f.void = true
    },
  ),
]
