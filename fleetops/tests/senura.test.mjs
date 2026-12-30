import { test } from 'node:test'
import assert from 'node:assert/strict'
import { company, initial, withDemoTenant } from '../src/features/saas/model.ts'
import { withSenura, senuraLogin, senuraName, samplePassword } from '../src/features/saas/senura.ts'
import { FirstLogin, replaceTemporary } from '../src/features/saas/adminLogin.ts'
import { seed, loginDestination } from '../src/features/saas/tenant.ts'
const read = async (c) => ({ db: seed(c), revision: 1 })
test('Senura is persistent across refreshes and temporary demo access ends after rotation', async () => {
  const d = await withSenura(withDemoTenant(initial()))
  const c = d.companies.at(-1)
  assert.equal(d.companies.length, 7)
  assert.equal(c.name, 'Senura Civil Engineering')
  assert.equal(c.code, 'sce')
  assert.equal(c.owners[0].name, 'Senura')
  assert.equal(c.owners[0].email, 'admin@senura.example')
  assert.equal(seed(c).vehicles.length, 0)
  assert.deepEqual(senuraLogin(d), { name: 'SenuraAdmin.SCE', temporary: true })
  assert.ok(!JSON.stringify(d).includes(samplePassword))
  const user = senuraLogin(d).name
  await assert.rejects(loginDestination(d, user, samplePassword, read), FirstLogin)
  const updated = await replaceTemporary(d, user, samplePassword, 'Next-demo-pass', 'Next-demo-pass')
  const saved = JSON.parse(JSON.stringify(updated))
  assert.equal(await withSenura(saved), saved)
  assert.equal(senuraLogin(saved).temporary, false)
  await assert.rejects(loginDestination(saved, user, samplePassword, read))
  assert.equal((await loginDestination(saved, user, 'Next-demo-pass', read)).url, '?saas=erp#overview')
})
test('Same name or same code alone, a custom account, or suspended access cannot be overwritten', async () => {
  for (const c of [
    company('sce', 'Different', 'Civil'),
    company('sc', 'Senura Civil Enginnering', 'Civil'),
    { ...company('sce', senuraName, 'Civil'), status: 'Suspended' },
  ]) {
    const d = initial()
    d.companies.push(c)
    assert.equal(await withSenura(d), d)
  }
  const d = await withSenura(initial())
  delete d.senuraRevision
  assert.equal(await withSenura(d), d)
})
test('Existing Senura draft retains its ID, status, profile and feature selection', async () => {
  const d = initial(),
    c = company('sce', 'Senura Civil Enginnering', 'Construction')
  c.status = 'Draft'
  c.profile.registration = 'DEMO'
  c.disabled = ['Fuel']
  c.members = []
  c.owners = []
  d.companies.push(c)
  const next = await withSenura(d)
  const t = next.companies.at(-1)
  assert.equal(t.id, c.id)
  assert.equal(t.status, 'Draft')
  assert.equal(t.profile.registration, 'DEMO')
  assert.deepEqual(t.disabled, ['Fuel'])
  assert.equal(t.members[0].adminLogin.prefix, 'SenuraAdmin')
  assert.equal(next.companies.length, d.companies.length)
  assert.equal(senuraLogin(next), null)
})
test('Senura transfer preserves the owner login and site fuel in a new browser directory', async () => {
  const { capture, seal, unseal, restoreDirectory } = await import('../src/features/saas/portable.ts')
  const fresh = async (pass) =>
    replaceTemporary(
      await withSenura(withDemoTenant(initial())),
      'SenuraAdmin.SCE',
      samplePassword,
      pass,
      pass,
    )
  const source = await fresh('Original-12345'),
    dest = await fresh('Another-12345')
  const c = source.companies.at(-1),
    db = seed(c)
  db.projects.push({ id: 'p-01', name: 'North', cap: 800, level: 248 })
  const file = await seal(capture(source, c, { db, revision: 6 }), 'backup-1234567')
  const a = await unseal(file, 'backup-1234567', 'sce')
  const next = restoreDirectory(dest, dest.companies.at(-1), a, 'new-sce')
  const readRestored = async () => structuredClone(a.live)
  assert.equal(a.live.db.projects.at(-1).level, 248)
  assert.equal(
    (await loginDestination(next, 'SenuraAdmin.SCE', 'Original-12345', readRestored)).url,
    '?saas=erp#overview',
  )
  await assert.rejects(loginDestination(next, 'SenuraAdmin.SCE', 'Another-12345', readRestored))
})
