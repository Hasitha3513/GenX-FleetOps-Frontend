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

import { lotQuantity } from '../src/enterprise/lots.ts'
import { lotReport } from '../src/enterprise/procurement.ts'
test('G09 G25 receiver counts independently and each leg balances by lot and bin', () => {
  const { d, a, b, add, next } = fixture()
  const values = {
    part: 'a0',
    store: 's0',
    ref: 'R',
    bin: 'A',
    serial: '1',
    expiry: shift(day(), 2),
    unit: 'Unit',
    packs: '10',
    packSize: '1',
    price: '15',
  }
  const batch = add('batch', values)
  const opts = { part: 'a0', store: 's0', target: 's1', ref: 'T', qty: '6', lot: batch.id }
  assert.throws(() => add('shipment', { ...opts, received: '5' }), /receiver/)
  assert.throws(() => add('shipment', opts), /Project transfers/)
  d.stores[1].project = 'p0'
  const e = add('shipment', opts)
  assert.equal(e.received, undefined)
  assert.throws(() => next(e, a), /different/)
  assert.throws(() => next(e, b), /actual/)
  next(e, b, 'counted', { received: '5' })
  assert.equal(records(d, 'shortage')[0].quantity, '1')
  assert.equal(lotQuantity(d, 'a0', 's1', batch.id), 5)
  move(d, 'a0', 's1', 'Issue', 2, '', 'v1', day(), batch.id)
  add('return', { issue: d.moves[0].id, qty: '1', condition: 'Unused', reason: 'unused' })
  assert.equal(lotQuantity(d, 'a0', 's1', batch.id), 4)
  const expired = add('batch', { ...values, serial: '2', ref: 'old', expiry: shift(day(), -1) })
  assert.throws(() => move(d, 'a0', 's0', 'Issue', 1, '', 'v0', day(), expired.id), /Expired/)
  for (const s of d.stores)
    assert.equal(
      lotReport(d)
        .filter((r) => r[0] === s.name && r[1] === d.parts[0].name)
        .reduce((n, r) => n + r[4], 0),
      stock(d, 'a0', s.id),
    )
})
test('G26 G27 independent substitution is single-use and damaged return has one disposition', () => {
  const { d, a, b, add, next } = fixture()
  const part = 'a1',
    store = 's0',
    vehicle = d.vehicles.find((v) => v.model !== d.vehicles[0].model).id
  add('fit', { part, vehicle: 'v0', original: 'OEM', alternative: 'other' })
  const issue = () => move(d, part, store, 'Issue', 1, '', vehicle)
  assert.throws(issue, /Incompatible/)
  const sub = add(
    'substitute',
    { part, store, vehicle, qty: '1', substitute: 'other', reason: 'fits' },
    b,
  )
  next(sub)
  issue()
  assert.throws(issue, /Incompatible/)
  const e = add('return', { issue: d.moves[0].id, qty: '1', condition: 'Damaged', reason: 'broken' })
  assert.ok(e.custodian)
  const fix = () => add('disposition', { item: e.id, action: 'Repair', ref: '1', reason: 'fixed' })
  const n = stock(d, part, store)
  fix()
  assert.equal(stock(d, part, store), n + 1)
  assert.throws(fix, /unresolved/)
})
test('G28 G29 multi-line PO, partial receipts, reapproval and immutable supplier history', () => {
  const { d, b, add, next } = fixture()
  const vendor = add('supplier', { ref: 'ABC', name: 'A', address: 'Town' }, b)
  function line(part, group = '') {
    const p = add(
      'pr',
      { project: 'p0', ref: part, part, store: 's0', qty: '10', budget: '5000', reason: 'parts' },
      b,
    )
    next(p)
    const q = add(
      'quote',
      {
        request: p.id,
        vendor: vendor.id,
        ref: part,
        price: '10',
        delivery: '0',
        days: '2',
        warranty: '1',
      },
      b,
    )
    const o = add('order', { quote: q.id, group, ref: part, due: day(), reason: 'ok' }, b)
    next(o)
    return o
  }
  const first = line('a1'),
    second = line('a2', first.id)
  assert.equal(first.po, second.po)
  add('supplier', { ref: 'ABC', name: 'A2', address: 'City', previous: vendor.id }, b)
  assert.equal(first.supplier, 'A')
  const receive = (ref) =>
    add('receiptNote', { order: first.id, ref, accepted: '2', rejected: '0', date: day() }, b)
  receive('1')
  const rev = add(
    'amend',
    { order: first.id, action: 'Revise', qty: '4', price: '20', reason: 'change' },
    b,
  )
  assert.throws(() => receive('2'), /Approve/)
  next(rev)
  receive('2')
  assert.equal(add('match', { order: first.id, ref: 'I', amount: '60', qty: '4' }, b).state, 'Matched')
  const cancel = add('amend', { order: second.id, action: 'Cancel', reason: 'not required' }, b)
  next(cancel)
  assert.equal(second.cancelled, '10')
  assert.equal(first.qty, '4')
})
import { scoped } from '../src/enterprise/access.ts'
test('G25 the receiving site can select transferred lots without disclosing the original store', () => {
  const { d, add, b, next } = fixture()
  const batch = add('batch', {
    part: 'a0',
    store: 's0',
    ref: 'X',
    bin: 'A',
    serial: 'L',
    expiry: shift(day(), 2),
    unit: 'Unit',
    packs: '4',
    packSize: '1',
    price: '15',
  })
  const send = createRequest(d, { part: 'a0', lot: batch.id, qty: 3 })
  processRequest(d, send, 2)
  const view = scoped(d, { ...b, project: 'p2' })
  const received = records(view, 'batch').find((x) => x.id === batch.id)
  assert.ok(received && !received.store)
  assert.equal(lotQuantity(view, 'a0', 's1', received.id), 2)
})

import { createRequest, processRequest } from './transfer-fixture.mjs'
