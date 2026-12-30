import { test } from 'node:test'
import assert from 'node:assert/strict'
import { company, initial, makeMember, capacity } from '../src/features/saas/model.ts'
import { configureERP, available, selected } from '../src/features/saas/modes.ts'
import { bind, seed, loginDestination } from '../src/features/saas/tenant.ts'
import { grants } from '../src/features/saas/policy.ts'
import { register } from '../src/enterprise/plants.ts'
import { beginJob, finishJob } from '../src/domain.ts'
function setup() {
  const d = initial(),
    c = company('auto', 'QA Garage', 'Service')
  d.companies.push(c)
  const plan = d.plans.find((p) => p.name === c.plan)
  configureERP(c, ['plants', 'customers', 'maintenance', 'reports', 'workshop', 'hr'], plan)
  return { d, c, plan }
}
test('New garage provisions one workshop, skips projects and uses only chosen pages', async () => {
  const { d, c } = setup()
  const db = seed(c)
  const result = await loginDestination(d, 'owner.AUTO', 'AUTO', async () => ({ db, revision: 1 }))
  assert.equal(result.url, '?saas=erp#maintenance')
  const { actor } = bind(d, result.session, db)
  assert.equal(db.projects.length, 1)
  assert.equal(db.stores.length, 1)
  assert.deepEqual(actor.rights.pages.sort(), ['hr', 'maintenance', 'plants', 'reports', 'workshop'])
  assert.deepEqual(grants(d, c, makeMember('tech', 'Technician')).pages.sort(), [
    'maintenance',
    'workshop',
  ])
  assert.deepEqual(grants(d, c, makeMember('driver', 'Driver')).pages, [])
})
test('Changing company features preserves jobs and original records', async () => {
  const { d, c, plan } = setup(),
    db = seed(c)
  const brand = db.makes.find((x) => x.enabled && x.models.some((m) => m.enabled))
  const v = register(db, brand.type, {
    brandId: brand.id,
    modelId: brand.models.find((m) => m.enabled).id,
    plate: 'QA-001',
    meter: 10,
    unit: 'HR',
    owner: '',
    charge: 0,
    hire: 0,
    customer: 'Demo',
    assetEnabled: false,
  })
  v.project = 'garage-main'
  db.jobs.push({
    vehicle: v.id,
    id: 'job1',
    status: 'Scheduled',
    title: 'Oil service',
    customer: v.customer,
    estimate: 500,
    project: v.project,
    due: '2026-12-30',
    cost: 0,
  })
  beginJob(db, 'job1')
  finishJob(db, 'job1', 450)
  configureERP(c, available(plan), plan)
  const result = await loginDestination(d, 'owner.AUTO', 'AUTO', async () => ({ db, revision: 1 }))
  assert.equal(result.url, '?saas=erp#overview')
  assert.ok(bind(d, result.session, db).actor.rights.pages.includes('projects'))
  assert.equal(db.jobs[0].status, 'Completed')
  assert.equal(db.jobs[0].cost, 450)
  assert.equal(db.jobs[0].customer, 'Demo')
  assert.equal(v.assetEnabled, false)
})
test('Required modules and commercial plan limits cannot be bypassed', () => {
  const { d, c, plan } = setup()
  for (const selected of [['maintenance'], ['plants', 'customers'], ['plants', 'transfers']])
    assert.throws(() => configureERP(c, selected, plan))
  assert.throws(() => capacity(c, { ...plan, modules: ['Fleet'] }))
  assert.throws(() => configureERP(c, ['plants', 'maintenance', 'finance'], d.plans[0]))
  assert.equal(d.companies[0].mode, undefined)
})
test('A single company mixes projects and customer service without enabling other Fleet pages', async () => {
  const { d, c, plan } = setup()
  const keys = ['plants', 'projects', 'maintenance', 'customers', 'fuel', 'overview']
  configureERP(c, keys, plan)
  const db = seed(c)
  const login = await loginDestination(d, 'owner.AUTO', 'AUTO', async () => ({ db, revision: 1 }))
  assert.equal(login.url, '?saas=erp#overview')
  const { actor } = bind(d, login.session, db)
  assert.deepEqual(actor.rights.pages.sort(), ['fuel', 'maintenance', 'overview', 'plants', 'projects'])
  assert.deepEqual(grants(d, c, makeMember('tech', 'Technician')).pages, ['maintenance'])
  assert.deepEqual(selected(JSON.parse(JSON.stringify(c)), plan).sort(), keys.sort())
  assert.equal(c.mode, undefined)
  configureERP(c, ['plants'], plan)
  assert.deepEqual(bind(d, login.session, db).actor.rights.pages, ['plants'])
})
test('Existing company settings are preserved until feature choices are saved', () => {
  const { c, plan } = setup()
  delete c.pages
  c.mode = 'garage'
  const old = selected(c, plan)
  assert.ok(old.includes('customers') && !old.includes('projects'))
  configureERP(c, [...old, 'projects'], plan)
  assert.ok(!c.mode && c.pages.includes('customers') && c.pages.includes('projects'))
})
