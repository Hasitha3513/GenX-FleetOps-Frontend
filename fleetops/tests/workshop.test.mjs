import test from 'node:test'
import assert from 'node:assert/strict'
import { demo } from '../src/seed.ts'
import { startRun, beginJob, finishJob, status } from '../src/domain.ts'
import { actors } from '../src/enterprise/access.ts'
import { post, advance } from '../src/enterprise/workflow.ts'
import { features } from '../src/enterprise/registry.ts'
import { control } from '../src/enterprise/running.ts'
const f = (k) => features.find((x) => x.key === k)
test('Defect blocks release until a repair and independent check', () => {
  const d = demo(),
    a = actors(d)[0],
    b = actors(d).find((x) => x.role === 'Technician'),
    v = d.vehicles.find((x) => status(d, x) === 'Available'),
    driver = d.drivers.at(-1).id
  const e = post(
    d,
    f('inspection'),
    {
      vehicle: v.id,
      driver,
      phase: 'Pre-start',
      brakes: 'Fail',
      tyres: 'Pass',
      lights: 'Pass',
      leaks: 'Pass',
      result: 'Critical',
      findings: 'brakes',
    },
    b,
  )
  const attempt = () => {
    const next = structuredClone(d)
    startRun(next, v.id, driver, v.meter, '')
    control(d, next, a, false)
  }
  assert.throws(attempt, /Critical/)
  beginJob(d, e.job)
  finishJob(d, e.job, 100)
  assert.throws(attempt, /Critical/)
  advance(d, f('inspection'), e.id, a, 'checked')
  attempt()
})
test('Tyre cost per km accumulates across moves', () => {
  const d = demo(),
    a = actors(d)[0],
    tyre = {
      serial: 'A',
      vehicle: 'v0',
      axle: '1',
      position: 'L',
      meter: '500',
      tread: '7',
      cost: '20000',
      reason: 'replace',
      operation: 'Fit',
    }
  post(d, f('tyre'), tyre, a)
  const next = post(
    d,
    f('tyre'),
    { ...tyre, operation: 'Rotate', position: 'R', meter: '10500', cost: '0' },
    a,
  )
  assert.equal(next.perKm, '2')
})
