import test from 'node:test'
import assert from 'node:assert/strict'
import { initial, makeMember, today, future } from '../src/features/saas/model.ts'
import { catalog } from '../src/features/saas/controls/catalog.ts'
import { state, fields, submit, review, evaluate, canUse } from '../src/features/saas/controls/core.ts'
const def = (id) => catalog.find((x) => x.id === 'M' + id)
function sample(role = 'Supervisor') {
  const d = initial(),
    c = d.companies[0]
  c.members.push(makeMember('checker', role))
  const s = state(c, d, c.members[0].login),
    r = state(c, d, 'checker')
  return {
    s,
    r,
    c,
    d,
    run: (id, v) => evaluate(def(id), v, s).result,
    post: (id, v) => {
      submit(def(id), v, s)
      review(def(id), c.items[0].id, true, 'Verified', r)
    },
  }
}
test('all registered P0 forms have unique ids, fields and resolvable dependencies', () => {
  assert.equal(new Set(catalog.map((x) => x.id)).size, catalog.length)
  for (const x of catalog) {
    assert.equal(typeof x.run, 'function', x.id)
    const input = fields(x.schema)
    assert.equal(new Set(input.map((x) => x.key)).size, input.length, x.id)
    for (const f of input)
      if (f.type.startsWith('M') && /^M\d/.test(f.type))
        assert.ok(
          catalog.some((x) => x.id === f.type),
          x.id,
        )
  }
})
test('P0 independent approval, revisions and tenant isolation', () => {
  const { c, s, r, d } = sample()
  const v = { ref: 'policy', process: 'Fuel', lower: '0', upper: '500', reviewer: 'checker' }
  const w = def('04.01')
  submit(w, v, s)
  const id = c.items[0].id
  assert.throws(() => review(w, id, true, 'Self', s))
  review(w, id, false, 'Amend', r)
  submit(w, v, s)
  assert.throws(() => review(w, id, true, 'Stale', r))
  review(w, c.items[0].id, true, 'Reviewed', r)
  assert.equal(c.items[0].rev, '2')
  assert.equal(state(d.companies[1], d, 'checker').rows(w.id).length, 0)
  assert.throws(() => submit(w, { ...v, ref: 'other' }, s))
  assert.throws(() =>
    submit(def('04.02'), { ref: 'A', process: 'Fuel', amount: '500', evidence: 'receipt' }, s),
  )
  assert.equal(canUse(d, c, 'driver@abc', w.id, 'approve'), false)
})
test('P0 identity and delegation check conflicting duties, cycles and issuer', () => {
  const { post, s, run } = sample()
  post('02.04', { ref: 'maker', member: 'checker', account: 'A', duty: 'Maker' })
  assert.throws(() => run('02.04', { member: 'checker', account: 'A', duty: 'Releaser' }))
  const v = { principal: s.login, deputy: 'checker', ceiling: '10', start: today(), end: future(1) }
  post('04.03', { ...v, ref: 'cover' })
  assert.throws(() => run('04.03', { ...v, principal: v.deputy, deputy: v.principal }))
  assert.throws(() => run('02.01', { member: 'checker', issuer: 'a', trustedIssuer: 'b' }))
})
