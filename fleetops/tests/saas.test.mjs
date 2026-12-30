import test from 'node:test'
import assert from 'node:assert/strict'
import { initial, company, makeMember } from '../src/features/saas/model.ts'
import { databaseName } from '../src/services/storage/tenants.ts'
test('P01 isolated keys and independent company data', () => {
  const { companies } = initial()
  assert.equal(new Set(companies.map((c) => databaseName(c.id))).size, 5)
  assert.deepEqual(
    companies.map((c) => c.size),
    [150, 85, 65, 120, 200],
  )
  assert.throws(() => databaseName('../'))
  companies[0].profile.country = 'US'
  assert.equal(companies[1].profile.country, 'Sri Lanka')
})
import { signIn, memberships } from '../src/features/saas/model.ts'
test('P06 resolve username and reject arbitrary company IDs', () => {
  const d = initial()
  assert.equal(signIn(d, ' Owner@ABC ').id, d.companies[0].id)
  assert.throws(() => signIn(d, 'owner@abc', d.companies[1].id))
  assert.throws(() => signIn(d, 'unknown'))
})
test('P07 explicit choice for a director, suspension removes only one membership', () => {
  const d = initial()
  assert.throws(() => signIn(d, 'director'))
  assert.equal(memberships(d, 'director').length, 2)
  d.companies[0].status = 'Suspended'
  assert.equal(signIn(d, 'director').id, d.companies[1].id)
})
import { seed, bind } from '../src/features/saas/tenant.ts'
test('P08 five working registers and active employee references', () => {
  for (const c of initial().companies) {
    const d = seed(c)
    assert.equal(d.vehicles.length, c.size)
    assert.equal(new Set(d.vehicles.map((x) => x.plantNo)).size, c.size)
    assert.ok(c.members.every((m) => !m.employee || d.hr.people.some((e) => e.id === m.employee)))
  }
})
import { role, policy } from '../src/features/saas/policy.ts'
test('P09 company roles cannot grant reserved access or affect other companies', () => {
  const [a, b] = initial().companies
  const r = { name: 'Parts clerk', pages: ['inventory'], actions: ['post'] }
  role(a, r)
  const m = makeMember('one', r.name)
  assert.deepEqual(policy(a, m).pages, ['inventory'])
  assert.deepEqual(policy(b, m).pages, [])
  assert.throws(() => role(a, { ...r, pages: ['settings'] }))
  assert.throws(() => role(a, { ...r, name: 'Administrator' }))
})
import { authorize } from '../src/features/saas/policy.ts'
test('P10 project, action, amount and expiry restrictions', () => {
  const c = initial().companies[0],
    m = { ...c.members[3], project: 'p0', limit: 50 }
  authorize(c, m, 'p0', 50, 'approve')
  assert.throws(() => authorize(c, m, 'p0', 51, 'approve'))
  assert.throws(() => authorize(c, m, 'p1', 5, 'post'))
  assert.throws(() => authorize(c, { ...m, until: '2000-01-01' }, 'p0', 1, 'view'))
})
import { capacity, effective } from '../src/features/saas/model.ts'
test('P11 package limits and dated grace windows', () => {
  const d = initial(),
    c = d.companies[0]
  assert.throws(() => capacity(c, d.plans[0]))
  c.renew = '2026-01-01'
  assert.equal(effective(c, '2026-01-07'), 'Grace')
  assert.equal(effective(c, '2026-01-09'), 'Read only')
})
import { grants } from '../src/features/saas/policy.ts'
test('P12 package intersects role, overrides and subscription state', () => {
  const d = initial(),
    c = d.companies[0]
  c.disabled = ['Fuel']
  assert.ok(!grants(d, c, c.members[0]).pages.includes('fuel'))
  c.status = 'Read only'
  assert.ok(!grants(d, c, c.members[0]).actions.includes('post'))
})
import { payment } from '../src/features/saas/model.ts'
test('P13 invoice payment cannot be posted twice', () => {
  const c = initial().companies[0]
  c.items.push({ kind: 'Invoice', id: '1', status: 'Open' })
  payment(c, '1', 'R1')
  assert.throws(() => payment(c, '1', 'R2'))
})
import { request, decide } from '../src/features/saas/policy.ts'
test('P14 freezes the approval chain and enforces two people', () => {
  const c = initial().companies[0],
    [a, b, m] = c.members
  c.rules.push({ type: 'Repair', limit: '100', first: a.login, second: b.login })
  const v = { amount: '101', type: 'Repair', project: 'p0' }
  assert.throws(() => request(c, a, v))
  request(c, m, v)
  const r = c.items[0]
  assert.throws(() => decide(c, b, r.id, true))
  decide(c, a, r.id, true)
  assert.equal(r.status, 'Pending')
  decide(c, b, r.id, true)
  assert.equal(r.status, 'Approved')
  assert.throws(() => decide(c, b, r.id, true))
})
import { validSession } from '../src/features/saas/model.ts'
test('P17 session revocation, timeout and company binding', () => {
  const d = initial(),
    s = signIn(d, 'owner@abc'),
    [a, b] = d.companies
  assert.ok(validSession(a, s))
  assert.ok(!validSession(b, s))
  assert.ok(!validSession(a, { ...s, started: 0 }))
  a.members[0].epoch++
  assert.ok(!validSession(a, s))
})
test('P21 user is bound to company, assigned role and active employee', () => {
  const d = initial(),
    c = d.companies[0],
    db = seed(c),
    s = signIn(d, 'driver@abc')
  const { actor } = bind(d, s, db)
  assert.equal(actor.role, 'Driver')
  assert(!actor.rights.pages.includes('hr'))
  assert(actor.rights.pages.includes('field'))
  assert.throws(() => bind(d, { ...s, id: d.companies[1].id }, db))
  db.hr.people.find((x) => x.id === c.members.find((m) => m.login === s.login).employee).status =
    'Inactive'
  assert.throws(() => bind(d, s, db))
  c.status = 'Suspended'
  assert.throws(() => bind(d, s, db))
})
import { totals } from '../src/features/saas/metrics.ts'
test('P22 revenue scope excludes other companies and suspended subscriptions', () => {
  const d = initial(),
    a = d.companies[0]
  a.items.push({ kind: 'Invoice', status: 'Open', total: '3400', due: '2000-01-01' })
  assert.equal(totals(d, [a]).late, 3400)
  assert.equal(totals(d, [d.companies[1]]).open, 0)
  a.status = 'Suspended'
  assert.equal(totals(d, [a]).arr, 0)
})
import { alertOwner } from '../src/features/saas/insights.ts'
test('P23 repeated checks send one low fuel finding per owner per day', () => {
  const c = initial().companies[0],
    d = seed(c)
  d.projects[0].cap = 100
  d.projects[0].level = 20
  for (let i = 0; i < 2; i++) alertOwner(c, d, 'owner@abc')
  assert.equal(c.items.filter((x) => x.ref?.includes('/Fuel/')).length, 1)
})
import { validate } from '../src/enterprise/restore.ts'
import { can, canAct } from '../src/enterprise/access.ts'
test('P24 all five snapshots restore with only the selected directory, read-only blocks posting', () => {
  const d = initial()
  for (const c of d.companies) {
    const db = seed(c),
      s = signIn(d, 'owner@' + c.code)
    const { actor } = bind(d, s, db)
    assert.ok(canAct(actor, db, 'post'))
    assert.deepEqual(
      db.office.accounts.map((x) => x.id),
      c.members.map((x) => x.login),
    )
    assert.equal(validate(structuredClone(db)).vehicles.length, c.size)
    c.status = 'Read only'
    const locked = bind(d, s, db).actor
    assert.equal(canAct(locked, db, 'post'), false)
    assert.equal(canAct(locked, db, 'approve'), false)
    c.disabled.push('Fuel')
    assert.equal(can(bind(d, s, db).actor, db, 'fuel'), false)
  }
})
test('P24 new customer has a blank register and no sample users', () => {
  const d = initial(),
    c = company('newco', 'Newco', 'Rental')
  d.companies.push(c)
  const db = seed(c)
  bind(d, signIn(d, 'owner@newco'), db)
  assert.equal(db.vehicles.length, 0)
  assert.equal(db.office.accounts.length, 1)
  assert.equal(validate(structuredClone(db)).vehicles.length, 0)
})
import { companySession, username, updateBusiness } from '../src/features/saas/company.ts'
test('login resolves company without a picker and preserves internal references', () => {
  const d = initial()
  for (const c of d.companies) {
    for (const m of c.members) {
      const account = username(m.login, c)
      const session = companySession(d, account.toLowerCase(), c.code.toUpperCase())
      assert.equal(session.id, c.id)
      assert.equal(session.login, m.login)
    }
  }
  assert.throws(() => companySession(d, 'owner.ABC', 'METRO'))
  assert.throws(() => companySession(d, 'director', 'ABC'))
  assert.throws(() => companySession(d, 'owner@abc', 'ABC'))
  assert.throws(() => companySession(d, 'director.CITY', 'CITY'))
  assert.throws(() => companySession(d, 'platform', 'ABC'))
  d.companies[0].status = 'Suspended'
  assert.throws(() => companySession(d, 'owner.ABC', 'ABC'))
})
test('profile changes preserve settings and reject duplicate registration', () => {
  const d = initial(),
    [a, b] = d.companies
  const values = { name: 'Example Co', sector: 'Mining', country: 'Sri Lanka', registration: 'PV 101' }
  a.profile.brand = 'Unit A'
  updateBusiness(d, a, values)
  assert.equal(a.profile.brand, 'Unit A')
  assert.equal(a.name, values.name)
  assert.throws(() => updateBusiness(d, b, { ...values, registration: 'pv101' }))
  assert.throws(() =>
    updateBusiness(d, b, {
      ...values,
      registration: 'PV 102',
      formed: '2025-02-01',
      expiry: '2024-02-01',
    }),
  )
  assert.equal(b.name, 'Metro Transport')
})
