import test from 'node:test'
import assert from 'node:assert/strict'
import { demo, empty } from '../src/seed.ts'
import { register, configure, prepare } from '../src/enterprise/plants.ts'
import { allocate, resolveCode, startRun, fuelEntry, beginJob } from '../src/domain.ts'
import { mergeRows } from '../src/enterprise/restore.ts'
const asset = (plate, type = 'type1') => ({
  plate,
  brandId: type + '-make0',
  modelId: type + '-make0-0',
  model: 'Model',
  meter: 0,
  owner: '',
  charge: 0,
  hire: 0,
  unit: 'HR',
})
test('plant numbering is independent, stable across patterns and never bypassed by vehicle CSV', () => {
  const d = prepare(empty()),
    add = (i, p) => register(d, 'type' + i, asset(p, 'type' + i))
  const a = add(2, 'ABC')
  assert.equal(a.plantNo, 'DT 001')
  assert.equal(add(1, 'B').plantNo, 'TE 001')
  assert.equal(add(2, 'D').plantNo, 'DT 002')
  const type = d.plantTypes[2]
  assert.throws(() => configure(d, { ...type, prefix: 'TE' }))
  assert.throws(() => configure(d, { ...type, next: 1 }))
  configure(d, { ...type, prefix: 'DTX', digits: 4 })
  assert.equal(add(2, 'C').plantNo, 'DTX 0003')
  assert.equal(prepare(d).vehicles[0].plantNo, 'DT 001')
  assert.throws(() => mergeRows(d, 'plate,model,unit,meter,project\nX,Y,KM,0,P'))
  assert.throws(() => add(2, 'ABC'))
  assert.throws(() => add(2, 'DT001'))
})
test('legacy assets migrate once, unregistered assets cannot operate', () => {
  const d = demo()
  delete d.plantTypes
  for (const v of d.vehicles) delete v.plantNo
  const v = prepare(d).vehicles[0]
  assert.equal(resolveCode(d, v.plantNo).vehicle, v.id)
  assert.equal(resolveCode(d, v.plate).vehicle, v.id)
  delete v.plantNo
  d.jobs.push({ id: 'test', vehicle: v.id, status: 'Scheduled' })
  for (const op of [
    () => prepare(d),
    () => allocate(d, v.id, 'p0'),
    () => startRun(d, v.id, 'd1', 1, ''),
    () => fuelEntry(d, v.project, v.id, 'Station', 1, 1),
    () => beginJob(d, 'test'),
  ])
    assert.throws(op, /Master Plant/)
})
import { setBranch, pathOf, available } from '../src/enterprise/catalog.ts'
test('category migration preserves numbers and custom prefixes and is repeatable', () => {
  const d = prepare(empty())
  const a = register(d, 'type1', asset('EX'))
  d.plantTypes = d.plantTypes.slice(0, 11)
  d.plantTypes.push({ ...d.plantTypes[1], id: 'mine', name: 'Owned rig', prefix: 'WE' })
  delete d.categories
  prepare(d)
  const t = d.plantTypes.find((t) => t.prefix === 'WE')
  assert.equal(t.id, 'mine')
  assert.equal(pathOf(d, t).category.name, 'Custom equipment')
  assert.equal(a.plantNo, 'TE 001')
  assert.equal(register(d, 'type1', asset('NEXT')).plantNo, 'TE 002')
  const snapshot = JSON.stringify(d)
  assert.equal(JSON.stringify(prepare(d)), snapshot)
})
test('pause, rename and invalid category assignments', () => {
  const d = prepare(empty()),
    t = d.plantTypes.find((t) => t.prefix === 'WE')
  const a = register(d, t.id, asset('E1', t.id))
  const { category, family } = pathOf(d, t)
  assert.equal(category.name, 'Earthmoving')
  assert.equal(family.name, 'Excavator')
  assert.throws(() => setBranch(d, { ...category, id: 'dupe' }))
  assert.throws(() => configure(d, { ...t, family: d.plantTypes[0].family }))
  setBranch(d, { ...category, enabled: false, name: 'Earthworks' })
  assert.equal(available(d, t), false)
  assert.throws(() => register(d, t.id, asset('E2', t.id)))
  assert.equal(prepare(d).vehicles[0].plantNo, a.plantNo)
  setBranch(d, { ...category, enabled: true })
  assert.equal(register(d, t.id, asset('E2', t.id)).plantNo, 'WE 002')
})
import { numberFor } from '../src/enterprise/plants.ts'
test('number preview and save skip historical numbers from a different category and reserved serials', () => {
  const d = prepare(empty()),
    truck = d.plantTypes[2],
    excavator = d.plantTypes[1]
  const old = register(d, truck.id, asset('EX-123', truck.id))
  configure(d, { ...truck, prefix: 'TIP' })
  configure(d, { ...excavator, prefix: 'DT', digits: 4 })
  assert.equal(numberFor(d, excavator), 'DT 0002')
  register(d, truck.id, asset('dt-0002', truck.id))
  assert.equal(numberFor(d, excavator), 'DT 0003')
  assert.equal(numberFor(d, excavator, 'DT-003'), 'DT 0004')
  const added = register(d, excavator.id, asset('DT-003'))
  assert.equal(added.plantNo, 'DT 0004')
  assert.equal(old.plantNo, 'DT 001')
  assert.equal(excavator.next, 5)
  assert.throws(() => register(d, excavator.id, asset('dt-01')), /Duplicate/)
  added.plantNo = 'DT 0001'
  assert.throws(() => prepare(d), /Duplicate plant/)
})
test('stale restored counters cannot reuse plant numbers and failed attempts do not consume numbers', () => {
  const d = prepare(empty()),
    t = d.plantTypes[1]
  register(d, t.id, asset('ABC'))
  register(d, t.id, asset('DEF'))
  t.next = 1
  prepare(d)
  assert.equal(numberFor(d, t), 'TE 003')
  assert.throws(() => register(d, t.id, asset('DEF')))
  assert.equal(register(d, t.id, asset('NEW')).plantNo, 'TE 003')
})
