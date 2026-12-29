import test from 'node:test'
import assert from 'node:assert/strict'
import { demo, empty } from '../src/seed.ts'
import { register, prepare } from '../src/enterprise/plants.ts'
import { saveLevels, resolveModel, changeName, importModels } from '../src/enterprise/makes.ts'
test('catalog covers every standard type and scopes even a shared make by type', () => {
  const d = prepare(empty())
  for (const t of d.plantTypes)
    assert.ok(
      d.makes.some((b) => b.type === t.id && b.models.length),
      t.name,
    )
  const we = d.makes.find((b) => b.name === 'Volvo' && b.type === 'std-WE')
  const te = d.makes.find((b) => b.name === 'Volvo' && b.type === 'type1')
  assert.throws(() => resolveModel(d, we.type, te.id, te.models[0].id))
  assert.throws(() => resolveModel(d, we.type, we.id, te.models[0].id))
  assert.throws(() =>
    register(d, we.type, {
      model: 'Volvo EW160E',
      plate: 'ABC',
      meter: 0,
      charge: 0,
      hire: 0,
      unit: 'HR',
    }),
  )
  assert.equal(resolveModel(d, we.type, we.id, we.models[0].id).model, 'Volvo EW160E')
})
test('exact migration, rename, pause and restore preserve identity', () => {
  const d = demo(),
    v = d.vehicles.find((v) => v.model === 'Toyota Hilux'),
    old = v.plantNo
  delete d.makes
  for (const a of d.vehicles) {
    delete a.brandId
    delete a.modelId
  }
  prepare(d)
  assert.ok(v.modelId)
  assert.ok(d.vehicles.find((a) => a.model === 'Road Roller' && !a.brandId))
  changeName(d, v.typeId, v.brandId, { id: v.modelId, name: 'Hilux 4x4', enabled: false })
  prepare(d)
  assert.equal(v.model, 'Toyota Hilux 4x4')
  assert.equal(v.plantNo, old)
  assert.throws(() => resolveModel(d, v.typeId, v.brandId, v.modelId))
  assert.throws(() =>
    changeName(d, v.typeId, v.brandId, { id: 'bad', name: ' HILUX 4x4 ', enabled: true }),
  )
  assert.deepEqual(prepare(structuredClone(d)), d)
})
test('CSV matching is idempotent, supports quoted commas, and rejects entire invalid batch', () => {
  const d = prepare(empty()),
    file = 'prefix,brand,model\nTE,Komatsu,"X, Y"'
  assert.equal(importModels(d, file), 1)
  assert.equal(importModels(d, file), 0)
  const n = d.makes.length
  assert.throws(() => importModels(d, file + '\nTE,New,Valid\nINVALID,Brand,Model'), /Row 4/)
  assert.equal(d.makes.length, n)
  prepare(d)
})
test('family-specific hierarchy requires complete paths and distinct level labels', () => {
  const d = prepare(empty()),
    family = d.plantTypes[1].family
  const l = { label: 'Mobility', values: {} }
  assert.throws(() => saveLevels(d, family, [l]))
  for (const t of d.plantTypes.filter((t) => t.family === family))
    l.values[t.id] = t.id === 'std-WE' ? 'Wheels' : 'Tracks'
  assert.throws(() => saveLevels(d, family, [l, l]))
  saveLevels(d, family, [l])
  assert.equal(prepare(d).levels[family][0].values['std-WE'], 'Wheels')
  saveLevels(d, family, [])
  assert.equal(d.levels[family].length, 0)
})
