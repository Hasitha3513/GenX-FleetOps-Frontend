import { dailyChecks } from './dispatchOps.ts'
import { active, day, round, shift, get, stats, amount, eligible, type Db, type Run } from '../domain.ts'
import { ensure, records, record, type Actor } from './access.ts'
import { feature, sheet } from './workflow.ts'
export const cutoff = (r: Run) => day(r.start).slice(0, 7)
import { isClosed, periodTotals, protectPostings } from './periods.ts'
export { isClosed } from './periods.ts'
const plate = (d: Db, id: string) => get(d.vehicles, id)?.assetLabel! || 'Unassigned'
export function control(old: Db, d: Db, a: Actor, offline: boolean) {
  protectPostings(old, d)
  for (const j of d.jobs.filter((v) => v.done && !get(old.jobs, v.id)?.done)) {
    ensure(
      !records(d, 'card').some((x) => x.job === j.id && x.state !== 'Completed'),
      'Complete the approved job card first',
    )
    ensure(
      !records(d, 'reservation').some((x) => x.job === j.id && x.state === 'Reserved'),
      'Resolve outstanding reservations',
    )
  }
  const before = new Map(old.runs.map((x) => [x.id, x]))
  for (const r of d.runs) {
    const was = before.get(r.id)
    if (was && JSON.stringify(was) === JSON.stringify(r)) continue
    ensure(!isClosed(old, cutoff(r), r.project), 'Period closed. Reopen with authorization.')
    if (!was) {
      r.maker = a.id
      ensure(
        !records(d, 'inspection').some(
          (x) => x.vehicle === r.vehicle && x.result === 'Critical' && x.state !== 'Released',
        ),
        'Critical defect awaiting release',
      )
      ensure(
        !records(d, 'document').some(
          (x) =>
            (x.vehicle === r.vehicle || x.driver === r.driver) &&
            x.expires < day() &&
            x.state !== 'Renewed',
        ),
        'Expired document',
      )
      ensure(
        !records(d, 'disposal').some((x) => x.vehicle === r.vehicle && x.state === 'Approved'),
        'Disposed vehicle',
      )
    }
    if (was && r.state === 'Pending' && was.state === 'Returned') r.maker = a.id
    if (was && was.state === 'Pending' && r.reviewed) r.review = a.name
    // Check pending events against the last saved reading before a new online transition.
    if (!offline && was && was.state !== r.state) flush(d, a, was)
    if (offline)
      record(
        d,
        a,
        'queue',
        {
          project: r.project,
          vehicle: r.vehicle,
          driver: r.driver,
          run: r.id,
          operation: r.state,
          snapshot: JSON.stringify([r.from, r.to, r.state]),
        },
        'Queued',
      )
  }
  for (const f of d.fuel.slice(0, Math.max(0, d.fuel.length - old.fuel.length)))
    ensure(!isClosed(old, f.day.slice(0, 7), f.project), 'Fuel period closed')
}
export function flush(d: Db, a?: Actor, before?: Run) {
  // Queue entries are newest first. A queued start followed by a queued finish is one history.
  const latest = new Map<string, string>()

  for (const e of records(d, 'queue').filter(
    (x) =>
      x.state === 'Queued' &&
      (!before || before.id === x.run) &&
      (!a || ((!a.project || x.project === a.project) && (!a.person || x.driver === a.person))),
  )) {
    const r = get(d.runs, e.run)
    if (!latest.has(e.run)) latest.set(e.run, e.snapshot)
    const saved = before ?? r
    e.state =
      !r ||
      !saved ||
      r.project !== e.project ||
      r.from !== saved.from ||
      latest.get(e.run) !== JSON.stringify([saved.from, saved.to, saved.state]) ||
      r.driver !== e.driver ||
      r.vehicle !== e.vehicle ||
      d.runs.some(
        (x) =>
          x.id !== r.id &&
          (x.driver === r.driver || x.vehicle === r.vehicle) &&
          x.start < (r.end || '9999') &&
          r.start < (x.end || '9999'),
      )
        ? 'Conflict'
        : 'Acknowledged locally'
  }
}
export const issues = (d: Db) =>
  d.runs
    .filter((x) => x.state !== 'Approved' && x.state !== 'Cancelled')
    .map((r) => {
      const hours = (+(r.end ? new Date(r.end) : new Date()) - +new Date(r.start)) / 3600000
      const prev = d.runs.find((x) => x.vehicle === r.vehicle && x.end && x.start < r.start)
      const reason =
        r.state === 'Returned'
          ? 'Returned'
          : hours > 14
            ? 'Long shift'
            : r.unit === 'KM' && r.to && amount(r) > hours * 110
              ? 'Speed check'
              : prev && prev.to !== r.from
                ? 'Meter gap'
                : eligible(r) && day(r.end!) < shift(day(), -1)
                  ? 'Overdue'
                  : r.state
      return [
        plate(d, r.vehicle),
        get(d.drivers, r.driver)?.name || '—',
        day(r.start),
        round(hours),
        reason,
      ]
    })
