import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initial, company } from '../src/features/saas/model.ts'
import { seed } from '../src/features/saas/tenant.ts'
import { capture, seal, unseal, restoreDirectory, fingerprint } from '../src/features/saas/portable.ts'
test('encrypted Senura backup survives independent directory and rejects bad files', async () => {
  const d = initial(),
    c = company('sce', 'Senura Civil Engineering', 'Civil')
  d.companies.push(c)
  const db = seed(c)
  db.projects.push({ id: 'yard', name: 'Yard', site: 'Site', cap: 1200, level: 232 })
  const a = capture(d, c, { db, revision: 7 }),
    pass = 'sample-file-password'
  const file = await seal(a, pass)
  assert(!new TextDecoder().decode(file).includes(c.name))
  const b = await unseal(file, pass, 'sce')
  assert.equal(await fingerprint(b), await fingerprint(a))
  const dest = initial(),
    other = structuredClone(dest.companies),
    local = company('sce', c.name, 'Civil')
  dest.companies.push(local)
  const restored = restoreDirectory(dest, local, b, 'replacement')
  assert.deepEqual(restored.companies.slice(0, -1), other)
  assert.equal(restored.companies.at(-1).id, 'replacement')
  assert.equal(b.live.db.projects.at(-1).level, 232)
  await assert.rejects(unseal(file, pass, 'wrong'), /another company/)
  await assert.rejects(unseal(file, pass + 'x', 'sce'), /Incorrect/)
  file[file.length - 1] ^= 1
  await assert.rejects(unseal(file, pass, 'sce'), /damaged/)
  await assert.rejects(unseal(file.slice(0, 9), pass, 'sce'), /valid/)
  a.live.db.projects.at(-1).level = 9999
  await assert.rejects(seal(a, pass), /tank/)
})
