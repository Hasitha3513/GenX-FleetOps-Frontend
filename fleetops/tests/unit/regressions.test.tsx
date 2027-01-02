import { afterEach, expect, test, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { demo } from '../../src/seed'
import { actors, setup } from '../../src/enterprise/access'
import { validate } from '../../src/enterprise/restore'
import { applyChange } from '../../src/app/applyChange'
import { createRequest } from '../transfer-fixture.mjs'
import { apiFetch } from '../../../src/services/apiClient'
import { AuthProvider, useAuth } from '../../../src/app/AuthContext'
afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.unstubAllGlobals()
})
test('restore replaces absent collections, retains snapshot history and records the restore', () => {
  const db = demo()
  createRequest(db)
  const backup = demo()
  delete backup.transfers
  const actor = actors(db)[0]
  const draft = validate(backup)
  const restored = applyChange(db, actor, true, true, draft, 'Backup restored', 'post')
  expect(restored.transfers ?? []).toEqual([])
  expect(setup(restored).log[0]).toMatchObject({ action: 'Backup restored', by: actor.id })
  expect(setup(restored).log.slice(1)).toEqual(setup(draft).log)
  expect(db.transfers).toHaveLength(1)
  expect(() =>
    applyChange(db, { ...actor, role: 'Driver' }, true, true, draft, 'Backup restored', 'post'),
  ).toThrow(/administrator/i)
  setup(draft).mode = 'Field preview'
  expect(() => applyChange(db, actor, true, true, draft, 'Backup restored', 'post')).toThrow(/mode/i)
})
test('a slow read cannot repopulate the VMS cache after a write', async () => {
  const pending = Promise.withResolvers<Response>()
  const fetch = vi
    .fn()
    .mockReturnValueOnce(pending.promise)
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(Response.json({ revision: 2 }))
  vi.stubGlobal('fetch', fetch)
  const path = '/api/v1/organizations/test'
  const first = apiFetch(path)
  await apiFetch(path, { method: 'PUT' })
  const refresh = apiFetch(path)
  pending.resolve(Response.json({ revision: 1 }))
  await first
  expect(await refresh).toEqual({ revision: 2 })
  expect(await apiFetch(path)).toEqual({ revision: 2 })
  expect(fetch).toHaveBeenCalledTimes(3)
})
test('malformed VMS authentication recovers without touching FleetOps', () => {
  localStorage.setItem('vms_auth', '{')
  localStorage.setItem('fleetops.lk.v1', 'keep')
  function Status() {
    return <span>{useAuth().auth ? 'signed in' : 'signed out'}</span>
  }
  render(
    <AuthProvider>
      <Status />
    </AuthProvider>,
  )
  expect(screen.getByText('signed out')).toBeTruthy()
  expect(localStorage.getItem('vms_auth')).toBeNull()
  expect(localStorage.getItem('fleetops.lk.v1')).toBe('keep')
})

test('a delayed ping cannot restore a signed-out session or overwrite a replacement', async () => {
  vi.useFakeTimers()
  try {
    const pending = Promise.withResolvers<Response>()
    vi.stubGlobal(
      'fetch',
      vi.fn(() => pending.promise),
    )
    const original = { sessionToken: crypto.randomUUID(), username: 'first' }
    localStorage.setItem('vms_auth', JSON.stringify(original))
    function Status() {
      return <span>{useAuth().auth?.username ?? 'signed out'}</span>
    }
    render(
      <AuthProvider>
        <Status />
      </AuthProvider>,
    )
    await act(async () => vi.advanceTimersByTimeAsync(60000))
    expect(fetch).toHaveBeenCalledTimes(1)
    const next = { sessionToken: crypto.randomUUID(), username: 'second' }
    localStorage.setItem('vms_auth', JSON.stringify(next))
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'vms_auth', storageArea: localStorage }))
    })
    expect(screen.getByText('second')).toBeTruthy()
    await act(async () => {
      pending.resolve(Response.json({ expiresAt: 'old-session' }))
    })
    expect(JSON.parse(localStorage.getItem('vms_auth')!)).toEqual(next)
    localStorage.clear()
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: null, storageArea: localStorage }))
    })
    expect(screen.getByText('signed out')).toBeTruthy()
  } finally {
    vi.useRealTimers()
  }
})

test('a delayed logout from the old account leaves the replacement session intact', () => {
  localStorage.setItem('vms_auth', JSON.stringify({ sessionToken: crypto.randomUUID() }))
  let finishLogout: () => boolean
  function Session() {
    const { logout } = useAuth()
    finishLogout = logout
    return null
  }
  render(
    <AuthProvider>
      <Session />
    </AuthProvider>,
  )
  const oldLogout = finishLogout!
  const next = JSON.stringify({ sessionToken: crypto.randomUUID() })
  localStorage.setItem('vms_auth', next)
  act(() => {
    window.dispatchEvent(new StorageEvent('storage', { key: 'vms_auth', storageArea: localStorage }))
  })
  expect(oldLogout()).toBe(false)
  expect(localStorage.getItem('vms_auth')).toBe(next)
  act(() => {
    expect(finishLogout()).toBe(true)
  })
  expect(localStorage.getItem('vms_auth')).toBeNull()
})
