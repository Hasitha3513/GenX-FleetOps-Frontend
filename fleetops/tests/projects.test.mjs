import test from 'node:test'
import assert from 'node:assert/strict'
import { demo } from '../src/seed.ts'
import { allocate, startRun, day, fuelEntry, status } from '../src/domain.ts'
import {
  storage,
  saveStorage,
  saveProfile,
  addMilestone,
  fuelTrend,
} from '../src/enterprise/projectConfig.ts'
import { actors } from '../src/enterprise/access.ts'
import { features } from '../src/enterprise/registry.ts'
import { post } from '../src/enterprise/workflow.ts'
const setup = () => {
  const d = demo(),
    p = { id: 'new', site: 'Western', name: 'Test site', level: 0, cap: 1000 }
  d.projects.push(p)
  const profile = {
    code: 'ABC',
    site: p.site,
    name: p.name,
    phase: 'Active',
    value: '0',
    maxPlant: '0',
    progress: '10',
    lat: '',
    lng: '',
  }
  const profileAs = (v = {}) => saveProfile(d, p.id, { ...profile, ...v })
  return { d, p, profileAs }
}
test('aggregate tank stock, forecast, project isolation and grade protection', () => {
  const { d, p } = setup(),
    conf = { name: 'Depot', cap: '1000', grade: 'Diesel', low: '25', target: '80' }
  saveStorage(d, p.id, conf)
  fuelEntry(d, p.id, '', 'Refill', 200, 300)
  const add = (name) =>
    post(
      d,
      features.find((f) => f.key === 'tank'),
      { project: p.id, name, grade: 'Petrol', capacity: '500', level: '300', price: '320' },
      actors(d)[0],
    )
  add('Secondary')
  const s = storage(d, p)
  assert.deepEqual([s.cap, s.level, s.free], [1500, 500, 1000])
  assert.equal(s.tanks[0].order, 600)
  assert.equal(s.tanks[0].low, true)
  assert.equal(s.tanks[1].low, false)
  assert.equal(fuelTrend(d, p).days, null)
  assert.throws(() => add('depot'), /already used/)
  assert.throws(() => saveStorage(d, p.id, { ...conf, grade: 'Petrol' }), /Empty/)
  assert.throws(() => saveStorage(d, p.id, { ...conf, cap: '199' }), /Capacity/)
  assert.throws(() => saveStorage(d, p.id, { ...conf, target: '25' }), /target/)
  assert.equal(p.level, 200)
  assert.equal(
    storage(d, d.projects[0]).tanks.some((t) => t.name === 'Secondary'),
    false,
  )
})
test('phase, allocation limits and outstanding milestone checks', () => {
  const { d, p, profileAs } = setup()
  assert.throws(() => profileAs({ start: '2027-01-20', finish: '2027-01-19' }), /Finish/)
  profileAs({ phase: 'Planning', maxPlant: '1' })
  const available = d.vehicles.filter(
    (v) => !d.runs.some((r) => r.vehicle === v.id && r.state === 'Running'),
  )
  const [v, w] = available.filter((v) => !v.owner && status(d, v) === 'Available')
  assert.throws(() => allocate(d, available.find((v) => v.owner).id, p.id), /Hired/)
  allocate(d, v.id, p.id)
  assert.throws(() => allocate(d, w.id, p.id), /limit/)
  assert.throws(() => startRun(d, v.id, 'd0', v.meter, ''), /active/)
  addMilestone(p, { title: 'Gate', owner: 'Manager', due: day() })
  assert.throws(() => profileAs({ phase: 'Completed' }), /milestones/)
  p.milestones[0].done = day()
  profileAs({ phase: 'Completed' })
  assert.equal(p.profile.progress, 100)
  assert.throws(() => allocate(d, w.id, p.id), /closed/)
  allocate(d, v.id, '')
})
