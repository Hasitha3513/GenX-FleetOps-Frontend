import test from 'node:test'
import assert from 'node:assert/strict'
import { demo } from '../src/seed.ts'
import { stock, day } from '../src/domain.ts'
import { scoped, track, record } from '../src/enterprise/access.ts'
import { saveStorage } from '../src/enterprise/projectConfig.ts'
import { validate } from '../src/enterprise/restore.ts'
import { act, setRouting, requestTransfer, directory } from '../src/enterprise/exchange.ts'
import { post } from '../src/enterprise/workflow.ts'
import { features } from '../src/enterprise/registry.ts'
import { who, createRequest, processRequest } from './transfer-fixture.mjs'
test('two approvals, no self approval, in-transit stock, independent partial receipts and restore', () => {
  const d = demo(),
    before = stock(d, 'a2', 's0'),
    after = stock(d, 'a2', 's1'),
    t = createRequest(d)
  assert.throws(() => act(d, who(d, 'Administrator'), t.id, 'Approve', 'x'))
  assert.throws(() => act(d, who(d, 'Dispatcher'), t.id, 'Approve', 'x'))
  assert.throws(() => act(d, who(d, 'Storekeeper'), t.id, 'Dispatch', 'x'))
  assert.equal(stock(d, 'a2', 's0'), before)
  processRequest(d, t, 1)
  assert.equal(stock(d, 'a2', 's0'), before - 4)
  assert.equal(stock(d, 'a2', 's1'), after + 1)
  assert.throws(() => act(d, who(d, 'Technician'), t.id, 'Receive', 'arrived', 1), /unique/)
  assert.throws(() => act(d, who(d, 'Technician'), t.id, 'Receive', 'new', 4))
  act(d, who(d, 'Technician'), t.id, 'Receive', 'new', 3)
  assert.equal(stock(d, 'a2', 's1'), after + 4)
  assert.throws(() => act(d, who(d, 'Technician'), t.id, 'Receive', 'again', 1))
  validate(structuredClone(d))
  t.received = 1
  assert.throws(() => validate(d), /reconcile/)
})
test('rejection, revoked grants and reassignment are enforced without stock loss', () => {
  const d = demo(),
    t = createRequest(d, { mode: 'Offer' }),
    p = d.projects[2],
    n = d.moves.length
  assert.throws(() => setRouting(d, who(d, 'Supervisor'), p.id, p.routing))
  setRouting(d, who(d, 'Administrator'), p.id, { ...p.routing, approve: 'Technician' })
  assert.throws(() => act(d, who(d, 'Accountant'), t.id, 'Approve', 'ok'))
  d.office.actions = { Technician: ['post'] }
  assert.throws(() => act(d, who(d, 'Technician'), t.id, 'Reject', 'x'))
  delete d.office.actions
  act(d, who(d, 'Technician'), t.id, 'Reject', 'not needed')
  assert.equal(d.moves.length, n)
  assert.throws(() => act(d, who(d, 'Technician'), t.id, 'Approve', 'changed'))
})
test('fuel transfers use grade, period and physical limits across main and additional tanks', () => {
  const d = demo(),
    a = who(d, 'Administrator')
  const plan = { name: 'Tank A', low: '20', target: '85', grade: 'Diesel', cap: '20000' }
  saveStorage(d, 'p0', plan)
  const tank = (project, name, grade) =>
    post(
      d,
      features.find((f) => f.key === 'tank'),
      { project, name, grade, capacity: '500', level: '100', price: '200' },
      a,
    )
  const to = tank('p2', 'West', 'Diesel'),
    other = tank('p2', 'East', 'Petrol'),
    src = tank('p0', 'North', 'Diesel')
  assert.throws(
    () =>
      post(
        d,
        features.find((f) => f.key === 'tankMove'),
        { tank: src.id, target: to.id, sent: '5' },
        a,
      ),
    /Project transfers/,
  )
  const req = { kind: 'Fuel', from: 'main', to: to.id, qty: 50 }
  assert.throws(() => createRequest(d, { ...req, to: other.id }), /grade/)
  assert.throws(() => createRequest(d, { ...req, qty: 401 }), /capacity/)
  const t = createRequest(d, req),
    start = d.projects[0].level
  processRequest(d, t, 25)
  assert.equal(d.projects[0].level, start - 50)
  assert.equal(+to.level, 125)
  assert.equal(+to.price, 220)
  record(d, a, 'period', { project: 'p2', month: day().slice(0, 7) }, 'Closed')
  assert.throws(() => act(d, who(d, 'Technician'), t.id, 'Receive', 'last', 25), /closed/)
  assert.equal(+to.level, 125)
})
test('scoped staff see only involved tickets, actual postings and audit respect their sites', () => {
  const d = demo(),
    t = createRequest(d)
  for (const [role, project] of [
    ['Dispatcher', 'p2'],
    ['Accountant', 'p2'],
    ['Supervisor', 'p0'],
    ['Storekeeper', 'p0'],
    ['Technician', 'p2'],
  ])
    who(d, role).project = project
  assert.deepEqual(directory(d, who(d, 'Supervisor')), [])
  assert.equal(scoped(d, { ...who(d, 'Supervisor'), project: 'p3' }).transfers.length, 0)
  assert.throws(() => requestTransfer(d, who(d, 'Dispatcher'), { ...t, mode: 'Offer' }))
  for (const [role, action] of [
    ['Accountant', 'Approve'],
    ['Supervisor', 'Approve'],
    ['Storekeeper', 'Dispatch'],
    ['Technician', 'Receive'],
  ]) {
    const old = structuredClone(d),
      a = who(d, role)
    act(d, a, t.id, action, 'ok', 4)
    track(old, d, a, action, action === 'Approve' ? 'approve' : 'post')
    assert.equal(scoped(d, a).transfers.length, 1)
  }
  assert.equal(t.state, 'Received')
})
