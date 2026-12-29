import test from 'node:test'
import assert from 'node:assert/strict'
import { demo } from '../src/seed.ts'
import { move, stock, day } from '../src/domain.ts'
import { model } from '../src/enterprise/boards.ts'
import { actors, setup, scoped, can, canAct, track, record } from '../src/enterprise/access.ts'
import { post, advance, choices } from '../src/enterprise/workflow.ts'
import { features } from '../src/enterprise/registry.ts'
import { validate } from '../src/enterprise/restore.ts'

const count = features.find((f) => f.key === 'count')
const data = { part: 'a0', store: 's0', counted: '6', reason: 'Physical count' }
function staff(d, role, project = '') {
  return { ...actors(d).find((x) => x.role === role), project }
}
test('G31 store balances, transfer legs, inventory breakdown and CSV source rows agree by project', () => {
  const d = demo()
  move(d, 'a0', 's0', 'Receive', 12)
  // A prior-version transfer remains readable in both scoped views.
  d.moves.unshift({ ...d.moves[0], id: 'historical', action: 'Transfer', qty: 4, target: 's1' })
  move(d, 'a0', 's0', 'Issue', 2, '', d.vehicles.find((v) => v.project === 'p2').id)
  for (const store of d.stores) {
    const db = scoped(d, staff(d, 'Storekeeper', store.project))
    assert.deepEqual(db.stores, [store])
    assert.deepEqual(choices(db, 'store'), [[store.id, store.name]])
    assert.ok(db.stockLedger.every((m) => m.store === store.id && !m.target))
    const board = model(db, 'Inventory', '', day().slice(0, 7), '')
    const filtered = model(d, 'Inventory', store.project, day().slice(0, 7), '')
    assert.deepEqual(board.rows, filtered.rows)
    assert.deepEqual(board.metrics, filtered.metrics)
    assert.equal(board.metrics[0][1], 1)
    for (const [i, p] of db.parts.entries()) {
      const qty = stock(d, p.id, store.id)
      assert.equal(stock(db, p.id, store.id), qty)
      assert.equal(board.rows[i][2] + board.rows[i][3], qty)
      assert.equal(board.rows[i][1], qty * p.price)
    }
  }
})
test('G31 legacy stores require assignment, reject foreign store links, parts edits and transfers', () => {
  const d = demo(),
    actor = staff(d, 'Storekeeper', 'p0')
  delete d.stores[0].project
  assert.deepEqual(scoped(validate(d), actor).stores, [])
  d.stores[0].project = 'p0'
  assert.throws(() => post(d, count, { ...data, store: 's1' }, actor), /Invalid Store/)
  const e = post(d, count, data, actor)
  assert.equal(e.project, 'p0')
  const foreign = post(d, count, { ...data, store: 's1' }, staff(d, 'Administrator'))
  assert.equal(foreign.project, 'p2')
  assert.throws(() => advance(d, count, foreign.id, actor, 'ok'), /your site/)
  assert.ok(!scoped(d, actor).office.entries.some((x) => x.id === foreign.id))
  const draft = structuredClone(d)
  assert.throws(() => move(draft, 'a1', 's0', 'Transfer', 1, 's1'), /Project transfers/)
  draft.moves.unshift({
    ...d.moves[0],
    id: 'crafted',
    store: 's0',
    project: 'p0',
    action: 'Transfer',
    qty: 1,
    target: 's1',
  })
  assert.throws(() => track(d, draft, actor, 'Transfer'), /Store outside/)
  const item = structuredClone(d)
  item.parts[0].price++
  assert.throws(() => track(d, item, actor, 'Edit'), /shared parts/)
  d.stores[0].project = 'invalid'
  assert.throws(() => validate(d), /store project/)
})
test('G32 reporting-only profile reads scoped records without posting, approving, exporting or printing', () => {
  const d = demo(),
    auditor = staff(d, 'Executive', 'p0')
  const o = setup(d)
  o.grants.Executive = ['supply', 'boards', 'inventory']
  const e = post(d, count, data, staff(d, 'Administrator'))
  assert.ok(can(auditor, d, 'supply'))
  assert.ok(scoped(d, auditor).office.entries.find((x) => x.id === e.id))
  assert.equal(canAct(auditor, d, 'export'), false)
  assert.throws(() => post(d, count, data, auditor), /Posting permission/)
  assert.throws(() => advance(d, count, e.id, auditor, 'seen'), /Approval permission/)
  assert.throws(() => track(d, structuredClone(d), auditor, 'Change'), /permission/)
  assert.equal(e.state, 'Counted')
  o.actions = { Executive: ['approve'] }
  assert.throws(() => post(d, count, data, auditor), /Posting permission/)
  advance(d, count, e.id, auditor, 'Count checked')
  assert.equal(stock(d, 'a0', 's0'), 6)
  assert.equal(canAct(auditor, d, 'export'), false)
})
test('G32 export policy, action audit, restoration and Super Admin override', () => {
  const d = demo(),
    admin = staff(d, 'Administrator'),
    a = staff(d, 'Supervisor', 'p0')
  const next = structuredClone(d)
  setup(next).actions = { Supervisor: ['export'], Administrator: [] }
  track(d, next, admin, 'Action permissions updated')
  assert.equal(next.office.log[0].resource, 'Action permissions')
  assert.equal(canAct(a, validate(next), 'export'), true)
  assert.equal(canAct(a, next, 'post'), false)
  record(next, admin, 'privacy', {
    resource: 'Document',
    audience: 'Supervisor',
    retention: '10',
    export: 'Deny',
  })
  assert.equal(canAct(a, scoped(next, a), 'export'), false)
  assert.ok(['post', 'approve', 'export'].every((k) => canAct(admin, next, k)))
  next.office.actions.Supervisor = ['bogus']
  assert.throws(() => validate(next), /Invalid action/)
})
