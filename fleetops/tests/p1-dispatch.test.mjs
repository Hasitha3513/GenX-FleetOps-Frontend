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

import { dailyChecks } from '../src/enterprise/dispatchOps.ts'
test('G05 G06 planned slot links on scan, zero-use cancellation releases with original meter', () => {
  const { d, a, s, add, next } = fixture()
  const v = d.vehicles.find((x) => status(d, x) === 'Available'),
    driver = d.drivers.at(-1).id
  const date = shift(day(), -1),
    start = date + 'T08:00',
    end = date + 'T10:00'
  const slot = add('booking', { vehicle: v.id, driver, start, end, task: 'test' })
  const meter = v.meter
  startRun(d, v.id, driver, meter, '', new Date(start + ':00+05:30'))
  const run = d.runs[0]
  run.maker = a.id
  assert.equal(slot.run, run.id)
  const e = add('abort', { run: run.id, reason: 'Site closed' })
  assert.throws(() => next(e), /different/)
  next(e, s)
  assert.equal(run.state, 'Cancelled')
  assert.equal(run.to, meter)
  assert.equal(status(d, v), 'Available')
  assert.equal(run.to - run.from, 0)
  const slot2 = add('booking', {
    vehicle: v.id,
    driver,
    start: date + 'T12:00',
    end: date + 'T13:00',
    task: 'test',
  })
  add('unused', { booking: slot2.id, reason: 'Rain' })
  assert.equal(slot2.state, 'Unused')
})
test('G33 coverage is site and date limited, excludes the maker', () => {
  const { d, s, add } = fixture(),
    deputy = { ...s, id: 'deputy' }
  d.office.accounts.push(deputy)
  add('cover', { project: 'p0', supervisor: s.id, deputy: deputy.id, start: day(), end: day() })
  assert.ok(mayReview(deputy, d, { project: 'p0' }))
  assert.ok(
    !mayReview(deputy, d, { project: 'p1' }) &&
      !mayReview(deputy, d, { project: 'p0', maker: deputy.id }),
  )
  assert.ok(!mayReview(deputy, d, { project: 'p0' }, shift(day(), 1)))
  assert.ok(!mayReview(s, d, { project: 'p0' }))
})
test('G34 returned work retains the decision after resubmission and cancellation', () => {
  const { s, add } = fixture()
  const req = {
    type: 'Truck',
    task: 'soil',
    project: 'p0',
    start: day() + 'T08:00',
    end: day() + 'T10:00',
  }
  const e = add('request', req)
  add('requestDecision', { request: e.id, action: 'Return', reason: 'Clarify' }, s)
  const n = add('request', { ...req, task: 'soil 10t', previous: e.id })
  assert.equal(n.previousDecision, 'Clarify')
  add('requestDecision', { request: n.id, action: 'Cancel', reason: 'Storm' })
  assert.equal(n.state, 'Cancelled')
})
test('G36 missing days and variances block close until checked', () => {
  const { d, add } = fixture()
  const project = 'p0',
    date = first(day(), -1),
    month = date.slice(0, 7)
  d.runs = [
    {
      ...d.runs[0],
      start: date + 'T08:00+05:30',
      end: date + 'T09:00+05:30',
      project,
      unit: 'KM',
      from: 4,
      to: 20,
      state: 'Approved',
    },
  ]
  const close = () => add('period', { project, month, signature: 'OK' })
  assert.throws(close, /daily sheets/)
  const values = { project, date, count: '1', km: '2', hr: '0', note: 'Signed' }
  add('dailySheet', values)
  assert.equal(dailyChecks(d, project, month)[0].status, 'Unresolved')
  assert.throws(close, /daily sheets/)
  add('dailySheet', { ...values, km: '16' })
  assert.equal(close().state, 'Closed')
})
