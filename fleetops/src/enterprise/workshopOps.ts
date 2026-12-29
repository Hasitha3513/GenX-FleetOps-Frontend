import { day, get, round, type Db } from '../domain.ts'
import { entry, ensure, records, type Entry } from './access.ts'
import { feature, sheet, total } from './workflow.ts'
export function checkWheel(d: Db, e: Entry) {
  const latest = new Map<string, Entry>()
  for (const t of records(d, 'tyre')) if (t.id !== e.id && !latest.has(t.serial)) latest.set(t.serial, t)
  const key = (s: string) => s.trim().toLowerCase().replace(/\s+/g, '')
  const active = [...latest.values()].filter(
    (t) => t.operation !== 'Remove' && t.vehicle === e.vehicle && t.serial !== e.serial,
  )
  if (e.operation === 'Remove') return
  ensure(
    !active.some((t) => key(t.axle) === key(e.axle) && key(t.position) === key(e.position)),
    'Wheel slot is occupied',
  )
  const policy = records(d, 'workshopPolicy').find((x) => x.project === e.project)
  if (policy && +e.tread <= +policy.minimum) {
    const title = 'Replace tyre · ' + e.serial
    if (!d.jobs.some((j) => j.vehicle === e.vehicle && !j.done && j.title === title)) {
      d.jobs.unshift({
        id: e.id,
        vehicle: e.vehicle,
        project: e.project,
        title,
        cost: 0,
        status: 'Scheduled',
        due: day(),
      })
      e.replacement = e.id
    }
  }
}
export function escalation(d: Db, e: Entry) {
  const policy = records(d, 'workshopPolicy').find((x) => x.project === e.project)
  const required = +e.variance > Number(policy?.tolerance || 0)
  return required
    ? policy?.approver ||
        d.office?.accounts.find((x) => x.role === 'Administrator')?.id ||
        'Administrator'
    : ''
}
export const workshopOps = [
  feature(
    'workshop',
    'workshopPolicy',
    'Workshop limits',
    'Set the overrun tolerance in LKR and the minimum tread in mm. The named Super Admin reviews larger overruns. Until configured any overrun escalates to Super Admin.',
    'project:project tolerance:num minimum:positive approver:staff',
    (d, e, a) => {
      ensure(
        a.role === 'Administrator' &&
          d.office?.accounts.some((x) => x.id === e.approver && x.role === 'Administrator'),
        'Select an administrator as the senior approver',
      )
    },
  ),
  feature(
    'workshop',
    'labour',
    'Technician time',
    'Log actual work by technician. Logged labour replaces estimated labour on the job card. Times are Sri Lanka local time.',
    'job:job technician:staff start:datetime-local end:datetime-local rate:positive task',
    (d, e) => {
      const j = get(d.jobs, e.job)
      ensure(
        j.status === 'In progress' &&
          d.office?.accounts.some(
            (x) =>
              x.id === e.technician &&
              x.role === 'Technician' &&
              (!x.project || x.project === j.project),
          ),
        'Select an active job and a technician from its project',
      )
      const hours = (Date.parse(e.end + ':00+05:30') - Date.parse(e.start + ':00+05:30')) / 36e5
      ensure(
        hours > 0 &&
          !records(d, e.kind).some(
            (x) => x.id !== e.id && x.technician === e.technician && e.start < x.end && e.end > x.start,
          ),
        'Invalid or overlapping time',
      )
      e.hours = String(round(hours))
      e.labour = String(round(hours * +e.rate))
      e.vehicle = j.vehicle
    },
    '',
    undefined,
    (d) => [
      sheet(
        'Actual labour',
        'Job|Technician|Hours|LKR',
        records(d, 'labour').map((e) => [
          get(d.jobs, e.job).title,
          d.office?.accounts.find((x) => x.id === e.technician)?.name || e.technician,
          e.hours,
          e.labour,
        ]),
      ),
    ],
  ),
  feature(
    'workshop',
    'serialTrace',
    'Component trace',
    'Select the goods receipt on initial installation. Follow each serial through vehicle changes and warranty credits.',
    '',
    undefined,
    '',
    undefined,
    (d) => [
      sheet(
        'Receipt to recovery',
        'Serial|Goods receipt|Vehicle|Event|Date|Claim|Recovered|Outstanding',
        records(d, 'component').map((x) => {
          const claims = records(d, 'warranty').filter((w) => w.component === x.id)
          return [
            x.serial,
            entry(d, x.grn)?.ref || x.receiptRef || 'Legacy',
            get(d.vehicles, x.vehicle)?.assetLabel! || '—',
            x.operation,
            x.date,
            total(claims, 'claim'),
            total(claims, 'recovered'),
            total(claims, 'balance'),
          ]
        }),
      ),
    ],
  ),
  feature(
    'workshop',
    'warrantyCredit',
    'Warranty credits',
    'Apply a later credit to the outstanding claim once per reference.',
    'claim:@warranty ref amount:positive',
    (d, e) => {
      const c = entry(d, e.claim)!
      ensure(
        +e.amount <= +c.balance && !records(d, e.kind).some((x) => x.id !== e.id && x.ref === e.ref),
        'Duplicate or excessive credit',
      )
      c.recovered = String(round(+c.recovered + +e.amount))
      c.balance = String(round(+c.claim - +c.recovered))
    },
  ),
]
