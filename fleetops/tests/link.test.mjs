import test from 'node:test'
import assert from 'node:assert/strict'
import { initial, signIn, validOperator, future } from '../src/features/saas/model.ts'
import { monthly, issueSeats, issue, record, resolveAttempt } from '../src/features/saas/settlement.ts'
import { directory, period, coverage } from '../src/features/saas/coverage.ts'
const terms = {
  month: '2028-02',
  full: '10',
  extra: '2',
  active: '15',
  rate: '1000',
  addon: '1500',
  due: future(4),
}
test('Link leap-year example, fractional line rounding and capacity limits', () => {
  const { gross, terms: t } = monthly(terms, 12)
  assert.equal(gross, 1253448)
  assert.equal(t.forecast, '1350000')
  assert.equal(t.end, '2028-02-29')
  assert.equal(
    monthly({ ...terms, month: '2027-02', extra: '1', rate: '0.01', active: '14' }, 12).terms.partial,
    '1',
  )
  for (const patch of [
    { full: '11' },
    { month: '2027-13' },
    { active: '30' },
    { active: '0' },
    { addon: '-1' },
    { rate: '1.111' },
    { extra: '0.1' },
  ])
    assert.throws(() => monthly({ ...terms, ...patch }, 12))
  assert.equal(period('2028-01-31', 1).end, '2028-02-29')
  assert.equal(period('2028-02-29', 12).end, '2029-02-28')
})
test('Shared due dates, frozen terms, inclusive overlap and separate company ledgers', () => {
  const d = initial(),
    [a, b] = d.companies
  issueSeats(d, a, terms)
  const first = a.items[0]
  issueSeats(d, b, terms)
  issueSeats(d, a, { ...terms, month: '2028-03' })
  assert.throws(
    () => issue(a, 20, { cycle: 'Monthly', discount: '0', start: '2028-02-29', due: future(8) }),
    /overlaps/,
  )
  a.name = 'Updated'
  assert.notEqual(first.companyName, a.name)
  assert.equal(first.total, '12534.48')
  assert.equal(first.rate, '1000')
})
test('Paid months bridge only settled gaps and preserve suspension and individual expiry', () => {
  const d = initial(),
    c = d.companies[0]
  c.renew = '2091-01-31'
  c.status = 'Suspended'
  c.members[0].until = c.renew
  const post = (month) => {
    issueSeats(d, c, { ...terms, month })
    return c.items[0]
  }
  const mar = post('2091-03'),
    feb = post('2091-02')
  const pay = (b, status, ref, amount) => record(d, c, b.id, { account: 'sample', status, ref, amount })
  pay(mar, 'Bank', 'later', mar.total)
  assert.equal(c.renew, '2091-01-31')
  assert.equal(coverage(c, '2091-03-01'), '2091-03-31')
  pay(feb, 'Unknown', 'pending', '10')
  const key = c.items[0].id
  pay(feb, 'Bank', 'deposit', feb.total)
  assert.equal(c.renew, '2091-01-31')
  resolveAttempt(c, key, false)
  assert.equal(c.renew, '2091-03-31')
  assert.equal(c.status, 'Suspended')
  assert.equal(c.members[0].until, '2091-01-31')
  assert.throws(() => resolveAttempt(c, key, false))
  issueSeats(d, c, { ...terms, month: '2091-04', rate: '0', addon: '0' })
  assert.equal(c.items[0].status, 'Zero statement')
  assert.equal(coverage(c), '2091-03-31')
})
test('Industry totals precede lifecycle filter, renewal includes suspended on day 30', () => {
  const [a, b, c] = initial().companies
  a.sector = b.sector = 'Shared'
  a.renew = future(30)
  a.status = 'Suspended'
  b.renew = future(31)
  const x = directory([a, b, c], '', 'Shared', 'Due soon')
  assert.deepEqual(x.rows, [a])
  assert.equal(x.total, 2)
  assert.equal(x.count('Active'), 1)
  assert.equal(directory([a, b], a.code, '', 'Suspended').rows[0], a)
})
test('Operator sessions expire and reject malformed or tenant sessions', () => {
  const s = signIn(initial(), 'platform')
  assert.equal(validOperator(s), true)
  for (const other of [
    null,
    { ...s, epoch: 4 },
    { ...s, id: 'tenant' },
    { ...s, started: s.started + 1 },
  ])
    assert.equal(validOperator(other, s.started), false)
  assert.equal(validOperator(s, s.started + 7200000), false)
})
