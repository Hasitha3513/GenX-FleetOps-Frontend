import test from 'node:test'
import assert from 'node:assert/strict'
import { demo } from '../src/seed.ts'
import { actors, mayReview, record, records } from '../src/enterprise/access.ts'
import { post, advance } from '../src/enterprise/workflow.ts'
import { features } from '../src/enterprise/registry.ts'
import { day, first, shift, stock, status, move, startRun, stats, get } from '../src/domain.ts'
const f = (k) => features.find((x) => x.key === k)
function fixture() {
  const d = demo(),
    list = actors(d),
    a = list[0],
    user = (role) => list.find((x) => x.role === role),
    s = user('Supervisor'),
    b = user('Storekeeper'),
    tech = user('Technician')
  const add = (key, values, actor = a) => post(d, f(key), values, actor)
  const next = (e, actor = a, reason = 'checked', values = {}) =>
    advance(d, f(e.kind), e.id, actor, reason, values)
  return { d, a, s, b, tech, user, add, next }
}

import { beginJob, finishJob } from '../src/domain.ts'
test('G19 a completed service renews exactly once', () => {
  const { d, add, next } = fixture()
  const v = d.vehicles.find((x) => status(d, x) === 'Available')
  const plan = add('plan', {
    vehicle: v.id,
    title: 'Filters',
    distance: '1000',
    hours: '100',
    due: day(),
    intervalDays: '60',
  })
  next(plan)
  beginJob(d, plan.job)
  finishJob(d, plan.job, 100)
  assert.throws(() => finishJob(d, plan.job, 100))
  const cycles = records(d, 'plan').filter((x) => x.previous === plan.id)
  assert.equal(cycles.length, 1)
  assert.equal(cycles[0].due, shift(day(), 60))
})
test('G20 G21 technician labour overrides estimates and senior must authorize above tolerance', () => {
  const { d, a, tech, add, next } = fixture()
  const v = d.vehicles.find((x) => status(d, x) === 'Available'),
    project = v.project
  d.jobs.push({ id: 'j', project, vehicle: v.id, status: 'In progress' })
  d.office.accounts.push({ ...tech, id: 'T2' })
  add('workshopPolicy', { project, tolerance: '50', minimum: '2', approver: a.id })
  const t = {
    job: 'j',
    technician: tech.id,
    start: day() + 'T08:00',
    end: day() + 'T10:00',
    rate: '100',
    task: 'A',
  }
  add('labour', t)
  assert.throws(() => add('labour', t), /overlapping/)
  add('labour', { ...t, technician: 'T2' })
  const card = add(
    'card',
    {
      job: 'j',
      fault: '1',
      cause: 'A',
      repair: 'B',
      estimate: '300',
      labourHours: '1',
      hourlyRate: '5',
      other: '0',
    },
    tech,
  )
  assert.equal(card.cost, '400')
  assert.throws(() => next(card, { ...tech, id: 'T2' }), /senior/)
  next(card)
  next(card, tech)
  assert.equal(get(d.jobs, 'j').cost, 400)
})
test('G22 one tyre per wheel and one replacement per worn serial', () => {
  const { d, a, add } = fixture(),
    v = d.vehicles[0]
  add('workshopPolicy', { project: v.project, tolerance: '0', minimum: '3', approver: a.id })
  const tyre = {
    vehicle: v.id,
    serial: 'S',
    operation: 'Fit',
    axle: '1',
    position: 'left',
    meter: '20',
    tread: '2',
    cost: '1000',
    reason: 'fit',
  }
  add('tyre', tyre)
  assert.throws(() => add('tyre', { ...tyre, serial: 'B' }), /occupied/)
  add('tyre', { ...tyre, operation: 'Rotate', position: 'Right' })
  assert.equal(d.jobs.filter((j) => j.title.includes('Replace tyre')).length, 1)
})
test('G23 trace serial, original accepted quantity and later warranty credit', () => {
  const { d, a, add } = fixture()
  const grn = record(d, a, 'receiptNote', { accepted: '1', ref: 'GR1', date: day() })
  const values = {
    vehicle: 'v0',
    serial: 'S1',
    type: 'Battery',
    operation: 'Install',
    date: day(),
    warranty: shift(day(), 365),
    result: 'ok',
    grn: grn.id,
  }
  const c = add('component', values)
  assert.throws(() => add('component', { ...values, serial: 'S2' }), /receipt quantity/)
  const w = add('warranty', { component: c.id, ref: 'W', claim: '100', recovered: '10', date: day() })
  add('warrantyCredit', { claim: w.id, ref: 'C', amount: '40' })
  assert.equal(w.balance, '50')
  assert.equal(f('serialTrace').analysis(d)[0].rows[0].at(-1), 50)
})
