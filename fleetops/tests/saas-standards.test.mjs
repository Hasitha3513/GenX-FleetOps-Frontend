import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  initial,
  today,
  future,
  seats,
  makeMember,
  signIn,
  validSession,
} from '../src/features/saas/model.ts'
import {
  prepareAdmin,
  replaceTemporary,
  authenticate,
  FirstLogin,
} from '../src/features/saas/adminLogin.ts'
import { reserve, activate } from '../src/features/saas/enrollment.ts'
import { balance, issue, minor, record, resolveAttempt } from '../src/features/saas/settlement.ts'
import { totals } from '../src/features/saas/metrics.ts'

function fixture() {
  const d = initial(),
    [a, b] = d.companies
  for (const c of [a, b]) issue(c, 10000, { cycle: 'Monthly', discount: '0', due: today() })
  const invoice = a.items[0]
  function add(ref, amount, status = 'Bank') {
    record(d, a, invoice.id, { account: 'DEMO', ref, amount: String(amount), status })
    return a.items[0].id
  }
  return { d, a, b, invoice, add }
}

test('R903 · isolate the unknown amount and support partial receipts without renewing access', () => {
  const { d, a, b, invoice, add } = fixture(),
    renew = a.renew
  const key = add('p', 3000, 'Unknown')
  assert.equal(balance(a, invoice).available, 0)
  assert.equal(balance(b, b.items[0]).available, 1000000)
  assert.throws(() => resolveAttempt(b, key, true))
  resolveAttempt(a, key, true)
  assert.equal(balance(a, invoice).available, 700000)
  assert.throws(() => resolveAttempt(a, key, true))
  add('b', 4000)
  assert.equal(totals(d, [a]).open, 3000)
  assert.equal(totals(d, [a]).paid, 7000)
  assert.equal(a.renew, renew)
  assert.throws(() =>
    record(d, b, b.items[0].id, { ref: ' B ', account: 'demo', status: 'Bank', amount: '1' }),
  )
})
test('FX21 · duplicate bank evidence, two provider outcomes and late confirmation', () => {
  for (const early of [true, false])
    for (const success of [true, false]) {
      const { a, invoice, add } = fixture()
      const one = add('one', 2000, 'Unknown'),
        two = add('two', 1000, 'Unknown')
      if (early) add('deposit', 10000)
      resolveAttempt(a, one, success)
      assert.equal(balance(a, invoice).available, 0)
      if (early) assert.equal(balance(a, invoice).held, 1000000)
      resolveAttempt(a, two, false)
      if (!early) add('deposit', 10000)
      assert.throws(() => add('deposit', 10000))
      assert.equal(balance(a, invoice).held, success ? 200000 : 0)
      assert.equal(balance(a, invoice).outstanding, 0)
      assert.equal(invoice.status, 'Paid')
    }
})
test('Minor units, zero statements and invalid invoice inputs', () => {
  const { a, add } = fixture()
  for (const v of ['0', '-1', '1.009', 'NaN', 'Infinity']) assert.throws(() => add('bad', v))
  assert.equal(minor('0.29'), 29)
  const input = { due: future(5), cycle: 'Annual', discount: '100' }
  assert.throws(() => issue(a, 100, { ...input, discount: '100.01' }))
  issue(a, 100, input)
  assert.equal(a.items[0].status, 'Zero statement')
  assert.throws(() => issue(a, 100, input))
})
test('R901 · accepting a temporary invitation is separate from acquiring a seat', async () => {
  const d = initial(),
    c = d.companies[0],
    p = d.plans.find((row) => row.name === c.plan)
  p.users = c.members.length + 1
  const m = makeMember('newuser@abc', 'Analyst', 'demo-employee')
  const temporary = crypto.randomUUID(),
    next = crypto.randomUUID()
  m.adminLogin = await prepareAdmin(
    { adminUsername: 'newuser', temporaryPassword: temporary, confirmPassword: temporary },
    'abc',
  )
  reserve(d, c, m)
  assert.equal(seats(c), p.users)
  await assert.rejects(authenticate(d, 'newuser.ABC', temporary), FirstLogin)
  const copy = await replaceTemporary(d, 'newuser.ABC', temporary, next, next)
  const tenant = copy.companies[0],
    member = tenant.members.at(-1)
  assert.equal(member.invitation.stage, 'Accepted')
  assert(!validSession(tenant, signIn(copy, member.login, tenant.id)))
  await assert.rejects(authenticate(copy, 'newuser.ABC', next), /activate/)
  member.invitation.holdUntil = '2000-01-01'
  tenant.members.push(makeMember('other@abc', 'Analyst', 'other'))
  assert.throws(() => activate(copy, tenant, member.login), /Plan below/)
  assert.equal(member.invitation.stage, 'Accepted')
  tenant.members.pop()
  activate(copy, tenant, member.login)
  assert.equal(member.invitation.activated, today())
  assert.throws(() => activate(copy, tenant, member.login))
  assert(validSession(tenant, await authenticate(copy, 'newuser.ABC', next)))
})
