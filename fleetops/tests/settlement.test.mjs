import { test } from 'node:test'
import assert from 'node:assert/strict'
import { demo } from '../src/seed.ts'
import { day, first, at } from '../src/domain.ts'
import { post, advance } from '../src/enterprise/workflow.ts'
import { actors, record, records } from '../src/enterprise/access.ts'
import { control } from '../src/enterprise/running.ts'
import { setAdvanceLimit, availableAdvance, availableSettlement } from '../src/enterprise/payments.ts'
import { features } from '../src/enterprise/registry.ts'

function scenario() {
  const d = demo(),
    a = actors(d)[0],
    b = actors(d).find((x) => x.role === 'Accountant')
  const v = d.vehicles.find((x) => x.owner)
  const owner = v.owner,
    project = v.project,
    date = first(day(), -1),
    month = date.slice(0, 7)
  const time = at(date).toISOString()
  d.runs = [
    {
      id: 'r',
      vehicle: v.id,
      project,
      driver: 'd0',
      start: time,
      end: time,
      state: 'Approved',
      owner,
      from: 0,
      to: 10,
      unit: v.unit,
      hire: 100,
      charge: 250,
    },
  ]
  d.fuel = []
  d.moves = []
  d.jobs = []
  const f = (key) => features.find((x) => x.key === key)
  const add = (k, data, actor = b) => post(d, f(k), data, actor)
  const review = (e, who = a) => advance(d, f(e.kind), e.id, who, 'verified')
  const statement = () => add('statement', { owner, ref: 'S', month, billed: '1000' })
  const pay = (ref, type, amount, statement = '', when = date) =>
    add('payment', { ref, owner, type, amount, statement, date: when })
  return { d, a, b, v, owner, project, month, date, statement, pay, add, review }
}
test('G13 revised owner statement remains submitted until a fresh independent approval', () => {
  const { d, a, owner, statement, pay, review } = scenario()
  const s = statement()
  setAdvanceLimit(d, a, owner, '500')
  pay('A', 'Advance', '500')
  review(s)
  assert.equal(s.priorBalance, '1000')
  assert.equal(s.balance, '500')
  assert.equal(s.paid, '500')
  assert.equal(s.state, 'Submitted')
  review(s)
  assert.equal(s.state, 'Approved')
  assert.equal(availableSettlement(d, s), 500)
})
test('G14 separate advance ceiling and no unlinked final or partial payment', () => {
  const { d, a, b, owner, month, pay } = scenario()
  assert.throws(() => pay('A', 'Advance', '1'), /limit/)
  assert.throws(() => setAdvanceLimit(d, b, owner, '500'), /Admin/)
  setAdvanceLimit(d, a, owner, '500')
  pay('B', 'Advance', '400')
  assert.equal(availableAdvance(d, owner, month), 100)
  assert.throws(() => pay('C', 'Advance', '101'), /limit/)
  assert.throws(() => pay('D', 'Settlement', '600'), /approved statement/)
  assert.throws(() => pay('E', 'Partial', '100'), /approved statement/)
  assert.equal(records(d, 'payment').length, 1)
})
test('G14 disputed amounts remain held, partial payments and final settlement cannot be reused', () => {
  const { d, owner, statement, review, pay, add } = scenario()
  const s = statement()
  assert.throws(() => pay('P', 'Partial', '2', s.id), /approved statement/)
  review(s)
  const actor = actors(d).find((x) => x.role === 'Owner' && x.person === owner)
  const dispute = add('dispute', { statement: s.id, contested: '300', reason: 'Check' }, actor)
  assert.equal(availableSettlement(d, s), 700)
  assert.throws(() => pay('P', 'Partial', '701', s.id), /exceeds/)
  pay('P', 'Partial', '200', s.id)
  pay('F', 'Settlement', '500', s.id, day())
  assert.equal(availableSettlement(d, s), 0)
  review(dispute)
  assert.equal(availableSettlement(d, s), 300)
  const remitted = pay('R', 'Settlement', '300', s.id)
  const advice = JSON.parse(remitted.advice)
  assert.equal(advice.balance, 0)
  assert.equal(advice.statement, s.ref)
  assert.equal(advice.rows[0][2], 1000)
  assert.throws(() => pay('X', 'Partial', '1', s.id), /exceeds/)
})
test('G15 close guards site, stock, service, payment and adjustment ledgers until independent reopening', () => {
  const { d, a, v, owner, month, project, date, pay, add, review } = scenario()
  setAdvanceLimit(d, a, owner, '500')
  const adjustment = record(d, a, 'special', { month, project, owner, amount: '150' }, 'Pending')
  const close = () => add('period', { month, project, signature: 'signed' }, a)
  add(
    'dailySheet',
    {
      project,
      date,
      count: '1',
      km: v.unit === 'KM' ? '10' : '0',
      hr: v.unit === 'HR' ? '10' : '0',
      note: 'Reviewed',
    },
    a,
  )
  const period = close()
  assert.throws(
    () =>
      review(
        adjustment,
        actors(d).find((x) => x.role === 'Accountant'),
      ),
    /closed/,
  )
  assert.throws(() => pay('A', 'Advance', '500'), /closed/)
  const expense = { project, date, ref: 'EXP', driver: 'd0', advance: '0', expenses: '80', type: 'Toll' }
  assert.throws(() => add('siteSpend', expense), /closed/)
  const draft = structuredClone(d)
  draft.moves.push({ id: 'm', project, day: date, vehicle: v.id, action: 'Issue' })
  assert.throws(() => control(d, draft, a, false), /closed/)
  draft.moves = []
  draft.jobs.push({ id: 'j', project, vehicle: v.id, done: date })
  assert.throws(() => control(d, draft, a, false), /closed/)
  assert.throws(() => review(period), /different/)
  review(
    period,
    actors(d).find((x) => x.role === 'Supervisor'),
  )
  add('siteSpend', expense)
  pay('A', 'Advance', '500')
  const second = close()
  assert.equal(JSON.parse(second.previousClose).siteExpenses, 0)
  assert.equal(JSON.parse(second.reconciliation).siteExpenses, 80)
  assert.equal(second.reopenedBy, 'Supervisor')
})
