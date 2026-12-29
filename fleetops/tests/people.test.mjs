import test from 'node:test'
import assert from 'node:assert/strict'
import { demo } from '../src/seed.ts'
import { day, shift, resolveCode, qrText } from '../src/domain.ts'
import { actors, scoped } from '../src/enterprise/access.ts'
import {
  preparePeople,
  employee,
  addHr,
  decide,
  suppliers,
  saveSupplier,
} from '../src/enterprise/people.ts'
import { checkClearance } from '../src/enterprise/clearance.ts'
import { validate } from '../src/enterprise/restore.ts'
function fixture() {
  const d = preparePeople(demo()),
    a = actors(d)[0],
    hr = actors(d).find((x) => x.role === 'HR Manager')
  const person = {
    code: 'EMP-A',
    operator: 'yes',
    name: 'Operator',
    phone: '0700000000',
    department: 'Fleet',
    title: 'Driver',
    status: 'Active',
    salary: '50000',
    annual: '10',
    rate: '100',
    allowance: '500',
    licence: 'L001',
    licenceUntil: shift(day(), 300),
  }
  return { a, d, hr, person }
}
test('owner migration is repeatable and multi-service revisions preserve the vehicle link', () => {
  const { d, a, hr } = fixture(),
    owner = d.owners[0],
    s = suppliers(d).find((x) => x.ownerId === owner.id)
  const n = d.owners.length,
    v = d.vehicles.find((v) => v.owner === owner.id)
  assert.ok(v)
  const changes = {
    ref: s.ref,
    name: 'New Co',
    types: 'Spare parts|Vehicle hire|Tyres',
    phone: s.phone,
    address: s.address,
  }
  assert.throws(() => saveSupplier(d, hr, s.id, changes))
  saveSupplier(d, a, s.id, changes)
  assert.equal(owner.name, 'New Co')
  assert.equal(s.state, 'Superseded')
  preparePeople(d)
  assert.equal(d.owners.length, n)
  assert.equal(v.owner, owner.id)
  assert.equal(suppliers(d).filter((x) => x.ownerId === owner.id).length, 1)
  assert.throws(() => saveSupplier(d, a, '', changes))
  const shop = saveSupplier(d, a, '', { ...changes, ref: 'SHOP', types: 'Spare parts' })
  assert.equal(shop.ownerId, '')
})
test('HR access, QR continuity, licence expiry, site and independently approved leave', () => {
  const { a, d, hr, person } = fixture(),
    driver = d.drivers[0]
  const other = actors(d).find((x) => x.role === 'Supervisor')
  assert.equal(scoped(d, other).hr, undefined)
  assert.throws(() => employee(d, other, '', person))
  assert.equal(resolveCode(d, qrText('driver', driver.qr || driver.id)).driver, driver.id)
  const emp = employee(d, hr, '', person)
  assert.throws(() => employee(d, hr, '', person))
  const date = shift(day(), 1)
  const leave = addHr(d, hr, 'Leave', { employee: emp.id, date, end: date, category: 'Annual' })
  assert.throws(() => decide(d, hr, leave.id, 'Approved'))
  decide(d, a, leave.id, 'Approved')
  assert.throws(() => checkClearance(d, d.vehicles[0], emp.driver, date + 'T07:00'), /HR status/)
  assert.throws(
    () => checkClearance(d, d.vehicles[0], emp.driver, shift(day(), 301) + 'T07:00'),
    /HR status/,
  )
  employee(d, hr, emp.id, { ...person, project: 'p2' })
  assert.throws(
    () => checkClearance(d, d.vehicles[0], emp.driver, shift(day(), 4) + 'T07:00'),
    /HR status/,
  )
  assert.equal(validate(structuredClone(d)).hr.people.length, d.hr.people.length)
})
test('monthly payroll snapshots overtime, advances, user adjustments and cannot pay twice', () => {
  const { d, a, hr, person } = fixture(),
    e = employee(d, hr, '', person)
  const common = { employee: e.id, date: day(), period: day().slice(0, 7) }
  const adv = addHr(d, hr, 'Advances', { ...common, amount: '1000' })
  const attendance = { ...common, start: '08:00', finish: '18:00', overtime: '2' }
  addHr(d, hr, 'Attendance', attendance)
  assert.throws(() => addHr(d, hr, 'Attendance', attendance))
  const data = { ...common, bonus: '100', deduction: '50' }
  assert.throws(() => addHr(d, hr, 'Payroll', data), /advances/)
  decide(d, a, adv.id, 'Approved')
  decide(d, hr, adv.id, 'Paid')
  const pay = addHr(d, hr, 'Payroll', data)
  assert.equal(pay.net, '49750')
  assert.throws(() => addHr(d, hr, 'Payroll', data))
  assert.throws(() => decide(d, hr, pay.id, 'Approved'))
  decide(d, a, pay.id, 'Approved')
  decide(d, hr, pay.id, 'Paid')
  assert.equal(pay.reviewer, a.id)
  assert.throws(() => decide(d, hr, pay.id, 'Paid'))
})
test('recruitment transitions, reviewed exit and driver retirement', () => {
  const { a, hr, d, person } = fixture(),
    job = addHr(d, hr, 'Recruitment', { date: day(), name: 'Staff' })
  assert.throws(() => decide(d, hr, job.id, 'Accepted'))
  for (const next of ['Interview', 'Offered', 'Accepted']) decide(d, hr, job.id, next)
  const e = employee(d, hr, '', person)
  const exit = addHr(d, hr, 'Exit', { employee: e.id, date: day() })
  decide(d, a, exit.id, 'Approved')
  assert.equal(e.status, 'Exited')
  assert.ok(d.drivers.find((x) => x.id === e.driver).disabled)
  assert.throws(() => employee(d, hr, e.id, person))
})
