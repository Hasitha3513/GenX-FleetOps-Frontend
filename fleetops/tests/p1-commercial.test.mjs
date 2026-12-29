import test from 'node:test'
import assert from 'node:assert/strict'
import { demo } from '../src/seed.ts'
import { actors, mayReview, record, records } from '../src/enterprise/access.ts'
import { post, advance } from '../src/enterprise/workflow.ts'
import { features } from '../src/enterprise/registry.ts'
import { day, first, shift, stock, status, move, startRun, stats, get } from '../src/domain.ts'
const f = (k) => features.find((x) => x.key === k)
function fixture() {
  const d = demo(),
    list = actors(d),
    a = list[0],
    user = (role) => list.find((x) => x.role === role),
    s = user('Supervisor'),
    b = user('Storekeeper'),
    tech = user('Technician')
  const add = (key, values, actor = a) => post(d, f(key), values, actor)
  const next = (e, actor = a, reason = 'checked', values = {}) =>
    advance(d, f(e.kind), e.id, actor, reason, values)
  return { d, a, s, b, tech, user, add, next }
}

import { fuelEntry } from '../src/domain.ts'
import { shiftActuals, bridge, contractDays } from '../src/enterprise/commercial.ts'
test('G16 G17 hire changes prorate by eligible days and both fuel routes keep the original terms', () => {
  const { d, add, next, user } = fixture()
  const v = d.vehicles.find((x) => x.owner && status(d, x) === 'Available')
  const opts = {
    vehicle: v.id,
    ref: 'C1',
    start: '2024-01-01',
    end: '2024-01-31',
    rate: '15',
    minimum: '0',
    overtime: '0',
    standby: '0',
    daily: '100',
    monthly: '3100',
    fuelPolicy: 'Included',
  }
  const old = add('contract', opts)
  startRun(d, v.id, d.drivers.at(-1).id, v.meter, '', new Date('2024-01-03T06:00Z'))
  const r = d.runs[0]
  Object.assign(r, { state: 'Approved', end: '2024-01-03T07:00Z', to: r.from + 10 })
  const latest = add('contract', {
    ...opts,
    ref: 'C2',
    previous: old.id,
    rate: '25',
    start: '2024-01-16',
    fuelPolicy: 'Deduct',
  })
  const pause = add(
    'offHire',
    { agreement: latest.id, start: '2024-01-16', end: '2024-01-17', reason: 'Repair' },
    user('Accountant'),
  )
  next(pause)
  assert.equal(contractDays(d, old, '2024-01').active, 15)
  assert.equal(r.hire, 15)
  const adj = add('special', {
    agreement: latest.id,
    month: '2024-01',
    basis: 'Month',
    days: '0',
    overtime: '0',
    standby: '0',
    breakdown: '0',
  })
  assert.equal(+adj.amount, 1400)
  fuelEntry(d, v.project, v.id, 'Station', 5, 300, '2024-01-26', r.id)
  add('voucher', {
    run: r.id,
    ref: 'R',
    payer: 'Station',
    receipt: 'data:image/jpeg;base64,/9j/2Q==',
    station: 'Station',
    grade: 'Diesel',
    litres: '5',
    price: '300',
    meter: '10',
    full: 'Yes',
    capacity: '80',
  })
  assert.ok(d.fuel[0].included && d.fuel[1].included)
  assert.equal(d.fuel[0].contract, d.fuel[1].contract)
})
test('G37 G38 G39 productive hours, resource shortages and contribution reconcile', () => {
  const { d, a, add } = fixture()
  const s = add('planShift', {
    project: 'p0',
    task: 'Transport',
    start: day() + 'T00:00',
    end: day() + 'T23:59',
    vehicles: '10',
    drivers: '10',
    trips: '12',
    tonnes: '55',
    hours: '160',
  })
  d.runs = [{ ...d.runs[0], project: 'p0', state: 'Approved', start: day() + 'T08:00+05:30', id: 'r' }]
  record(d, a, 'timecard', { run: 'r', working: '80', waiting: '4', idle: '1' })
  record(d, a, 'load', { run: 'r', tonnes: '10' })
  const t = shiftActuals(d, s)
  assert.equal(t.utilisation, 50)
  assert.equal(t.waiting, 4)
  assert.equal(t.vehicles, 10)
  assert.equal(t.tonnes, 10)
  record(d, a, 'siteSpend', { project: 'p0', expenses: '500' })
  const [profit, , , , contribution] = bridge(d, 'p0')
  assert.equal(contribution, profit - 500)
})
test('G40 only unbilled certified work from one client and site can share an invoice', () => {
  const { d, a, add } = fixture()
  const cert = (ref) =>
    record(
      d,
      a,
      'cert',
      { project: 'p0', billing: 'External', run: ref, client: 'AC', amount: '300', engineer: 'X' },
      'Certified',
    )
  const x = cert('1'),
    y = cert('2')
  const values = {
    certificate: x.id,
    additional: y.id,
    ref: 'IV',
    date: day(),
    due: day(),
    retention: '10',
    stage: 'Phase 1',
  }
  const inv = add('invoice', values)
  assert.equal(inv.amount, '600')
  assert.equal(inv.held, '60')
  assert.equal(JSON.parse(inv.lines).length, 2)
  assert.throws(
    () => add('invoice', { ...values, certificate: y.id, additional: '', ref: 'IV2' }),
    /unbilled/,
  )
  const collect = () => add('collection', { invoice: inv.id, amount: '600', date: day(), ref: 'P' })
  assert.throws(collect, /retention/)
  add('releaseRetention', { invoice: inv.id, milestone: 'Handed over', ref: 'Rel' })
  collect()
})
