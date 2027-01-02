import { afterEach, expect, test, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { apiFetch, clearApiCache } from '../../../src/services/apiClient'
import { vehicleTypeService } from '../../../src/services/vehicle_management/vehicle_type/vehicleTypeService'
import { vehicleCategoryService } from '../../../src/services/vehicle_management/vehicle_category/vehicleCategoryService'
import { vehicleManufacturerService } from '../../../src/services/vehicle_management/vehicle_manufacturer/vehicleManufacturerService'
import { distributorService } from '../../../src/services/vehicle_management/distributor/distributorService'
import { AuthProvider, useAuth } from '../../../src/app/AuthContext'
import { readPreferences, savePreferences } from '../../../src/app/userPreferences'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  localStorage.clear()
  clearApiCache()
})

const path = '/api/v1/vehicles/list'
const options = { token: 'fixture' }

test('one GET supplies independent data to concurrent and later callers', async () => {
  const fetch = vi.fn(async () => Response.json({ rows: [{ count: 1 }] }))
  vi.stubGlobal('fetch', fetch)
  const [one, two] = await Promise.all([apiFetch(path, options), apiFetch(path, options)])
  one.rows[0].count = 2
  expect(two.rows[0].count).toBe(1)
  two.rows.length = 0
  await apiFetch('/api/v1/auth/ping', { ...options, method: 'POST' })
  expect((await apiFetch(path, options)).rows).toHaveLength(1)
  expect(fetch).toHaveBeenCalledTimes(2)
  await apiFetch(path, { ...options, method: 'DELETE' })
  await apiFetch(path, options)
  expect(fetch).toHaveBeenCalledTimes(4)
})

test('expiry, recent use and capacity bound the cache', async () => {
  vi.useFakeTimers()
  const fetch = vi.fn(async () => Response.json([]))
  vi.stubGlobal('fetch', fetch)
  const get = (n) => apiFetch(path, { ...options, params: { n } })
  for (let n = 0; n < 100; n++) await get(n)
  await get(0)
  await get(100)
  await get(0)
  expect(fetch).toHaveBeenCalledTimes(101)
  await get(1)
  expect(fetch).toHaveBeenCalledTimes(102)
  vi.advanceTimersByTime(16000)
  await get(0)
  expect(fetch).toHaveBeenCalledTimes(103)
})

test('no-store, explicit bypass and account responses are not retained', async () => {
  const fetch = vi.fn(async () => Response.json([]))
  vi.stubGlobal('fetch', fetch)
  for (let i = 0; i < 2; i++) {
    await apiFetch('/api/v1/access/app-users/0', options)
    await apiFetch(path, { ...options, cacheTtlMs: 0 })
    fetch.mockResolvedValueOnce(Response.json([], { headers: { 'Cache-Control': 'private, no-store' } }))
    await apiFetch(path, options)
  }
  expect(fetch).toHaveBeenCalledTimes(6)
})

function mountSession() {
  localStorage.setItem('vms_auth', JSON.stringify({ sessionToken: 'fixture' }))
  let current
  function Status() {
    current = useAuth()
    return <span>{current.token || 'signed out'}</span>
  }
  render(
    <AuthProvider>
      <Status />
    </AuthProvider>,
  )
  return () => current
}

test('logout detaches late reads even if the same token is used again', async () => {
  const session = mountSession()
  const delayed = Promise.withResolvers()
  const fetch = vi.fn().mockReturnValueOnce(delayed.promise).mockResolvedValueOnce(Response.json('next'))
  vi.stubGlobal('fetch', fetch)
  const first = apiFetch(path, options)
  act(() => {
    session().logout()
  })
  delayed.resolve(Response.json('old'))
  await first
  expect(await apiFetch(path, options)).toBe('next')
  expect(fetch).toHaveBeenCalledTimes(2)
})

test('only a 401 from the current session ends that session', async () => {
  const session = mountSession()
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  for (const [status, token] of [
    [403, 'fixture'],
    [401, 'previous'],
    [401, undefined],
  ]) {
    fetch.mockResolvedValueOnce(new Response(null, { status }))
    await expect(apiFetch(path, { token })).rejects.toThrow()
    expect(session().token).toBe('fixture')
  }
  fetch.mockRejectedValueOnce(new TypeError('Offline'))
  await expect(apiFetch(path, options)).rejects.toThrow('Offline')
  expect(session().token).toBe('fixture')
  await act(async () => {
    fetch.mockResolvedValueOnce(new Response(null, { status: 401 }))
    await expect(apiFetch(path, options)).rejects.toThrow()
  })
  expect(screen.getByText('signed out')).toBeTruthy()
  expect(localStorage.getItem('vms_auth')).toBeNull()
})

