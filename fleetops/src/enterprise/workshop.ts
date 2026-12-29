import { groupFault } from './reliabilityOps.ts'
import { checkWheel, escalation } from './workshopOps.ts'
import { day, get, round, uid, shift, finishJob, type Db, type Vehicle } from '../domain.ts'
import { records, entry, ensure, type Entry } from './access.ts'
import { sheet, total, feature, unique } from './workflow.ts'
const plate = (d: Db, x: Entry) => get(d.vehicles, x.vehicle)?.assetLabel! || ''
const days = (a: string, b: string) => Math.floor((Date.parse(b) - Date.parse(a)) / 86400000)
export function serviceDue(d: Db, e: Entry) {
  const v = get(d.vehicles, e.vehicle)
  // Newest first. Count one work card per run, including when loading older duplicates.
  const active = new Map<string, Entry>()
  for (const x of records(d, 'timecard'))
    if (x.vehicle === v.id && x.state !== 'Superseded' && !active.has(x.run)) active.set(x.run, x)
  const logs = [...active.values()].filter((x) => (x.workDate || x.date) >= e.date)
  // Plans and replacement records share one insertion-ordered ledger. Preserve old plans too.
  const entries = d.office?.entries || []
  const index = entries.findIndex((x) => x.id === e.id)
  const offset =
    total(
      entries.slice(0, index < 0 ? 0 : index).filter((x) => x.kind === 'meter' && x.vehicle === v.id),
      'old',
    ) -
    total(
      entries.slice(0, index < 0 ? 0 : index).filter((x) => x.kind === 'meter' && x.vehicle === v.id),
      'reading',
    )
  const used = v.meter + offset - Number(e.base)
  const km = v.unit === 'KM' ? used : total(logs, 'km'),
    h = v.unit === 'HR' ? used : total(logs, 'hours')
  return { km: round(+e.distance - km), hr: round(+e.hours - h), days: days(day(), e.due) }
}
export function reliability(d: Db, v: Vehicle) {
  const repairs = records(d, 'rescue').filter((x) => x.vehicle === v.id)
  const span =
    repairs.length >= 2
      ? (Math.max(...repairs.map((x) => +new Date(x.start))) -
          Math.min(...repairs.map((x) => +new Date(x.start)))) /
        36e5 /
        (repairs.length - 1)
      : null
  return [
    v.assetLabel!,
    repairs.length,
    span === null ? '—' : round(span),
    repairs.length ? round(total(repairs, 'repair') / repairs.length) : '—',
    total(repairs, 'waiting'),
    total(repairs, 'lost'),
  ]
}
function checkTimes(_: Db, e: Entry) {
  ensure(e.end > e.start, 'Check the time interval')
}
function priceCard(d: Db, e: Entry) {
  e.parts = String(
    round(
      d.moves
        .filter((x) => x.job === e.job && x.action === 'Issue')
        .reduce((n, x) => n + x.qty * x.price, 0),
    ),
  )
  e.external = String(
    total(
      records(d, 'garage').filter((x) => x.job === e.job),
      'invoice',
    ),
  )
  const time = records(d, 'labour').filter((x) => x.job === e.job)
  e.labour = String(time.length ? round(total(time, 'labour')) : round(+e.labourHours * +e.hourlyRate))
  e.actualHours = String(total(time, 'hours'))
  e.service = String(round(+e.labour + +e.external + +e.other))
  e.cost = String(round(+e.service + +e.parts))
  e.variance = String(round(+e.cost - +e.estimate))
  e.senior = escalation(d, e)
  e.overrun = e.senior
    ? 'Requires ' + (d.office?.accounts.find((x) => x.id === e.senior)?.name || 'Super Admin')
    : +e.variance > 0
      ? 'Within tolerance'
      : 'Within estimate'
}
export function liveCard(d: Db, e: Entry) {
  const fresh = { ...e }
  priceCard(d, fresh)
  return fresh
}
export const workshopFeatures = [
  feature(
    'safety',
    'inspection',
    'Shift inspection',
    'A critical fault blocks a new run and creates a workshop job. Complete the job and record a second-person release.',
    'vehicle:vehicle driver:driver phase:Pre-start|End brakes:Pass|Fail tyres:Pass|Fail lights:Pass|Fail leaks:Pass|Fail result:Pass|Advisory|Critical findings photo?:photo',
    (d, e) => {
      ensure(
        !([e.brakes, e.tyres, e.lights, e.leaks].includes('Fail') && e.result === 'Pass'),
        'Record a defect for a failed check',
      )
      if (e.result === 'Pass') {
        e.state = 'Passed'
        return
      }
      e.job = uid()
      d.jobs.unshift({
        id: e.job,
        vehicle: e.vehicle,
        project: e.project,
        due: day(),
        title: e.findings,
        status: 'Scheduled',
        cost: 0,
      })
    },
    'Open>Released',
    (d, e, a) => {
      ensure(get(d.jobs, e.job).done, 'Complete the linked job first')
      ensure(a.role !== 'Driver', 'Supervisor release required')
    },
  ),
  feature(
    'safety',
    'document',
    'Documents & renewals',
    'Choose a vehicle or driver. Expired documents block dispatch until a verified renewal is recorded.',
    'type:Licence|Insurance|Fitness|Emission|Driver_licence|Operator_certificate ref vehicle?:vehicle driver?:driver expires:date responsible reminder:int photo?:photo',
    (d, e) => {
      ensure(!!e.driver !== !!e.vehicle, 'Select one holder')
      ensure(
        (e.type === 'Driver_licence' || e.type === 'Operator_certificate') === !!e.driver,
        'Choose the correct document holder',
      )
      for (const x of records(d, e.kind))
        if (
          x.id !== e.id &&
          x.driver === e.driver &&
          x.vehicle === e.vehicle &&
          x.type === e.type &&
          x.state !== 'Renewed'
        ) {
          ensure(e.expires > x.expires, 'Renewal must extend expiry')
          x.state = 'Renewed'
        }
    },
    '',
    undefined,
    (d) => [
      sheet(
        'Renewal calendar',
        'Document|Holder|Expiry|Days left|Responsible|Action',
        records(d, 'document')
          .filter((x) => x.state !== 'Renewed')
          .sort((a, b) => a.expires.localeCompare(b.expires))
          .map((x) => [
            x.type,
            plate(d, x) || get(d.drivers, x.driver)?.name || '',
            x.expires,
            days(day(), x.expires),
            x.responsible,
            x.expires < day() ? 'Expired' : x.expires <= shift(day(), +x.reminder) ? 'Notify' : 'Valid',
          ]),
      ),
    ],
  ),
  feature(
    'safety',
    'incident',
    'Incident files',
    'Keep near misses and accidents together with witnesses and evidence.',
    'vehicle:vehicle ref type:Accident|Near_miss driver:driver location witness narrative photo?:photo',
    (d, e) => unique(records(d, e.kind), e),
    'Reported>Investigated>Verified',
  ),
  feature(
    'safety',
    'claim',
    'Insurance claims',
    'Track the uninsured portion and the balance due from the insurer.',
    'incident:@incident ref loss:positive requested:positive approved:num received:num',
    (d, e) => {
      unique(records(d, e.kind), e)
      ensure(+e.received <= +e.approved && +e.approved <= +e.requested, 'Check claim amounts')
      e.vehicle = entry(d, e.incident)!.vehicle
      e.balance = String(round(+e.approved - +e.received))
      e.uninsured = String(round(+e.loss - +e.received))
    },
  ),
  feature(
    'safety',
    'hours',
    'Driving hours & rest',
    'Compare recorded shifts and rest with your company limits. Review the result before dispatch.',
    'driver:driver date:date work:positive rest:num maxShift:positive minRest:num',
    (_, e) => {
      e.state = +e.work > +e.maxShift || +e.rest < +e.minRest ? 'Rest required' : 'Eligible'
    },
  ),
  feature(
    'safety',
    'talk',
    'Training register',
    'Record toolbox attendance and the next operator assessment.',
    'driver:driver project:project title trainer attended:Yes|No certificate due:date',
  ),
  feature(
    'safety',
    'action',
    'Corrective actions',
    'Assign responsibility, keep a due date and require proof for closure.',
    'incident:@incident action responsible due:date',
    undefined,
    'Assigned>Completed>Verified',
  ),
  feature(
    'workshop',
    'plan',
    'Service intervals',
    'The first threshold reached triggers a service recommendation. Secondary meter totals use work cards.',
    'vehicle:vehicle title due:date distance:positive:KM_interval hours:positive:HR_interval intervalDays?:int:Repeat_days',
    (d, e) => {
      e.base = String(get(d.vehicles, e.vehicle).meter)
    },
    'Monitoring>Scheduled',
    (d, e) => {
      e.job = uid()
      d.jobs.unshift({
        id: e.job,
        vehicle: e.vehicle,
        title: e.title,
        project: e.project,
        status: 'Scheduled',
        cost: 0,
        due: day(),
      })
    },
    (d) => [
      sheet(
        'Remaining to service',
        'Vehicle|Plan|Days|KM|HR|Action',
        records(d, 'plan')
          .filter((x) => !x.successor)
          .map((x) => {
            const v = serviceDue(d, x)
            return [
              plate(d, x),
              x.title,
              v.days,
              v.km,
              v.hr,
              x.job ? 'Scheduled' : Math.min(...Object.values(v)) <= 0 ? 'Service due' : 'Monitor',
            ]
          }),
      ),
    ],
  ),
  feature(
    'workshop',
    'bay',
    'Workshop calendar',
    'Reserve a bay, technician and equipment without double booking.',
    'job:job bay technician equipment start:datetime-local end:datetime-local',
    (d, e) => {
      checkTimes(d, e)
      e.vehicle = get(d.jobs, e.job).vehicle
      ensure(
        !records(d, e.kind).some(
          (x) =>
            x.id !== e.id &&
            x.start < e.end &&
            e.start < x.end &&
            ['technician', 'bay', 'equipment', 'job'].some((k) => e[k] === x[k]),
        ),
        'Resource in use',
      )
    },
  ),
  feature(
    'workshop',
    'garage',
    'Outside workshop',
    'Record custody, quotation, promised return and final invoice.',
    'job:job supplier estimate:num due:date invoice:num ref',
    (d, e) => {
      unique(records(d, e.kind), e)
      ensure(!get(d.jobs, e.job).done, 'Job closed')
      e.vehicle = get(d.jobs, e.job).vehicle
    },
    'With garage>Received',
  ),
  feature(
    'workshop',
    'card',
    'Job costing',
    'Start service in Maintenance. Only labour and external costs post here. Issued parts already count toward operating cost.',
    'job:job code?:@failureCode fault cause repair estimate:positive labourHours:num hourlyRate:num other:num photo?:photo',
    (d, e, a) => {
      const j = get(d.jobs, e.job)
      ensure(j.status === 'In progress', 'Start service in Maintenance first')
      ensure(!records(d, e.kind).some((x) => x.id !== e.id && e.job === x.job), 'Card exists')
      e.vehicle = j.vehicle
      e.project = j.project
      priceCard(d, e)
      groupFault(d, e, a)
    },
    'Quoted>Approved>Completed',
    (d, e, a) => {
      const updated = liveCard(d, e)
      if (
        e.parts !== updated.parts ||
        e.external !== updated.external ||
        e.labour !== updated.labour ||
        e.actualHours !== updated.actualHours ||
        e.senior !== updated.senior
      ) {
        e.lastTotal = e.cost
        Object.assign(e, updated)
        e.state = 'Quoted'
        e.revision = 'Costs changed. Review the new figures and obtain fresh approval.'
        delete (e as Record<string, string>).reviewer
        delete (e as Record<string, string>).decision
        return
      }
      if (e.state === 'Approved') {
        ensure(!e.senior || a.id === e.senior, 'Named senior approval required')
        e.approvedBy = a.id
      }
      if (e.state === 'Completed')
        ensure(!e.senior || e.approvedBy === e.senior, 'Named senior approval missing')
      e.revision = ''
      if (e.state === 'Completed') finishJob(d, e.job, +e.service)
    },
    (d) => [
      sheet(
        'Repeated faults',
        'Vehicle|Fault|Occurrences|Total cost',
        records(d, 'card').map((e) => {
          const similar = records(d, 'card').filter(
            (x) => x.vehicle === e.vehicle && x.fault.toLowerCase() === e.fault.toLowerCase(),
          )
          return [plate(d, e), e.fault, similar.length, total(similar, 'cost')]
        }),
      ),
    ],
  ),
  feature(
    'workshop',
    'tyre',
    'Tyres & retreading',
    'Use the same serial at each move. Record the new wheel position or reason for removal and any incremental costs.',
    'vehicle:vehicle serial operation:Fit|Rotate|Retread|Remove axle position meter:num tread:num cost:num reason',
    (d, e) => {
      const h = records(d, e.kind).filter((x) => x.serial === e.serial && x.id !== e.id),
        last = h[0]
      ensure(
        !last || last.operation === 'Remove'
          ? e.operation === 'Fit'
          : e.vehicle === last.vehicle && e.operation !== 'Fit' && +e.meter >= +last.meter,
        'Check fitment, sequence and distance',
      )
      checkWheel(d, e)
      const km =
        (last ? +last.distance : 0) + (last && last.operation !== 'Remove' ? +e.meter - +last.meter : 0)
      e.distance = String(km)
      e.perKm = km ? String(round((+e.cost + total(h, 'cost')) / km)) : '—'
    },
    '',
    undefined,
    (d) => [
      sheet(
        'Wheel positions',
        'Vehicle|Axle|Position|Serial|Tread mm|KM|Rs/KM',
        records(d, 'tyre')
          .filter(
            (x, i, all) => x.operation !== 'Remove' && all.findIndex((y) => y.serial === x.serial) === i,
          )
          .map((x) => [plate(d, x), x.axle, x.position, x.serial, +x.tread, +x.distance, x.perKm]),
      ),
    ],
  ),
  feature(
    'workshop',
    'component',
    'Component history',
    'Reuse a serial to retain history when a battery, engine or gearbox changes vehicle.',
    'vehicle:vehicle serial type:Battery|Engine|Gearbox|Hydraulics operation:Install|Test|Remove date:date warranty:date result grn?:@receiptNote',
    (d, e) => {
      const last = records(d, e.kind).find((x) => x.id !== e.id && x.serial === e.serial)
      if (last?.grn) ensure(!e.grn || e.grn === last.grn, 'Serial belongs to another receipt')
      e.grn = e.grn || last?.grn || ''
      const receipt = entry(d, e.grn)
      ensure(last || receipt, 'Choose the purchase receipt for the serial')
      if (receipt) {
        const assigned = new Set(
          records(d, 'component')
            .filter((x) => x.grn === receipt.id)
            .map((x) => x.serial),
        )
        ensure(
          assigned.size <= +receipt.accepted && e.date >= receipt.date,
          'Outside receipt quantity or date',
        )
        e.receiptRef = receipt.ref
      }
      ensure(
        !last || last.operation === 'Remove'
          ? e.operation === 'Install'
          : last.vehicle === e.vehicle && e.operation !== 'Install',
        'Remove the existing component before refitting',
      )
    },
  ),
  feature(
    'workshop',
    'warranty',
    'Warranty recovery',
    'Link a claim to the installed part and reconcile the credit.',
    'component:@component ref claim:positive recovered:num date:date',
    (d, e) => {
      unique(records(d, e.kind), e)
      const x = entry(d, e.component)!
      ensure(e.date <= x.warranty && +e.recovered <= +e.claim, 'Outside warranty or amount')
      e.vehicle = x.vehicle
      e.balance = String(round(+e.claim - +e.recovered))
    },
  ),
  feature(
    'workshop',
    'rescue',
    'Roadside recovery',
    'Record recovery, waiting and repair hours separately to measure availability.',
    'vehicle:vehicle location start:datetime-local towing substitute?:vehicle waiting:num repair:num recovery:num',
    (d, e) => {
      ensure(e.vehicle !== e.substitute, 'Choose another vehicle')
      e.lost = String(round(+e.waiting + +e.repair + +e.recovery))
    },
    'Reported>Recovered>Verified',
    (d) => [
      sheet(
        'Reliability',
        'Plate|Failures|MTBF h|MTTR h|Wait h|Lost h',
        d.vehicles.map((v) => reliability(d, v)),
      ),
    ],
  ),
  feature(
    'workshop',
    'condition',
    'Oil & temperature',
    'Use equipment-specific thresholds to flag condition readings for inspection.',
    'vehicle:vehicle date:date oil:Normal|Investigate temperature:decimal threshold:decimal',
    (_, e) => {
      e.state = e.oil === 'Investigate' || +e.temperature > +e.threshold ? 'Inspect' : 'Normal'
    },
  ),
]
