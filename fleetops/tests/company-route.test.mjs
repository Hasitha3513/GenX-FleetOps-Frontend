import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initial, withDemoTenant, company } from '../src/features/saas/model.ts'
import { companySession } from '../src/features/saas/company.ts'
import { bind, seed } from '../src/features/saas/tenant.ts'
import { databaseName } from '../src/services/storage/tenants.ts'
const login = (d, user = 'Hasitha3513.HMTP', pw = 'HMTP') => companySession(d, user, pw)
test('Directory migration respects existing HMTP and never resets accounts', () => {
  const d = initial(),
    existing = company('hmtp', 'Existing', 'Other')
  d.companies.push(existing)
  const next = withDemoTenant(d)
  assert.equal(next.companies.length, 6)
  assert.equal(next.companies.at(-1), existing)
  assert.throws(() => login(next))
  assert.equal(withDemoTenant(next), next)
})
test('HMTP routes to its own ERP with scoped role checks', () => {
  const d = withDemoTenant(initial()),
    c = d.companies.at(-1)
  const s = login(d, ' hasitha3513.hmtp ')
  assert.equal(s.id, c.id)
  assert.notEqual(databaseName(s.id), databaseName(d.companies[0].id))
  const db = seed(c)
  assert.equal(db.vehicles.length, 48)
  assert.equal(bind(d, s, db).start, 'overview')
  c.members[0].project = 'nonexistent'
  assert.throws(() => bind(d, s, db))
  c.members[0].project = ''
  c.members[0].role = 'No access'
  assert.throws(() => bind(d, s, db))
})
test('No fallback on invalid suffix, password, suspended subscription or expired user', () => {
  const d = withDemoTenant(initial()),
    c = d.companies.at(-1)
  for (const u of ['Hasitha3513', 'Hasitha3513.ABC', 'Hasitha3513.unknown', 'owner.HMTP'])
    assert.throws(() => login(d, u, u.split('.').at(-1)))
  assert.throws(() => login(d, undefined, 'abc'))
  c.status = 'Suspended'
  assert.throws(() => login(d))
  c.status = 'Active'
  c.members[0].until = '2020-01-01'
  assert.throws(() => login(d))
})
test('Expired beyond grace remains read-only and driver opens only assigned role', () => {
  const d = withDemoTenant(initial()),
    c = d.companies.at(-1)
  c.renew = '2020-01-01'
  const { actor } = bind(d, login(d), seed(c))
  assert.ok(!actor.rights.actions.includes('post'))
  const driver = bind(d, login(d, 'driver.ABC', 'ABC'), seed(d.companies[0]))
  assert.equal(driver.start, 'field')
  assert.ok(!driver.actor.rights.pages.includes('overview'))
})

import { loginDestination } from '../src/features/saas/tenant.ts'
test('company suffix routes directly to the matching ERP after all checks', async () => {
  const d = withDemoTenant(initial()),
    selected = []
  const read = async (c) => {
    selected.push(c.code)
    return { db: seed(c), revision: 1 }
  }
  const launch = (name, pass) => loginDestination(d, name, pass, read)
  assert.equal((await launch('platform', 'FLEETOPS')).url, '?saas=1')
  assert.deepEqual(selected, [])
  const c = d.companies.find((t) => t.code === 'hmtp')
  const result = await launch('Hasitha3513.HMTP', 'HMTP')
  assert.equal(result.session.id, c.id)
  assert.equal(result.url, '?saas=erp#overview')
  assert.deepEqual(selected, ['hmtp'])
  for (const [id, pw, page] of [
    ['hr.ABC', 'ABC', 'hr'],
    ['driver.ABC', 'ABC', 'field'],
    ['stores.METRO', 'METRO', 'inventory'],
    ['director.ABC', 'ABC', 'boards'],
  ]) {
    assert.equal((await launch(id, pw)).url, '?saas=erp#' + page)
  }
  await assert.rejects(launch('Hasitha3513.ABC', 'ABC'))
  await assert.rejects(launch('Hasitha3513.HMTP', 'wrong'))
  const user = c.members.find((m) => m.login === 'hasitha3513@hmtp')
  user.project = 'missing'
  await assert.rejects(launch('Hasitha3513.HMTP', 'HMTP'), /project/)
  user.project = ''
  user.active = false
  await assert.rejects(launch('Hasitha3513.HMTP', 'HMTP'))
  user.active = true
  user.role = 'Unknown'
  await assert.rejects(launch('Hasitha3513.HMTP', 'HMTP'), /workspaces/)
  selected.length = 0
  for (const status of ['Draft', 'Suspended', 'Archived']) {
    c.status = status
    await assert.rejects(launch('Hasitha3513.HMTP', 'HMTP'))
  }
  await assert.rejects(launch('x.UNKNOWN', 'UNKNOWN'))
  assert.deepEqual(selected, [])
})
