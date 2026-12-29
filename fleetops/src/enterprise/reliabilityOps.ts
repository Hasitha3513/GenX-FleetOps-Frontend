import { day, get, shift, status, type Db } from '../domain.ts'
import { records, entry, record, ensure, type Actor, type Entry } from './access.ts'
import { feature, sheet, unique } from './workflow.ts'
export function groupFault(d: Db, e: Entry, a: Actor) {
  if (!e.code) return
  const c = entry(d, e.code)!
  const events = records(d, 'card').filter(
    (x) => x.vehicle === e.vehicle && x.code === c.id && x.date >= shift(e.date, 1 - Number(c.days)),
  )
  e.failureCode = c.ref
  e.occurrences = String(events.length)
  if (events.length >= +c.threshold) {
    let review = records(d, 'recurrence').find(
      (x) => x.vehicle === e.vehicle && x.code === c.id && x.state === 'Open',
    )
    if (!review)
      review = record(
        d,
        a,
        'recurrence',
        { code: c.id, vehicle: e.vehicle, project: e.project, ref: c.ref },
        'Open',
      )
    review.count = e.occurrences
    review.descriptions = events.map((x) => x.fault).join(' · ')
    review.jobs = events.map((x) => x.job).join(', ')
  }
}
export const reliabilityOps = [
  feature(
    'workshop',
    'failureCode',
    'Fault code library',
    'Set a repeat threshold and a rolling calendar window. Select the code when costing a job.',
    'ref name threshold:int days:int',
    (d, e) => {
      e.ref = e.ref.toUpperCase()
      unique(records(d, e.kind), e)
      ensure(
        +e.threshold >= 2 && +e.days > 0 && +e.days <= 3650,
        'Use at least two failures and a window from 1 to 3650 days',
      )
    },
  ),
  feature(
    'workshop',
    'recurrence',
    'Repeat defect reviews',
    'A repeated code on the same plant opens one investigation. Enter the cause and corrective action to close it.',
    '',
    undefined,
    'Open>Resolved',
    undefined,
    (d) => [
      sheet(
        'Repeat faults',
        'Plant|Code|Count|Descriptions|Status|Decision',
        records(d, 'recurrence').map((x) => [
          get(d.vehicles, x.vehicle)?.assetLabel || '—',
          x.ref,
          x.count,
          x.descriptions,
          x.state,
          x.decision || '—',
        ]),
      ),
    ],
  ),
  feature(
    'supply',
    'custody',
    'Equipment and tool checkout',
    'Issue a registered asset to a custodian. Open its record and enter return condition as evidence to return it.',
    'vehicle:vehicle:Plant custodian location due:date condition',
    (d, e) => {
      const v = get(d.vehicles, e.vehicle)
      ensure(
        d.plantTypes?.find((t) => t.id === v.typeId)?.group !== 'Vehicle' &&
          status(d, v) === 'Available' &&
          e.due >= day(),
        'Choose available equipment or a tool at a project and a current due date',
      )
      ensure(
        !records(d, e.kind).some((x) => x.id !== e.id && x.vehicle === v.id && x.state === 'Issued'),
        'Already issued',
      )
    },
    'Issued>Returned',
    (d, e, a) => {
      e.returnedBy = a.name
      e.returnedOn = day()
    },
    (d) => [
      sheet(
        'Custody register',
        'Plant|Holder|Location|Due|Status|Return condition',
        records(d, 'custody').map((x) => [
          get(d.vehicles, x.vehicle)?.assetLabel || '—',
          x.custodian,
          x.location,
          x.due,
          x.state === 'Issued' && x.due < day() ? 'Overdue' : x.state,
          x.decision || '—',
        ]),
      ),
    ],
  ),
]
