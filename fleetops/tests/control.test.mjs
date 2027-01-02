import test from 'node:test'
import assert from 'node:assert/strict'
import { demo } from '../src/seed.ts'
import { startRun, resolveCode, status, qrText } from '../src/domain.ts'
import { actors, records } from '../src/enterprise/access.ts'
import { post, advance } from '../src/enterprise/workflow.ts'
import { features } from '../src/enterprise/registry.ts'
import { control, flush } from '../src/enterprise/running.ts'
const f = (k) => features.find((x) => x.key === k)
test('QR rotation invalidates old label and recognizes legacy plate JSON', () => {
  const d = demo(),
    a = actors(d)[0],
    v = d.vehicles[0]
  post(d, f('rotate'), { type: 'Vehicle', vehicle: v.id, reason: 'lost' }, a)
  assert.throws(() => resolveCode(d, qrText('vehicle', v.id)))
  assert.equal(resolveCode(d, qrText('vehicle', v.qr)).vehicle, v.id)
  assert.equal(resolveCode(d, JSON.stringify({ registrationNumber: v.plate })).vehicle, v.id)
})
test('Offline retries do not create duplicate charges', () => {
  const d = demo(),
    a = actors(d)[0],
    v = d.vehicles.find((x) => status(d, x) === 'Available'),
    b = structuredClone(d)
  startRun(d, v.id, d.drivers.at(-1).id, v.meter, '')
  control(b, d, a, true)
  flush(d)
  flush(d)
  assert.equal(records(d, 'queue').length, 1)
  assert.equal(records(d, 'queue')[0].state, 'Acknowledged locally')
})
test('A second reviewer is required to reopen a period', () => {
  const d = demo(),
    a = actors(d)[0],
    e = post(d, f('period'), { project: 'p0', month: '2020-02', signature: 'A' }, a)
  assert.throws(() => advance(d, f('period'), e.id, a, 'repair'))
  advance(
    d,
    f('period'),
    e.id,
    actors(d).find((a) => a.role === 'Supervisor'),
    'late charge',
  )
  assert.equal(e.state, 'Reopened')
})

test('offline conflicts stay local to the original project and cannot be retried away', () => {
  const d = demo(),
    a = actors(d)[0],
    v = d.vehicles.find((x) => status(d, x) === 'Available')
  const old = structuredClone(d)
  startRun(d, v.id, d.drivers.at(-1).id, v.meter, '')
  control(old, d, a, true)
  for (const patch of [
    { from: v.meter + 1 },
    { to: v.meter + 2 },
    { state: 'Cancelled' },
    { project: 'other' },
  ]) {
    const copy = structuredClone(d)
    const item = records(copy, 'queue')[0]
    Object.assign(
      copy.runs.find((r) => r.id === item.run),
      patch,
    )
    flush(copy, { ...a, project: 'unrelated' })
    assert.equal(item.state, 'Queued')
    flush(copy, a)
    flush(copy, a)
    assert.equal(item.state, 'Conflict')
  }
})

test('offline start followed by an online end acknowledges the saved start only once', async () => {
  const { endRun } = await import('../src/domain.ts')
  const d = demo(),
    a = actors(d)[0],
    v = d.vehicles.find((x) => status(d, x) === 'Available')
  const old = structuredClone(d),
    driver = d.drivers.at(-1).id
  startRun(d, v.id, driver, v.meter, '')
  control(old, d, a, true)
  const started = structuredClone(d)
  endRun(d, v.id, driver, v.meter + 1, '')
  control(started, d, a, false)
  assert.deepEqual(
    records(d, 'queue').map((x) => x.state),
    ['Acknowledged locally'],
  )
})
