import test from 'node:test'
import assert from 'node:assert/strict'
import { demo, empty } from '../src/seed.ts'
import { day } from '../src/domain.ts'
import { names, model } from '../src/enterprise/boards.ts'
import { actors, scoped } from '../src/enterprise/access.ts'
import { features } from '../src/enterprise/registry.ts'
import { specs } from '../src/enterprise/workflow.ts'
test('12 board models reconcile series and row shapes across sample, empty and restricted states', () => {
  const d = demo(),
    m = day().slice(0, 7)
  assert.equal(names.length, 12)
  for (const db of [d, empty(), scoped(d, { ...actors(d)[2], project: 'p0' })])
    for (const name of names) {
      const b = model(db, name, '', m, 'v0')
      assert.equal(b.metrics.length, 4)
      assert.ok(
        b.rows.every(
          (row) =>
            row.length === b.columns.length &&
            row.every((x) => typeof x === 'string' || Number.isFinite(x)),
        ),
        name,
      )
    }
})
test('Each desk has unique keys and all its prerequisites exist', () => {
  const keys = features.map((f) => f.key)
  assert.equal(keys.length, new Set(keys).size)
  for (const f of features)
    for (const x of specs(f))
      if (x.kind.startsWith('@')) assert.ok(keys.includes(x.kind.slice(1)), x.kind)
})
import { examples } from '../src/enterprise/samples.ts'
import { validate } from '../src/enterprise/restore.ts'
test('Demo dashboard fixtures survive backup and remain within browser storage limits', () => {
  const d = examples(demo())
  assert.ok(JSON.stringify(d).length < 2000000)
  assert.ok(validate(d))
  for (const name of names) assert.ok(model(d, name, '', day().slice(0, 7), 'v0').rows.length)
})

test('the full workflow and business requirement registers retain unique identifiers', async () => {
  const { readFileSync } = await import('node:fs')
  const register = readFileSync(new URL('../FEATURES.md', import.meta.url), 'utf8')
  const ids = [...register.matchAll(/^\| (A\d{3}) \|/gm)].map((m) => m[1])
  assert.deepEqual(
    ids,
    Array.from({ length: 128 }, (_, i) => 'A' + String(i + 1).padStart(3, '0')),
  )
  assert.equal(features.length, 117)
  assert.equal(new Set(features.map((f) => f.key)).size, 117)
})
