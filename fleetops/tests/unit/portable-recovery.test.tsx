// @vitest-environment jsdom
import { webcrypto } from 'node:crypto'
import { test, vi, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { initial, company, signIn } from '../../src/features/saas/model'
import { seed } from '../../src/features/saas/tenant'
import { capture, restoreFile, ownerGuard } from '../../src/features/saas/portable'
import Operations from '../../src/features/saas/Operations'
import { saveDirectory, remember, readDirectory } from '../../src/services/storage/tenants'
const records = vi.hoisted(() => new Map())
vi.mock('../../src/services/storage/tenants.ts', async (orig) => ({
  ...(await orig()),
  snapshot: async (id, fn) => {
    if (fn) records.set(id, structuredClone(fn(records.get(id))))
    return records.get(id)
  },
}))
test('owner recovery in fresh browser with stale revision and session checks', async () => {
  vi.stubGlobal('crypto', webcrypto)
  const source = initial(),
    c = company('sce', 'Senura Civil Engineering', 'Civil')
  source.companies.push(c)
  const db = seed(c)
  db.projects.push({ id: 'site', name: 'Roadworks', cap: 500, level: 56 })
  const a = capture(source, c, { db, revision: 42 })
  localStorage.clear()
  sessionStorage.clear()
  const data = initial(),
    local = company('sce', c.name, 'Civil')
  data.companies.push(local)
  records.set(local.id, { revision: 3, db: seed(local) })
  saveDirectory(JSON.stringify(data), null)
  expect(() => ownerGuard(data, local)).toThrow()
  remember(JSON.stringify(signIn(data, 'owner@sce', local.id)))
  const view = render(
    <Operations.view data={data} c={local} platform={false} member={local.members[0]} />,
  )
  expect(screen.getByText('Download encrypted backup')).toBeTruthy()
  view.rerender(<Operations.view data={data} c={local} platform={true} />)
  expect(screen.queryByText('Download encrypted backup')).toBeNull()
  await expect(restoreFile(data, local, a, 2)).rejects.toThrow(/changed/)
  expect(readDirectory()).toBe(JSON.stringify(data))
  await restoreFile(data, local, a, 3)
  const dest = JSON.parse(readDirectory()).companies.at(-1)
  expect(records.get(dest.id).db.projects.at(-1).name).toBe('Roadworks')
  expect(remember()).toBe('')
})
