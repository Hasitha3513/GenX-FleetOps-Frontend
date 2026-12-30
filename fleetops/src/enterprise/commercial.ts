import { day, first, shift, stats, get, round, type Db } from '../domain.ts'
import { records, entry, ensure, type Entry } from './access.ts'
import { feature, sheet, total } from './workflow.ts'
import { included } from './assetRegister.ts'
import { asset } from './finance.ts'

export function contractDays(d: Db, c: Entry, month: string) {
  const start = month + '-01',
    end = first(start, 1)
  let active = 0,
    days = 0
  const paused = records(d, 'offHire').filter((x) => x.agreement === c.id && x.state === 'Approved')
  for (let t = start; t < end; t = shift(t, 1)) {
    days++
    if (t >= c.start && t <= c.end && !paused.some((x) => x.start <= t && t <= x.end)) active++
  }
  return { active, days }
}
export function shiftActuals(d: Db, e: Entry) {
  const runs = d.runs.filter(
    (r) =>
      r.project === e.project &&
      r.state === 'Approved' &&
      Date.parse(r.start) >= Date.parse(e.start + ':00+05:30') &&
      Date.parse(r.start) < Date.parse(e.end + ':00+05:30'),
  )
  const ids = new Set(runs.map((r) => r.id))
  const cards = records(d, 'timecard').filter((c) => ids.has(c.run) && c.state !== 'Superseded')
  const loads = records(d, 'load').filter((l) => ids.has(l.run))
  const productive = total(cards, 'working')
  const slots = records(d, 'booking').filter(
    (b) => b.project === e.project && !b.unused && b.start < e.end && b.end > e.start,
  )
  const short = (n: string, values: string[]) => Math.max(0, +n - new Set(values).size)
  return {
    vehicles: short(
      e.vehicles,
      slots.map((b) => b.vehicle),
    ),
    drivers: short(
      e.drivers,
      slots.map((b) => b.driver),
    ),
    trips: loads.length,
    tonnes: round(total(loads, 'tonnes')),
    productive: round(productive),
    waiting: round(total(cards, 'waiting')),
    idle: round(total(cards, 'idle')),
    downtime: round(
      total(
        records(d, 'downtime').filter((x) => x.shift === e.id),
        'hours',
      ),
    ),
    utilisation: round((100 * productive) / +e.hours),
  }
}
export function bridge(d: Db, id: string) {
  const profit = stats(d, { project: id }).profit
  const expense = (kind: string, key: string) =>
    total(
      records(d, kind).filter((x) => x.project === id && (kind !== 'special' || x.state === 'Approved')),
      key,
    )
  const site = expense('siteSpend', 'expenses'),
    shared = expense('allocation', 'amount'),
    extra = expense('special', 'amount')
  return [profit, site, shared, extra, round(profit - site - shared - extra)]
}
export function remittance(d: Db, p: Entry) {
  const s = entry(d, p.statement)
  const month = s?.month || p.date.slice(0, 7)
  const rows = d.vehicles
    .map((v) => {
      const t = stats(d, { vehicle: v.id, owner: p.owner, from: month + '-01', until: month + '-31' })
      const extras = total(
        records(d, 'special').filter(
          (x) =>
            x.owner === p.owner && x.month === month && x.vehicle === v.id && x.state === 'Approved',
        ),
        'amount',
      )
      return [
        v.assetLabel!,
        t.count,
        t.gross,
        t.deduction,
        extras,
        round(t.gross - t.deduction + extras),
      ]
    })
    .filter((x) => x.slice(1).some(Boolean))
  const held = total(
    records(d, 'dispute').filter((x) => x.statement === p.statement && x.state === 'Open'),
    'contested',
  )
  const earlier = total(
    records(d, 'payment').filter((x) => x.id !== p.id && x.statement === p.statement && p.statement),
    'amount',
  )
  return {
    rows,
    held,
    earlier,
    opening: Number(s?.opening || 0),
    paidAtApproval: Number(s?.paid || 0),
    statement: s?.ref || 'Advance',
    authorized: Number(s?.authorized ?? s?.payable ?? 0),
    balance: Number(p.remaining || 0),
  }
}
export const commercial = [
  feature(
    'contracts',
    'offHire',
    'Off-hire dates',
    'Pause the contract for whole calendar days. Approved pauses block dispatch and reduce the next monthly calculation.',
    'agreement:@contract start:date end:date reason',
    (d, e) => {
      const c = entry(d, e.agreement)!
      ensure(e.start >= c.start && e.end <= c.end && e.start <= e.end, 'Check agreement dates')
      ensure(
        !records(d, e.kind).some(
          (x) => x.id !== e.id && x.agreement === e.agreement && x.start <= e.end && x.end >= e.start,
        ),
        'Overlapping pause',
      )
      e.vehicle = c.vehicle
    },
    'Pending>Approved',
    (d, e) => {
      ensure(
        !d.runs.some(
          (r) =>
            r.vehicle === e.vehicle &&
            r.state !== 'Cancelled' &&
            day(r.start) <= e.end &&
            day(r.end || day()) >= e.start,
        ),
        'Run overlaps pause',
      )
      ensure(
        !records(d, 'special').some(
          (x) =>
            x.agreement === e.agreement &&
            x.month >= e.start.slice(0, 7) &&
            x.month <= e.end.slice(0, 7),
        ),
        'Adjustment already calculated',
      )
    },
  ),
  feature(
    'contracts',
    'remit',
    'Remittance advice',
    'Each payment freezes the statement reference and vehicle lines. The payment reference is the bank reference. Advances appear separately.',
    '',
    undefined,
    '',
    undefined,
    (d) => {
      const payments = records(d, 'payment')
      const data = payments.map((p) => ({ p, s: p.advice ? JSON.parse(p.advice) : remittance(d, p) }))
      return [
        sheet(
          'Payment reconciliation',
          'Date|Owner|Bank ref|Statement|Opening|Paid at approval|Authorized|Earlier payments|Held|Payment|Available after',
          data.map(({ p, s }) => [
            p.date,
            get(d.owners, p.owner)?.name || '—',
            p.ref,
            s.statement,
            s.opening,
            s.paidAtApproval,
            s.authorized,
            s.earlier,
            s.held,
            p.amount,
            s.balance,
          ]),
        ),
        sheet(
          'Vehicle breakdown',
          'Bank ref|Vehicle|Approved runs|Gross|Fuel|Adjustments|Net',
          data.flatMap(({ p, s }) => s.rows.map((r: (string | number)[]) => [p.ref, ...r])),
        ),
      ]
    },
  ),
  feature(
    'dispatch',
    'planShift',
    'Project shift plan',
    'Use one project window at a time. Bookings supply resources. Approved runs supply load tickets and working hours. Hours are the total planned fleet hours.',
    'project:project task start:datetime-local end:datetime-local vehicles:int drivers:int trips:int tonnes:num hours:positive',
    (d, e) => {
      ensure(
        e.end > e.start &&
          !records(d, e.kind).some(
            (x) => x.id !== e.id && x.project === e.project && x.start < e.end && x.end > e.start,
          ),
        'Invalid or overlapping project shift',
      )
    },
    '',
    undefined,
    (d) => [
      sheet(
        'Shift delivery',
        'Project|Shift|Vehicle shortage|Driver shortage|Trips planned|Actual trips|Tonnes planned|Actual tonnes|Planned h|Productive h|Waiting h|Idle h|Downtime h|Use %',
        records(d, 'planShift').map((e) => {
          const x = shiftActuals(d, e)
          return [
            get(d.projects, e.project)?.name || '—',
            e.start,
            x.vehicles,
            x.drivers,
            e.trips,
            x.trips,
            e.tonnes,
            x.tonnes,
            e.hours,
            x.productive,
            x.waiting,
            x.idle,
            x.downtime,
            x.utilisation,
          ]
        }),
      ),
    ],
  ),
  feature(
    'dispatch',
    'downtime',
    'Shift downtime',
    'Record unavailable hours separately from work and waiting.',
    'shift:@planShift vehicle:vehicle hours:positive reason',
    (d, e) => {
      const s = entry(d, e.shift)!
      ensure(
        get(d.vehicles, e.vehicle).project === s.project &&
          total(
            records(d, e.kind).filter((x) => x.shift === s.id),
            'hours',
          ) <= +s.hours,
        'Check site and planned hours',
      )
    },
  ),
  feature(
    'finance',
    'profitBridge',
    'Profit and asset returns',
    'Project contribution uses all project activity. Asset return follows one vehicle from acquisition across sites. Negative cost columns are recoveries.',
    '',
    undefined,
    '',
    undefined,
    (d) => [
      sheet(
        'Project contribution',
        'Project|Operating profit|Site expense|Shared|Hire adjustments|Contribution',
        d.projects.map((p) => [p.name, ...bridge(d, p.id)]),
      ),
      sheet(
        'Asset return since acquisition',
        'Vehicle|Operating profit|Overhead|Shared|Interest|Depreciation|Warranty recovered|Sale less book|Net|Capital|ROI %',
        d.vehicles.filter(included).map((v) => {
          const a = asset(d, v),
            base = records(d, 'asset').find((x) => x.vehicle === v.id)
          return [
            v.assetLabel!,
            stats(d, { vehicle: v.id, from: base?.date }).profit,
            a.extra,
            a.shared,
            a.interest,
            a.depreciation,
            a.recovery,
            a.saleNet,
            a.net,
            a.capital,
            a.roi ?? '—',
          ]
        }),
      ),
    ],
  ),
]
