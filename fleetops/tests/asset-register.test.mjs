import test from 'node:test'
import assert from 'node:assert/strict'
import { demo, empty } from '../src/seed.ts'
import { actors, records, scoped } from '../src/enterprise/access.ts'
import { plantSheet, assetEntries, currentPlantView } from '../src/enterprise/assetRegister.ts'
import { prepare, register } from '../src/enterprise/plants.ts'
import { validate } from '../src/enterprise/restore.ts'
import { post } from '../src/enterprise/workflow.ts'
import { features } from '../src/enterprise/registry.ts'
const f = (k) => features.find((x) => x.key === k)
const params = {
  plate: 'SER-99',
  brandId: 'type1-make0',
  modelId: 'type1-make0-0',
  model: 'Model',
  meter: 0,
  owner: '',
  charge: 0,
  hire: 0,
  unit: 'HR',
}
test('auto-inclusion, creation opt-out, stable plant key and no synthetic purchase entries', () => {
  const db = prepare(empty())
  const a = register(db, 'type1', params)
  const b = register(db, 'type1', { ...params, plate: 'SER-100', assetEnabled: false })
  assert.deepEqual(
    plantSheet(db).rows.map((r) => r[0]),
    [a.plantNo],
  )
  assert.equal(plantSheet(db).rows[0].at(-1), 'Pending valuation')
  assert.equal(plantSheet(db, true).rows[0][0], b.plantNo)
  assert.equal(assetEntries(db).length, 0)
  assert.equal(validate(structuredClone(db)).vehicles[1].assetEnabled, false)
  b.assetEnabled = 'false'
  assert.throws(() => validate(db), /Invalid vehicle/)
})
test('disabled item cannot be capitalized, valuation and lease survive hiding and restoration', () => {
  const d = prepare(demo()),
    admin = actors(d)[0],
    v = d.vehicles.find((x) => !x.owner)
  const terms = {
    vehicle: v.id,
    date: '2015-01-01',
    price: '90000',
    setup: '10000',
    residual: '30000',
    months: '24',
    source: 'Lease',
    installments: '12',
    principal: '2000',
    interest: '10',
  }
  v.assetEnabled = false
  assert.throws(() => post(d, f('asset'), terms, admin), /Enable/)
  assert.equal(records(d, 'asset').length, 0)
  v.assetEnabled = true
  post(d, f('asset'), terms, admin)
  const saved = structuredClone(f('asset').analysis(d))
  assert.equal(saved[2].rows.length, 12)
  v.assetEnabled = false
  assert.equal(assetEntries(d).length, 0)
  assert.equal(records(d, 'asset').length, 1)
  assert.ok(
    f('asset')
      .analysis(d)
      .every((s) => !s.rows.some((r) => r[0] === v.plantNo || r[0] === v.assetLabel)),
  )
  assert.ok(
    f('plantExceptions')
      .analysis(d)[0]
      .rows.some((r) => r[0] === v.plantNo),
  )
  v.assetEnabled = true
  assert.deepEqual(f('asset').analysis(d), saved)
  assert.throws(() => post(d, f('asset'), terms, admin))
  assert.equal(assetEntries(d).length, 1)
})
test('legacy company and hired items partition the project-scoped plant list', () => {
  const d = prepare(demo()),
    a = { ...actors(d).find((x) => x.role === 'Analyst'), project: 'p0' }
  const v = d.vehicles.find((x) => x.owner)
  assert.ok(plantSheet(d, true).rows.some((r) => r[0] === v.plantNo && r.at(-1) === 'Hired plant'))
  d.vehicles.forEach((x) => {
    if (!x.owner) x.assetEnabled = false
  })
  const view = scoped(d, a)
  assert.equal(plantSheet(view).rows.length, 0)
  assert.deepEqual(
    plantSheet(view, true).rows.map((r) => r[0]),
    d.vehicles.filter((x) => x.project === 'p0').map((x) => x.plantNo),
  )
})

test('a historical run cannot expose a reassigned plant in the current exceptions report', () => {
  const d = prepare(demo())
  const run = d.runs[0],
    v = d.vehicles.find((x) => x.id === run.vehicle)
  v.assetEnabled = false
  v.project = d.projects.find((x) => x.id !== run.project).id
  const a = { ...actors(d).find((x) => x.role === 'Analyst'), project: run.project }
  const snapshot = scoped(d, a)
  assert.ok(snapshot.vehicles.some((x) => x.id === v.id))
  assert.equal(currentPlantView(snapshot, a.project, '', v.plate).vehicles.length, 0)
  assert.equal(currentPlantView(d, '', v.project, v.plate).vehicles.length, 1)
})