test('an expired request cannot delete a replacement before its storage event arrives', async () => {
  const session = mountSession()
  localStorage.setItem('vms_auth', JSON.stringify({ sessionToken: 'replacement' }))
  vi.stubGlobal('fetch', async () => new Response(null, { status: 401 }))
  await act(async () => {
    await expect(apiFetch(path, options)).rejects.toThrow()
  })
  expect(session().token).toBe('replacement')
  expect(JSON.parse(localStorage.vms_auth).sessionToken).toBe('replacement')
})

test('login requires a token and successful persistence, then omits password fields', () => {
  const session = mountSession()
  act(() => {
    session().logout()
  })
  expect(() => session().login({ sessionToken: ' ' })).toThrow('valid session')
  vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
    throw Error('Full')
  })
  expect(() => session().login({ sessionToken: 'fixture' })).toThrow('browser storage')
  expect(session().auth).toBeNull()
  act(() => session().login({ sessionToken: 'fixture', superAdmin: 'false', password_hash: 'fixture' }))
  expect(JSON.parse(localStorage.vms_auth)).toEqual({ sessionToken: 'fixture', superAdmin: false })
})

test('profile settings are isolated by company and account with allowed start pages only', () => {
  const user = { userId: 0, companyId: 0 }
  localStorage.setItem(
    'vms_user_preferences',
    JSON.stringify({ phone: 'legacy', startPage: '/unknown' }),
  )
  expect(readPreferences(user)).toEqual({ startPage: '/' })
  savePreferences(user, { phone: 'fixture', startPage: '/vehicles' })
  expect(readPreferences(user)).toEqual({ phone: 'fixture', startPage: '/vehicles' })
  expect(readPreferences({ ...user, companyId: 1 })).toEqual({ startPage: '/' })
  expect(readPreferences({ ...user, userId: 1 })).toEqual({ startPage: '/' })
  expect(() => savePreferences({}, {})).toThrow()
})

test('all four Excel exports keep filters and binary data without caching', async () => {
  const fetch = vi.fn(
    async () =>
      new Response('fixture', {
        headers: { 'content-disposition': "attachment; filename*=UTF-8''Test%20sheet.xlsx" },
      }),
  )
  vi.stubGlobal('fetch', fetch)
  for (const service of [
    vehicleCategoryService,
    vehicleManufacturerService,
    vehicleTypeService,
    distributorService,
  ]) {
    const { blob, filename } = await service.exportExcel('fixture', { z: '', b: false, a: 0 })
    expect(filename).toBe('Test sheet.xlsx')
    const reader = new FileReader()
    const content = new Promise((resolve, reject) => {
      reader.onload = () => resolve(reader.result)
      reader.onerror = () => reject(reader.error)
    })
    reader.readAsText(blob)
    expect(await content).toBe('fixture')
    expect(fetch.mock.lastCall[0]).toMatch(/export\/excel\?a=0&b=false$/)
    expect(fetch.mock.lastCall[1].headers['X-Session-Token']).toBe('fixture')
  }
  fetch.mockResolvedValueOnce(new Response('<html>unavailable</html>', { status: 503 }))
  await expect(vehicleCategoryService.exportExcel('fixture')).rejects.toThrow('Export failed (503)')
  fetch.mockResolvedValueOnce(
    new Response('binary', { headers: { 'content-disposition': "filename*=UTF-8''%xx" } }),
  )
  expect((await vehicleTypeService.exportExcel('fixture')).filename).toBe('vehicle-types.xlsx')
})

test('an HTML fallback cannot be cached as data or report a successful write', async () => {
  const fallback = () =>
    new Response('<!doctype html>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
  const fetch = vi.fn().mockImplementationOnce(fallback).mockResolvedValueOnce(Response.json([]))
  vi.stubGlobal('fetch', fetch)
  await expect(apiFetch(path, options)).rejects.toThrow('Unexpected web page')
  await expect(apiFetch(path, options)).resolves.toEqual([])
  fetch.mockReset().mockImplementationOnce(fallback)
  await expect(apiFetch(path, { ...options, method: 'POST' })).rejects.toThrow('Unexpected web page')
})
