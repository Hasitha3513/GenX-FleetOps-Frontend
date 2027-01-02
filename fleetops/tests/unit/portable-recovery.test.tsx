// @vitest-environment jsdom
import { webcrypto } from 'node:crypto'
import { test, vi, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { initial, company, signIn } from '../../src/features/saas/model'
import { seed, loadTenant } from '../../src/features/saas/tenant'
import { capture, restoreFile, ownerGuard } from '../../src/features/saas/portable'
import Operations from '../../src/features/saas/Operations'
import { saveDirectory, remember, readDirectory } from '../../src/services/storage/tenants'
const records = vi.hoisted(() => new Map())
vi.mock('../../src/services/storage/tenants.ts', async (orig) => ({
  ...(await orig()),
  discardSnapshot: async (id) => records.delete(id),
  snapshot: async (id, fn, key) => {
    if (key) id += '/' + key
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
  c.liveKey = 'live-source'
  const a = capture(source, c, { db, revision: 42 })
  localStorage.clear()
  sessionStorage.clear()
  const data = initial(),
    local = company('sce', c.name, 'Civil')
  data.companies.push(local)
  local.liveKey = 'live-restored'
  await expect(loadTenant(local)).rejects.toThrow(/unavailable/)
  expect(records.has(local.id)).toBe(false)
  records.set(local.id + '/' + local.liveKey, { revision: 3, db: seed(local) })
  saveDirectory(JSON.stringify(data), null)
  expect(() => ownerGuard(data, local)).toThrow()
  remember(JSON.stringify(signIn(data, 'owner@sce', local.id)))
  const view = render(
    <Operations.view data={data} c={local} platform={false} member={local.members[0]} />,
  )
  expect(screen.getByText('Download encrypted backup')).toBeTruthy()
  view.rerender(<Operations.view data={data} c={local} platform={true} />)
  expect(screen.queryByText('Download encrypted backup')).toBeNull()
  const count = records.size
  await expect(restoreFile(data, local, a, 2)).rejects.toThrow(/changed/)
  expect(records.size).toBe(count)
  expect(readDirectory()).toBe(JSON.stringify(data))
  await restoreFile(data, local, a, 3)
  const dest = JSON.parse(readDirectory()).companies.at(-1)
  expect(dest.liveKey).toBeUndefined()
  expect(records.get(dest.id).db.projects.at(-1).name).toBe('Roadworks')
  expect(remember()).toBe('')
})

test('company summary retry reads the committed revision without posting twice', async () => {
  const { openERP } = await import('../../src/features/saas/tenant')
  localStorage.clear()
  sessionStorage.clear()
  const data = initial(),
    c = data.companies[0]
  const db = seed(c)
  records.set(c.id, { revision: 7, db })
  c.size = 0
  saveDirectory(JSON.stringify(data), null)
  remember(JSON.stringify(signIn(data, 'owner@abc', c.id)))
  const session = await openERP()
  const storage = vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
    throw new Error('Simulated storage limit')
  })
  try {
    expect(await session.persist(session.initial)).toMatch(/Records saved/)
    expect(records.get(c.id).revision).toBe(8)
    expect(JSON.parse(readDirectory()).companies[0].size).toBe(0)
    await session.retrySummary()
    expect(JSON.parse(readDirectory()).companies[0].size).toBe(db.vehicles.length)
    expect(records.get(c.id).revision).toBe(8)
    records.get(c.id).revision++
    await expect(session.retrySummary()).rejects.toThrow(/changed/)
  } finally {
    storage.mockRestore()
    localStorage.clear()
    sessionStorage.clear()
  }
})