export const fieldFeatures = [
  feature(
    'field',
    'meter',
    'Replace meter',
    'Finish the run first. Lifetime use includes each retired meter.',
    'vehicle:vehicle reading:num:New_reading serial reason',
    (d, e) => {
      const v = get(d.vehicles, e.vehicle)
      ensure(!active(d, v.id), 'Close the active run first')
      if (d.controlState && +e.reading < v.meter) {
        const token = d.controlState.meters.find(
          (x) =>
            x.plant === v.id && x.serial === e.serial && x.reading === +e.reading && x.old === v.meter,
        )
        ensure(
          token && !records(d, 'meter').some((x) => x.authorization === token.ref),
          'Obtain M25.01 replacement approval first.',
        )
        e.authorization = token!.ref
      }
      e.old = String(v.meter)
      e.unit = v.unit
      v.meter = +e.reading
    },
    '',
    undefined,
    (d) => [
      sheet(
        'Lifetime readings',
        'Vehicle|Meter|Lifetime|Unit',
        d.vehicles.map((v) => [
          v.assetLabel!,
          v.meter,
          round(
            v.meter +
              records(d, 'meter')
                .filter((x) => x.vehicle === v.id)
                .reduce((n, x) => n + Number(x.old) - Number(x.reading), 0),
          ),
          v.unit,
        ]),
      ),
    ],
  ),
  feature(
    'field',
    'timecard',
    'Work & idle hours',
    'One active card per run. To correct a card, select it under Replaces and give a revision reason.',
    'run:run km:num hours:positive working:num waiting:num idle:num breaks:num bill:KM|Working_hours|Engine_hours replaces?:@timecard revision?:text:Revision_reason',
    (d, e) => {
      const r = get(d.runs, e.run)
      ensure(allowedRun(e.driver, r), 'Wrong driver')
      ensure(
        round(+e.working + +e.waiting + +e.idle + +e.breaks) <= +e.hours,
        'Time split exceeds logged hours',
      )
      e.project = r.project
      e.driver = r.driver
      e.vehicle = r.vehicle
      const old = records(d, 'timecard').filter(
        (x) => x.id !== e.id && x.run === r.id && x.state !== 'Superseded',
      )
      ensure(
        !old.length ? !e.replaces : old[0].id === e.replaces && e.revision,
        'This run needs one current card. To revise, select its latest card and enter a reason.',
      )
      e.workDate = old[0]?.workDate || old[0]?.date || day(r.start)
      for (const x of old) x.state = 'Superseded'
      e.billable = e.bill === 'KM' ? e.km : e.bill === 'Working_hours' ? e.working : e.hours
    },
  ),
  feature(
    'field',
    'queue',
    'Offline queue',
    'Offline run changes are saved once locally. Retry checks the latest reading, scope and overlap before acknowledging the local copy. No server delivery.',
    '',
    undefined,
    'Conflict>Reviewed',
    undefined,
    (d) => [
      sheet(
        'Delivery log',
        'Run|Action|Status',
        records(d, 'queue').map((x) => [x.run.slice(0, 8), x.operation, x.state]),
      ),
    ],
  ),
  feature(
    'review',
    'exception',
    'Daily exceptions',
    'Review meter gaps and missing work. The approval queue uses the day after the run ends.',
    'run:run finding resolution',
    (d, e) => {
      const r = get(d.runs, e.run)
      e.vehicle = r.vehicle
      e.project = r.project
    },
    '',
    undefined,
    (d) => [
      sheet(
        'Requires review',
        'Vehicle|Driver|Started|Hours|Reason',
        issues(d).sort((a, b) => Number(b[4] === 'Overdue') - Number(a[4] === 'Overdue')),
      ),
      sheet(
        'Allocated without a run today',
        'Vehicle|Project',
        d.vehicles
          .filter((v) => v.project && !d.runs.some((r) => r.vehicle === v.id && day(r.start) === day()))
          .map((v) => [v.assetLabel!, get(d.projects, v.project)?.name || '—']),
      ),
    ],
  ),
  feature(
    'review',
    'cover',
    'Supervisor cover',
    'Assign acting responsibility for a date range.',
    'project:project supervisor:staff deputy:staff start:date end:date',
    (d, e, a) => {
      ensure(a.role === 'Administrator', 'Only Super Admin assigns cover')
      ensure(e.start <= e.end && e.supervisor !== e.deputy, 'Check coverage dates and people')
      for (const id of [e.supervisor, e.deputy]) {
        const actor = d.office!.accounts.find((x) => x.id === id)!
        ensure(
          actor.role === 'Supervisor' && (!actor.project || actor.project === e.project),
          'Choose supervisors eligible for this site',
        )
      }
      ensure(
        !records(d, 'cover').some(
          (x) => x.id !== e.id && x.project === e.project && x.start <= e.end && e.start <= x.end,
        ),
        'Overlapping cover',
      )
      e.named = 'Yes'
    },
    '',
    undefined,
    (d) => [
      sheet(
        'Review routing',
        'Project|Responsible|Due|Escalate to manager',
        d.projects.map((p) => {
          const c =
              records(d, 'cover').find(
                (x) => x.project === p.id && x.start <= day() && day() <= x.end,
              ) || records(d, 'cover').find((x) => x.project === p.id),
            due = d.runs.filter((r) => r.project === p.id && eligible(r))
          return [
            p.name,
            d.office?.accounts.find(
              (a) => a.id === (c && c.start <= day() && c.end >= day() ? c.deputy : c?.supervisor),
            )?.name || d.manager,
            due.length,
            due.filter((x) => day(x.end!) < shift(day(), -1)).length,
          ]
        }),
      ),
    ],
  ),
  feature(
    'review',
    'period',
    'Month close',
    'Run charges use the start date. Fuel uses the issue date. Reopening requires a second person.',
    'project:project month:month signature',
    (d, e) => {
      ensure(
        e.month < day().slice(0, 7) &&
          !records(d, 'period').some(
            (x) =>
              x.id !== e.id && x.month === e.month && x.project === e.project && x.state === 'Closed',
          ),
        'Choose a prior open month',
      )
      const runs = d.runs.filter((x) => x.project === e.project && cutoff(x) === e.month)
      ensure(
        !runs.some((x) => !['Approved', 'Cancelled'].includes(x.state)),
        'Resolve outstanding runs before closing',
      )
      const checks = dailyChecks(d, e.project, e.month)
      ensure(
        checks.every((x) => x.status === 'Balanced'),
        'Resolve daily sheets before closing · ' +
          checks
            .filter((x) => x.status !== 'Balanced')
            .map((x) => x.date)
            .join(', '),
      )
      e.dailyReview = JSON.stringify(checks.map((x) => [x.date, x.reviewer]))
      const s = periodTotals(d, e.project, e.month)
      const prior = records(d, 'period').find(
        (x) => x.id !== e.id && x.project === e.project && x.month === e.month && x.state === 'Reopened',
      )
      if (prior) {
        e.previousClose = prior.reconciliation
        e.reopenedBy = prior.reviewer
        e.reason = prior.decision
      }
      e.reconciliation = JSON.stringify(s)
      e.overnight = String(runs.filter((r) => day(r.end!).slice(0, 7) !== e.month).length)
    },
    'Closed>Reopened',
    undefined,
    (d) => [
      sheet(
        'Daily to monthly reconciliation',
        'Month|Project|Runs|KM|HR|Gross hire|Fuel deducted|Payable',
        d.projects.flatMap((p) =>
          [...new Set(d.runs.filter((r) => r.project === p.id).map(cutoff))]
            .sort()
            .reverse()
            .map((m) => {
              const s = stats(d, { project: p.id, from: m + '-01', until: m + '-31' })
              return [m, p.name, s.count, s.km, s.hr, s.gross, s.deduction, s.payable]
            }),
        ),
      ),
    ],
  ),
  feature(
    'review',
    'rotate',
    'Reissue QR',
    'Invalidate a lost label and print a replacement from the driver or vehicle profile.',
    'type:Vehicle|Driver vehicle?:vehicle driver?:driver reason',
    (d, e) => {
      const list = e.type === 'Vehicle' ? d.vehicles : d.drivers,
        x = list.find((x) => x.id === (e.type === 'Vehicle' ? e.vehicle : e.driver))
      ensure(x, 'Select corresponding vehicle or driver')
      x.qr = e.id
    },
  ),
]
function allowedRun(driver: string, r: Run) {
  return !driver || driver === r.driver
}
