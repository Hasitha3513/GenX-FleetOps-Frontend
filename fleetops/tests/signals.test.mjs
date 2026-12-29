import test from 'node:test'
import assert from 'node:assert/strict'
import { demo } from '../src/seed.ts'
import { validate, mergeRows, importRows } from '../src/enterprise/restore.ts'
import { actors } from '../src/enterprise/access.ts'
import { post } from '../src/enterprise/workflow.ts'
import { features } from '../src/enterprise/registry.ts'
const f = (k) => features.find((x) => x.key === k)
test('Legacy restore, missing references and duplicate CSV rows', () => {
  const d = demo(),
    text = 'name,phone,reference\nDriver A,0000,ref01'
  assert.equal(validate(d).runs.length, d.runs.length)
  mergeRows(d, text)
  assert.equal(importRows(d, text)[0].problem, 'Duplicate identity')
  d.runs[0].vehicle = 'unknown'
  assert.throws(() => validate(d), /Invalid running/)
})
test('Location, loss and speeding checks on simulated device inputs', () => {
  const d = demo(),
    a = actors(d)[0]
  post(d, f('fence'), { project: 'p0', lat: '7', lng: '80', radius: '100', speed: '60' }, a)
  const p = {
    vehicle: 'v0',
    timestamp: '2026-01-01T08:00',
    lat: '7',
    lng: '80',
    speed: '20',
    km: '20',
    hours: '30',
    pto: '5',
    litres: '80',
    braking: 'Normal',
    idle: '5',
  }
  assert.equal(post(d, f('position'), p, a).zone, 'Inside')
  const r = post(
    d,
    f('position'),
    { ...p, lat: '7.01', speed: '75', litres: '20', timestamp: '2026-01-01T08:05' },
    a,
  )
  assert.equal(r.zone, 'Outside')
  assert.match(r.flags, /Speed.*Fuel drop/)
})
