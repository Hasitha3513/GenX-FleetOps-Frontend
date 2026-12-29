import test from 'node:test'
import assert from 'node:assert/strict'
import { demo } from '../src/seed.ts'
import { day, stock } from '../src/domain.ts'
import { actors } from '../src/enterprise/access.ts'
import { post, advance } from '../src/enterprise/workflow.ts'
import { features } from '../src/enterprise/registry.ts'
const f = (k) => features.find((x) => x.key === k)
test('PR through partial GRN, match and credit', () => {
  const d = demo(),
    a = actors(d)[0],
    b = actors(d).find((a) => a.role === 'Storekeeper'),
    save = (k, v) => post(d, f(k), v, b)
  const before = stock(d, 'a0', 's0'),
    r = save('pr', {
      project: 'p0',
      ref: 'Pr',
      part: 'a0',
      store: 's0',
      qty: '10',
      budget: '10000',
      reason: 'Service',
    })
  advance(d, f('pr'), r.id, a, 'ok')
  const q = save('quote', {
    request: r.id,
    vendor: save('supplier', { ref: 'S', name: 'ABC', address: 'Town' }).id,
    ref: 'Q',
    price: '100',
    delivery: '10',
    days: '1',
    warranty: '6',
  })
  assert.equal(q.cost, '1010')
  const o = save('order', { quote: q.id, ref: 'O', due: day(), reason: 'lowest' })
  advance(d, f('order'), o.id, a, 'ok')
  const g = save('receiptNote', { order: o.id, ref: 'G', date: day(), accepted: '5', rejected: '1' })
  assert.equal(stock(d, 'a0', 's0'), before + 5)
  assert.equal(save('match', { order: o.id, ref: 'M', amount: '510', qty: '5' }).state, 'Matched')
  const ret = save('vendorReturn', { grn: g.id, qty: '1', reason: 'defect' })
  assert.equal(+ret.credit, 100)
  assert.equal(stock(d, 'a0', 's0'), before + 4)
})
test('Two-person stock adjustment', () => {
  const d = demo(),
    a = actors(d)[0],
    b = actors(d).find((a) => a.role === 'Storekeeper')
  const e = post(d, f('count'), { part: 'a0', store: 's0', counted: '1.5', reason: 'check' }, b)
  advance(d, f('count'), e.id, a, 'verified')
  assert.equal(stock(d, 'a0', 's0'), 1.5)
})
