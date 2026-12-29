import test from 'node:test'
import assert from 'node:assert/strict'
import { demo } from '../src/seed.ts'
import { actors } from '../src/enterprise/access.ts'
import { post, advance } from '../src/enterprise/workflow.ts'
import { asset, due } from '../src/enterprise/finance.ts'
import { features } from '../src/enterprise/registry.ts'
const f = (k) => features.find((x) => x.key === k)
test('Asset basis limits depreciation and TCO excludes repaid principal', () => {
  const d = demo(),
    a = actors(d)[0],
    v = d.vehicles[0]
  post(
    d,
    f('asset'),
    {
      vehicle: v.id,
      date: '2015-01-01',
      price: '90000',
      setup: '10000',
      residual: '30000',
      months: '24',
      source: 'Lease',
      installments: '12',
      principal: '2000',
      interest: '10',
    },
    a,
  )
  const x = asset(d, v)
  assert.equal(x.book, 30000)
  assert.equal(x.interest, 120)
  assert.equal(x.capital, 100000)
})
test('Certified job through customer receipt and overpayment denial', () => {
  const d = demo(),
    a = actors(d)[0],
    b = actors(d).find((x) => x.role === 'Accountant'),
    r = d.runs.find((x) => x.state === 'Approved')
  const add = (k, v) => post(d, f(k), v, b)
  const t = add('tariff', {
    project: r.project,
    client: 'AC',
    task: 'Road',
    date: '2020-01-01',
    unit: r.unit,
    rate: '150',
    billing: 'External',
  })
  const c = add('cert', { run: r.id, tariff: t.id, engineer: 'Sam' })
  advance(d, f('cert'), c.id, a, 'signed')
  const inv = add('invoice', { certificate: c.id, ref: 'ABC', date: '2026-01-01', due: '2026-02-01' })
  add('credit', { invoice: inv.id, ref: 'C', amount: '1', reason: 'discount' })
  add('collection', { invoice: inv.id, amount: String(+inv.amount - 1), date: '2026-01-01', ref: 'D' })
  assert.equal(due(d, inv), 0)
  assert.throws(
    () => add('collection', { invoice: inv.id, amount: '1', date: '2026-01-01', ref: 'E' }),
    /exceeds/,
  )
})
