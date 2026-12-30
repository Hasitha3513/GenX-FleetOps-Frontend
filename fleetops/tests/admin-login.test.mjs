import { test } from 'node:test'
import assert from 'node:assert/strict'
import { company, initial, validSession, signIn } from '../src/features/saas/model.ts'
import { principal, companySession } from '../src/features/saas/company.ts'
import {
  FirstLogin,
  prepareAdmin,
  installAdmin,
  replaceTemporary,
} from '../src/features/saas/adminLogin.ts'
import { loginDestination, seed } from '../src/features/saas/tenant.ts'
const temp = 'temporary-demo-123',
  next = 'replacement-demo-456'
const fields = {
  adminUsername: 'Site.Admin',
  adminName: 'Sample Owner',
  adminEmail: 'owner@example.test',
  temporaryPassword: temp,
  confirmPassword: temp,
}
const read = async (c) => ({ db: seed(c), revision: 1 })
test('A new admin must rotate a matched temporary password before any ERP session', async () => {
  const d = initial(),
    c = company('sample', 'Sample', 'Construction')
  c.owners = []
  c.members = []
  c.status = 'Draft'
  d.companies.push(c)
  installAdmin(c, fields, await prepareAdmin(fields, c.code))
  const user = 'Site.Admin.SAMPLE'
  assert.equal(principal(c), user)
  assert.equal(c.owners[0].verified, 'Pending')
  assert.ok(!JSON.stringify(d).includes(temp))
  await assert.rejects(loginDestination(d, user, temp, read), /unavailable/)
  c.status = 'Trial'
  assert.throws(() => companySession(d, user, 'SAMPLE'))
  for (const [u, p] of [
    [user, 'SAMPLE'],
    ['owner.SAMPLE', 'SAMPLE'],
    [user, 'bad'],
    ['Site.Admin.ABC', temp],
  ])
    await assert.rejects(loginDestination(d, u, p, read))
  await assert.rejects(loginDestination(d, user, temp, read), FirstLogin)
  assert.equal(validSession(c, signIn(d, 'owner@sample')), false)
  for (const [a, b] of [
    [next, 'bad'],
    [temp, temp],
    ['short', 'short'],
  ])
    await assert.rejects(replaceTemporary(d, user, temp, a, b))
  const copy = await replaceTemporary(d, user, temp, next, next)
  assert.ok(!JSON.stringify(copy).includes(next))
  assert.equal((await loginDestination(copy, user.toLowerCase(), next, read)).url, '?saas=erp#overview')
  await assert.rejects(loginDestination(copy, user, temp, read))
  await assert.rejects(replaceTemporary(copy, user, next, temp, temp))
})
test('Legacy admin upgrade preserves owner, company ID and history and revokes sessions', async () => {
  const d = initial(),
    c = d.companies[0],
    before = structuredClone(c)
  const old = companySession(d, 'owner.ABC', 'ABC')
  const login = await prepareAdmin(fields, c.code)
  installAdmin(c, fields, login)
  assert.equal(validSession(c, old), false)
  assert.deepEqual(c.owners, before.owners)
  assert.equal(c.id, before.id)
  assert.equal(c.members[0].login, before.members[0].login)
  assert.equal(c.members.length, before.members.length)
  assert.throws(() => installAdmin(c, fields, { ...login, prefix: 'HR' }))
  await assert.rejects(loginDestination(d, 'owner.ABC', 'ABC', read))
  await assert.rejects(loginDestination(d, principal(c), temp, read), FirstLogin)
  c.status = 'Suspended'
  await assert.rejects(replaceTemporary(d, principal(c), temp, next, next))
  c.status = 'Active'
  c.members[0].active = false
  await assert.rejects(loginDestination(d, principal(c), temp, read), /account status/)
})
test('Reject invalid usernames and mismatched temporary passwords', async () => {
  for (const change of [
    { adminUsername: 'platform' },
    { adminUsername: 'bad name' },
    { confirmPassword: 'no' },
  ])
    await assert.rejects(prepareAdmin({ ...fields, ...change }, 'abc'))
})
