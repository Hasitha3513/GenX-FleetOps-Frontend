import test from 'node:test'
import assert from 'node:assert/strict'
import { demo } from '../src/seed.ts'
import { day, shift, startRun, status } from '../src/domain.ts'
import { record, actors, records } from '../src/enterprise/access.ts'
import { vehicleClasses } from '../src/enterprise/clearance.ts'
import { features } from '../src/enterprise/registry.ts'
import { post } from '../src/enterprise/workflow.ts'
import { serviceDue } from '../src/enterprise/workshop.ts'

function fixture() {
  const d = demo(),
    a = actors(d)[0],
    v = d.vehicles.find((x) => status(d, x) === 'Available'),
    driver = d.drivers.at(-1).id
  const add = (k, p) =>
    post(
      d,
      features.find((f) => f.key === k),
      p,
      a,
    )
  const start = () => startRun(d, v.id, driver, v.meter, '')
  return { d, a, v, driver, add, start }
}
test('G01 booking and direct starts both respect the latest rest decision and leave', () => {
  const { d, v, driver, add, start } = fixture()
  const hours = { driver, date: day(), work: '14', rest: '2', maxShift: '10', minRest: '8' }
  const slot = {
    driver,
    vehicle: v.id,
    start: day() + 'T00:00',
    end: shift(day(), 1) + 'T00:00',
    task: 'Move',
  }
  add('hours', hours)
  assert.throws(start, /Rest required/)
  assert.throws(() => add('booking', slot), /Rest required/)
  add('hours', { ...hours, work: '6', rest: '10' })
  const roster = add('shift', { ...slot, project: v.project, eligibility: 'Leave', class: 'All' })
  assert.throws(start, /unavailable/)
  roster.eligibility = 'Qualified'
  add('booking', slot)
  start()
  assert.equal(d.runs[0].state, 'Running')
})
for (const unit of ['KM', 'HR'])
  test('G02 ' + unit + ' retains distance across meter changes and independent plans', () => {
    const { d, v, add } = fixture()
    v.unit = unit
    const left = (p) => serviceDue(d, p)[unit.toLowerCase()]
    const plan = () =>
      add('plan', {
        vehicle: v.id,
        due: shift(day(), 50),
        title: 'Service',
        hours: '5000',
        distance: '5000',
      })
    const p = plan()
    v.meter += 4000
    const replace = (n) => add('meter', { vehicle: v.id, reading: n, serial: n, reason: 'replacement' })
    replace('0')
    assert.equal(left(p), 1000)
    const later = plan()
    v.meter += 300
    replace('70')
    assert.equal(left(p), 700)
    assert.equal(left(later), 4700)
  })
test('G03 a duplicate is blocked and explained revisions retain history without double counting', () => {
  const { d, add } = fixture()
  const r = d.runs.find((x) => x.unit === 'KM' && x.state === 'Approved')
  const card = {
    run: r.id,
    km: '80',
    hours: '8',
    working: '6',
    waiting: '1',
    idle: '1',
    breaks: '0',
    bill: 'Working_hours',
  }
  const original = add('timecard', card)
  assert.throws(() => add('timecard', card), /one current/)
  assert.throws(() => add('timecard', { ...card, replaces: original.id }), /one current/)
  const revised = add('timecard', {
    ...card,
    hours: '9',
    working: '7',
    replaces: original.id,
    revision: 'Corrected meter',
  })
  assert.equal(original.state, 'Superseded')
  assert.equal(revised.billable, '7')
  assert.equal(records(d, 'timecard').length, 2)
  assert.equal(
    serviceDue(d, {
      vehicle: r.vehicle,
      base: 0,
      distance: 0,
      hours: 20,
      date: '2000-01-01',
      due: day(),
    }).hr,
    11,
  )
})
test('G04 class-specific missing documents identify their holder and pre-start must match today', () => {
  const { d, a, v, driver, add, start } = fixture()
  record(d, a, 'clearance', {
    vehicleClass: vehicleClasses[v.img],
    Insurance: 'Yes',
    Driver_licence: 'Yes',
    prestart: 'Yes',
  })
  assert.throws(start, /Insurance/)
  const doc = { responsible: 'Admin', expires: shift(day(), 3), reminder: '1', ref: '1' }
  add('document', { ...doc, vehicle: v.id, type: 'Insurance' })
  assert.throws(start, /Driver licence/)
  add('document', { ...doc, ref: '2', driver, type: 'Driver_licence' })
  assert.throws(start, /Pre-start/)
  add('inspection', {
    vehicle: v.id,
    driver,
    phase: 'Pre-start',
    brakes: 'Pass',
    tyres: 'Pass',
    lights: 'Pass',
    leaks: 'Pass',
    result: 'Pass',
    findings: 'ok',
  })
  start()
})
