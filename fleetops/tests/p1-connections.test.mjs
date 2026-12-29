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

import { batchLines } from '../src/enterprise/connections.ts'
import { readings } from '../src/enterprise/observations.ts'
test('G49 accepted device samples update the route, packet gaps, delay and repeated sequence stay visible', () => {
  const { d, add } = fixture(),
    v = d.vehicles[0]
  const p = add('pair', { ref: 'GPS', type: 'GPS', project: v.project, vehicle: v.id, interval: '5' })
  const feed = (seq, minute) =>
    add('telemetry', {
      device: p.id,
      sequence: String(seq),
      timestamp: shift(day(), -1) + 'T08:' + minute,
      lat: '6.8',
      lng: '80.1',
      km: '120',
      hours: '60',
      litres: '50',
      speed: '30',
    })
  assert.equal(feed(1, '00').state, 'Accepted')
  assert.equal(feed(3, '10').gap, '1')
  assert.equal(feed(3, '10').state, 'Repeated')
  assert.equal(feed(2, '05').state, 'Delayed')
  assert.equal(readings(d, v.id).length, 2)
  assert.equal(readings(d, v.id)[0].hours, '60')
})
test('G50 weighbridge, pump and dip tickets post exactly once with separate override evidence', () => {
  const { d, user, add, next } = fixture(),
    r = d.runs.find((x) => x.state === 'Approved' && x.project === get(d.vehicles, x.vehicle).project)
  const project = r.project,
    p = get(d.projects, project),
    level = p.level
  for (const type of ['Weighbridge', 'Pump', 'Tank']) {
    const device = add('pair', { type, ref: type, project, interval: '10' }).id
    const ticket = {
      device,
      ref: 'T',
      measured: '10',
      run: type === 'Tank' ? '' : r.id,
      price: '200',
      capacity: '100',
      override: '9',
    }
    assert.throws(() => add('measurement', ticket), /override/)
    const e = add('measurement', { ...ticket, reason: 'Calibrated' }, user('Analyst'))
    next(e)
    assert.equal(e.measured, '10')
    assert.equal(e.effective, '9')
    assert.ok(e.reviewer && e.posted)
    assert.throws(() => next(e), /further/)
    assert.throws(() => add('measurement', ticket), /Duplicate/)
  }
  assert.equal(records(d, 'dip').length, 1)
  assert.equal(records(d, 'load')[0].tonnes, '0.009')
  assert.equal(p.level, level - 9)
})
test('G51 due local receipt only once, future occurrences queue and exhausted retries escalate', () => {
  const { d, add } = fixture()
  const schedule = (recipient) =>
    add('delivery', { report: 'Fleet', recipient, due: day(), frequency: 'Daily', channel: 'In_app' })
  const send = (job, outcome = 'Success') => add('attempt', { delivery: job.id, outcome, receipt: 'R' })
  const e = schedule('Reviewer')
  send(e, 'Failure')
  send(e)
  assert.equal(e.state, 'Delivered')
  assert.throws(() => send(e), /delivery/i)
  assert.equal(records(d, 'delivery')[0].due, shift(day(), 1))
  assert.throws(() => send(records(d, 'delivery')[0]), /due/)
  const f = schedule('Manager')
  for (let i = 0; i < 3; i++) send(f, 'Failure')
  assert.equal(f.state, 'Escalated')
  assert.ok(f.escalatedTo)
})
test('G52 frozen driver and cost lines reconcile after rejection and retry, accepted lines cannot replay', () => {
  const { d, add } = fixture()
  const run = d.runs.find((x) => x.state === 'Approved')
  const b = add('batchExport', { project: run.project, month: day(run.start).slice(0, 7) })
  const lines = batchLines(d, b)
  assert.ok(lines.length >= 2)
  const ack = (line, ref, outcome) => add('ack', { line: line.id, ref, outcome, message: 'reply' })
  ack(lines[0], 'reject', 'Rejected')
  lines.forEach((l, i) => ack(l, 'A' + i, 'Accepted'))
  assert.throws(() => ack(lines[0], 'retry', 'Accepted'), /Invalid Line|already accepted/i)
  const rows = f('ack').analysis(d)[0].rows
  assert.ok(rows.every((r) => r[3] === r[4] && r[7] === 0))
})
