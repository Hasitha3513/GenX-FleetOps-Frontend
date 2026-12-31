import { amount, day, get, round, type Db } from '../domain.ts'
import { canAct, ensure, entry, records, mayReview } from './access.ts'
import { feature, sheet } from './workflow.ts'
import { isClosed } from './periods.ts'

function tally(d: Db, p: string, date: string) {
  const runs = d.runs.filter((r) => r.project === p && day(r.start) === date && r.state !== 'Cancelled')
  const sum = (unit: string) =>
    round(runs.filter((r) => r.unit === unit).reduce((n, r) => n + amount(r), 0))
  return {
    km: sum('KM'),
    hr: sum('HR'),
    count: runs.length,
    pending: runs.filter((r) => r.state !== 'Approved').length,
  }
}
export function dailyChecks(d: Db, project: string, month: string) {
  const days = new Set([
    ...d.runs.filter((r) => r.project === project).map((r) => day(r.start)),
    ...['booking', 'dailySheet', 'planShift'].flatMap((k) =>
      records(d, k)
        .filter((e) => e.project === project)
        .map((e) => (e.start || e.date).slice(0, 10)),
    ),
  ])
  return [...days]
    .filter((x) => x.startsWith(month))
    .sort()
    .map((date) => {
      const s = records(d, 'dailySheet').find((x) => x.project === project && x.date === date)
      const t = tally(d, project, date)
      const missing = records(d, 'booking').filter(
        (x) => x.project === project && x.start.startsWith(date) && !x.run && !x.unused,
      ).length
      const variance = s
        ? [round(t.km - Number(s.km)), round(t.hr - Number(s.hr)), t.count - Number(s.count)]
        : []
      const status = !s
        ? 'Missing sheet'
        : t.pending || missing || variance.some(Boolean)
          ? 'Unresolved'
          : 'Balanced'
      return { date, reviewer: s?.reviewedBy || '—', ...t, missing, variance, status }
    })
}
export const dispatchOps = [
  feature(
    'dispatch',
    'unused',
    'Unused booking',
    'Release an unused slot and keep the reason on the schedule.',
    'booking:@booking reason',
    (d, e) => {
      const b = entry(d, e.booking)!
      ensure(!b.run && !b.unused, 'Slot already accounted for')
      ensure(!isClosed(d, b.start.slice(0, 7), b.project), 'Period closed')
      b.unused = e.reason
      b.state = 'Unused'
    },
  ),
  feature(
    'field',
    'abort',
    'Zero-use cancellation',
    'Request cancellation of an open run without movement. A separate supervisor confirms it in the Driver desk.',
    'run:run reason',
    (d, e) => {
      const r = get(d.runs, e.run)
      ensure(r.state === 'Running' && (!e.driver || e.driver === r.driver), 'Choose your open run')
      ensure(
        !records(d, 'abort').some((x) => x.run === e.run && x.id !== e.id && x.state === 'Requested'),
        'Already requested',
      )
      Object.assign(e, {
        project: r.project,
        driver: r.driver,
        vehicle: r.vehicle,
        original: String(r.from),
      })
    },
    'Requested>Approved',
    (d, e, a) => {
      const r = get(d.runs, e.run)
      ensure(mayReview(a, d, r) && r.maker !== a.id, 'Independent assigned supervisor required')
      ensure(
        r.state === 'Running' &&
          r.from === +e.original &&
          !isClosed(d, day(r.start).slice(0, 7), r.project),
        'Run changed or closed',
      )
      Object.assign(r, {
        state: 'Cancelled',
        to: r.from,
        end: new Date().toISOString(),
        review: a.name,
        reviewed: new Date().toISOString(),
        reason: e.reason,
      })
    },
  ),
  feature(
    'dispatch',
    'requestDecision',
    'Request returns and cancellations',
    'Return to the requester for revision or cancel an unused request. Resubmit through Vehicle requests using the returned request as the previous version.',
    'request:@request action:Return|Cancel reason',
    (d, e, a) => {
      const r = entry(d, e.request)!
      ensure(['Requested', 'Returned'].includes(r.state), 'Only open requests can be changed')
      if (e.action === 'Return')
        ensure(
          r.state === 'Requested' && r.by !== a.id && canAct(a, d, 'approve'),
          'Independent approver required',
        )
      else
        ensure(r.by === a.id || a.role === 'Administrator', 'Only requester or administrator can cancel')
      r.state = e.action === 'Return' ? 'Returned' : 'Cancelled'
      r.reason = e.reason
      r.decidedBy = a.name
    },
  ),
  feature(
    'review',
    'dailySheet',
    'Daily sheet reconciliation',
    'Enter the signed totals for each day with activity. Correct a variance with another dated sheet. Month close checks runs, bookings and planned shifts.',
    'project:project date:date count:int km:num hr:num note',
    (d, e, a) => {
      ensure(
        mayReview(a, d, { project: e.project }) &&
          e.date < day() &&
          !isClosed(d, e.date.slice(0, 7), e.project),
        'Assigned reviewer and a past open day required',
      )
      const old = records(d, e.kind).find(
        (x) => x.id !== e.id && x.date === e.date && x.project === e.project,
      )
      if (old) e.previous = old.id
      e.reviewedBy = a.name
      e.state = dailyChecks(d, e.project, e.date)[0].status
    },
    '',
    undefined,
    (d) => [
      sheet(
        'Day-by-day close checks',
        'Project|Date|Reviewer|Runs|KM|HR|Pending|Unused slots without reason|Δ KM / HR / runs|Status',
        d.projects.flatMap((p) =>
          dailyChecks(d, p.id, '')
            .reverse()
            .map((t) => [
              p.name,
              t.date,
              t.reviewer,
              t.count,
              t.km,
              t.hr,
              t.pending,
              t.missing,
              t.variance.join(' / ') || '—',
              t.status,
            ]),
        ),
      ),
    ],
  ),
]
