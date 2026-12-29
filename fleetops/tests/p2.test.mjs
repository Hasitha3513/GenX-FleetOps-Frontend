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

import { allocate } from '../src/domain.ts'
test('G24 recurring equivalent descriptions trigger one investigation per plant and code', () => {
  const { d, add, next } = fixture()
  const code = add('failureCode', { ref: 'HYD', name: 'Hydraulic leakage', threshold: '2', days: '30' })
  for (const fault of ['Oil leak', 'Seal dripping', 'Drip']) {
    d.jobs.push({ id: fault, vehicle: 'v0', project: 'p0', status: 'In progress' })
    add('card', {
      code: code.id,
      job: fault,
      fault,
      cause: 'Wear',
      repair: 'Replace',
      estimate: '10',
      labourHours: '1',
      hourlyRate: '5',
      other: '0',
    })
  }
  const cases = records(d, 'recurrence')
  assert.equal(cases.length, 1)
  assert.equal(cases[0].count, '3')
  next(cases[0])
  assert.equal(cases[0].state, 'Resolved')
})
test('equipment custody prevents double issue and transfer before return', () => {
  const { d, add, next } = fixture(),
    v = d.vehicles.find((v) => v.img === 1 && status(d, v) === 'Available')
  const issue = () =>
    add('custody', { vehicle: v.id, custodian: 'A', location: 'Bay', due: day(), condition: 'OK' })
  const e = issue()
  assert.throws(issue, /issued/)
  assert.throws(() => allocate(d, v.id, ''), /Return/)
  next(e)
  allocate(d, v.id, '')
})
import { labels } from '../src/enterprise/mobileStock.ts'
test('G30 scan matches one bin, mismatched recount and self approval are blocked', () => {
  const { d, b, add, next } = fixture(),
    scan = labels(d)[0].code
  const count = (v) => add('blindCount', { scan, counted: '7', recount: v }, b)
  assert.throws(() => count('6'), /differ/)
  const e = count('7')
  assert.throws(() => next(e, b), /different/)
  next(e)
  assert.equal(stock(d, e.part, e.store), 7)
  const stale = count('7')
  move(d, e.part, e.store, 'Receive', 2)
  assert.throws(() => next(stale), /changed/)
})
import { backtest } from '../src/enterprise/advanced.ts'
test('G53 payload, sequence, matching run and signed delivery evidence', () => {
  const { d, add, next } = fixture()
  const date = shift(day(), -1),
    vehicle = 'v0',
    driver = 'd0'
  d.runs.push({
    id: 'rr',
    vehicle,
    driver,
    project: d.vehicles[0].project,
    start: date + 'T08:00+05:30',
    end: date + 'T12:00+05:30',
    state: 'Approved',
  })
  const r = add('route', { ref: 'R', date, vehicle, driver, capacity: '100' })
  const stop = (sequence, weight, start, end) =>
    add('stop', {
      route: r.id,
      sequence,
      weight,
      destination: 'Site ' + sequence,
      start: date + 'T' + start,
      end: date + 'T' + end,
    })
  const one = stop('1', '70', '08:00', '09:00')
  assert.throws(() => stop('2', '31', '10:00', '11:00'), /Payload/)
  const two = stop('2', '30', '10:00', '11:00')
  next(
    r,
    actors(d).find((x) => x.role === 'Supervisor'),
  )
  const deliver = (s, time, recipient = 'A') =>
    add('proof', { run: 'rr', stop: s.id, actual: date + 'T' + time, recipient, receiptRef: s.id })
  assert.throws(() => deliver(two, '10:05'), /order/)
  assert.throws(() => deliver(one, '08:20', ''), /Recipient/)
  deliver(one, '08:20')
  deliver(two, '11:10')
  assert.equal(r.state, 'Completed')
  assert.equal(two.outcome, 'Late')
  assert.throws(() => deliver(two, '11:10'))
})
test('G54 walk-forward quality avoids future information and counts false alarms', () => {
  const { d, a } = fixture(),
    v = d.vehicles[0]
  assert.equal(backtest(d, v).summary.at(-1), 'Insufficient data')
  for (const n of [0, 10, 30, 80])
    record(d, a, 'rescue', { vehicle: v.id, start: shift('2020-01-01', n) })
  const x = backtest(d, v)
  assert.deepEqual(x.summary.slice(2, 7), [1, 35, 20, 1, 0])
  assert.equal(x.detail[0][2], 15)
})
