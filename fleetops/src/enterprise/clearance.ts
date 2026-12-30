import type { Db, Vehicle } from '../domain.ts'

export const vehicleClasses = [
  'Pickup',
  'Excavator',
  'Tipper',
  'Mixer',
  'Roller',
  'Van',
  'Loader',
  'Bowser',
  'Lorry',
  'Other',
]
export const documents = [
  'Licence',
  'Insurance',
  'Fitness',
  'Emission',
  'Driver_licence',
  'Operator_certificate',
]
export const driverDoc = (type: string) => ['Driver_licence', 'Operator_certificate'].includes(type)
export const policyFor = (db: Db, v: Vehicle) =>
  db.office?.entries.find((x) => x.kind === 'clearance' && x.vehicleClass === vehicleClasses[v.img])

// Use local, sortable Colombo timestamps for both roster slots and actual QR starts.
export function checkClearance(db: Db, v: Vehicle, driver: string, start: string, end?: string) {
  if (db.controlState?.holds.includes(v.id)) throw Error('Equipment on safety hold.')
  const list = db.office?.entries ?? [],
    date = start.slice(0, 10)
  const employee = db.drivers.find((x) => x.id === driver)
  const until = (end || start).slice(0, 10)
  if (
    employee &&
    (employee.disabled ||
      (employee.site && employee.site !== v.project) ||
      (employee.joined && employee.joined > date) ||
      (employee.licenceUntil && employee.licenceUntil < until) ||
      employee.absences?.some(([a, b]) => a <= until && b >= date))
  )
    throw Error('Driver unavailable. Check HR status, site, leave and licence.')
  const fail = (message: string) => {
    throw Error(message)
  }
  if (
    list.some(
      (x) =>
        x.kind === 'offHire' &&
        x.state === 'Approved' &&
        x.vehicle === v.id &&
        x.start <= (end || start).slice(0, 10) &&
        x.end >= date,
    )
  )
    fail('Vehicle is off hire')
  const hours = list.find((x) => x.kind === 'hours' && x.driver === driver && x.date === date)
  if (hours?.state === 'Rest required')
    fail('Rest required. Record a new eligibility check before dispatch.')
  if (
    list.some(
      (x) =>
        x.kind === 'shift' &&
        x.driver === driver &&
        start < x.end &&
        (end ? x.start < end : x.start <= start) &&
        (x.eligibility !== 'Qualified' || v.project !== x.project),
    )
  )
    fail('Driver unavailable for this shift or project')
  if (list.some((x) => x.kind === 'disposal' && x.vehicle === v.id && x.state === 'Approved'))
    fail('Disposed vehicle')
  if (
    list.some(
      (x) =>
        x.kind === 'inspection' &&
        x.vehicle === v.id &&
        x.result === 'Critical' &&
        x.state !== 'Released',
    )
  )
    fail('Critical defect awaiting release')
  const policy = policyFor(db, v)
  const docs = list.filter(
    (x) =>
      x.kind === 'document' &&
      x.state !== 'Renewed' &&
      (driverDoc(x.type) ? x.driver === driver : x.vehicle === v.id),
  )
  for (const type of documents) {
    const doc = docs.find((x) => x.type === type)
    const holder = driverDoc(type) ? db.drivers.find((x) => x.id === driver)?.name : v.assetLabel!
    const label = type.replaceAll('_', ' ') + ' · ' + holder
    if (doc && doc.expires < date) fail('Expired document · ' + label + ' · ' + doc.responsible)
    if (!doc && policy?.[type] === 'Yes') fail('Missing document · ' + label + ' · Add it in Safety')
  }
  // A future booking does not require a pre-start inspection before its shift.
  if (!end && policy?.prestart === 'Yes') {
    const inspection = list.find(
      (x) =>
        x.kind === 'inspection' &&
        x.vehicle === v.id &&
        x.driver === driver &&
        x.phase === 'Pre-start' &&
        x.date === date &&
        x.project === v.project,
    )
    if (!inspection || !['Passed', 'Released'].includes(inspection.state))
      fail(
        'Pre-start inspection required today · ' +
          v.assetLabel! +
          ' · ' +
          db.drivers.find((x) => x.id === driver)?.name,
      )
  }
}
