// @vitest-environment jsdom
import { webcrypto } from 'node:crypto'
import { test, vi, expect } from 'vitest'
import { render, fireEvent, waitFor } from '@testing-library/react'
import { Login } from '../../src/features/saas/Login'
import { initializeDirectory, senuraName } from '../../src/features/saas/senura'
import { ERP } from '../../src/app/saas/ERP'
import { remember } from '../../src/services/storage/tenants'
const records = vi.hoisted(() => new Map())
vi.mock('../../src/services/storage/tenants.ts', async (orig) => ({
  ...(await orig()),
  snapshot: async (id, fn) => {
    if (fn) records.set(id, structuredClone(fn(records.get(id))))
    return structuredClone(records.get(id))
  },
}))
test('Senura first and returning login render ERP dashboard', async () => {
  vi.stubGlobal('crypto', webcrypto)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  // jsdom has no layout engine. Supply dimensions only for the chart measurement.
  const measure = HTMLElement.prototype.getBoundingClientRect
  const bounds = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function () {
    return this.classList.contains('recharts-responsive-container')
      ? new DOMRect(0, 0, 640, 204)
      : measure.call(this)
  })
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  window.scrollTo = () => {}
  const navigate = vi.fn()
  vi.stubGlobal('location', { replace: navigate, search: '?saas=1&company=SCE', hash: '#overview' })
  for (const first of [true, false]) {
    window.history.replaceState({}, '', '/?saas=1&company=SCE')
    remember('')
    navigate.mockClear()
    const view = render(<Login data={await initializeDirectory()} />)
    const fill = (n) =>
      fireEvent.change(view.container.querySelector(n), { target: { value: 'Test-only-1234' } })
    if (!first) fill('input[type=password]')
    fireEvent.click(view.container.querySelector('.foSubmit'))
    if (first) {
      await view.findByText('Change password', {}, { timeout: 4000 })
      fill('[name=next]')
      fill('[name=confirm]')
      fireEvent.click(view.getByText('Change password and sign in'))
    }
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('?saas=erp#overview'), { timeout: 4000 })
    view.unmount()
    window.history.replaceState({}, '', '/?saas=erp#overview')
    const page = render(<ERP />)
    await waitFor(() => expect(page.container.textContent).toContain(senuraName), { timeout: 5000 })
    await waitFor(() => expect(page.container.textContent).toContain('Enabled modules'), {
      timeout: 5000,
    })
    expect(page.getByText('Backup & restore')).toBeTruthy()
    await waitFor(() => expect(page.container.querySelector('.recharts-surface')).toBeTruthy())
    page.unmount()
  }
  bounds.mockRestore()
}, 20000)
test('expired sample login leads to platform reset for the same Senura database', async () => {
  vi.stubGlobal('crypto', webcrypto)
  const { Console } = await import('../../src/features/saas/Console')
  const { samplePassword } = await import('../../src/features/saas/senura')
  const { replaceTemporary, FirstLogin } = await import('../../src/features/saas/adminLogin')
  const { loginDestination } = await import('../../src/features/saas/tenant')
  const { directoryKey } = await import('../../src/services/storage/tenants')
  localStorage.clear()
  remember('')
  const d = await replaceTemporary(
    await initializeDirectory(),
    'SenuraAdmin.SCE',
    samplePassword,
    'previous-test-123',
    'previous-test-123',
  )
  const id = d.companies.at(-1).id
  localStorage.setItem(directoryKey, JSON.stringify(d))
  const navigate = vi.fn()
  vi.stubGlobal('location', { replace: navigate, search: '?saas=1&company=SCE' })
  window.history.replaceState({}, '', '/?saas=1&company=SCE')
  const view = render(<Login data={d} />)
  fireEvent.change(view.container.querySelector('input[type=password]'), {
    target: { value: samplePassword },
  })
  fireEvent.click(view.container.querySelector('.foSubmit'))
  await view.findByRole('alert', {}, { timeout: 5000 })
  fireEvent.click(view.getByText('Forgot password?'))
  expect(remember()).toBe('')
  expect(view.getByText('Request sent to GeneX Admin')).toBeTruthy()
  expect(localStorage.getItem(directoryKey)).toBe(JSON.stringify(d))
  expect(navigate).not.toHaveBeenCalled()
  const user = view.container.querySelector('[name=username]')
  fireEvent.change(user, { target: { value: 'owner.UNKNOWN' } })
  expect(view.container.querySelector('[name=password]')).toBeNull()
  fireEvent.change(user, { target: { value: 'owner.ABC' } })
  expect(view.getByText('Welcome to ' + d.companies.find((x) => x.code === 'abc').name)).toBeTruthy()
  expect(view.container.querySelector('[name=password]').value).toBe('')
  fireEvent.change(user, { target: { value: 'platform' } })
  fireEvent.change(view.container.querySelector('[name=password]'), { target: { value: 'FLEETOPS' } })
  fireEvent.click(view.container.querySelector('.foSubmit'))
  await waitFor(() => expect(navigate).toHaveBeenCalledWith('?saas=1'))
  view.unmount()
  vi.stubGlobal('location', { replace: navigate, search: '?saas=1' })
  const admin = render(<Console directory={d} />)
  fireEvent.click(admin.getByText(/View notifications/))
  fireEvent.click(admin.getByText('Open company password settings'))
  expect(admin.container.querySelector('[aria-label="Company context"]').value).toBe(id)
  for (const field of ['temporary', 'confirm'])
    fireEvent.change(admin.container.querySelector('[name=' + field + ']'), {
      target: { value: 'fresh-demo-123' },
    })
  fireEvent.click(admin.getByText('Reset password'))
  await waitFor(
    () =>
      expect(
        JSON.parse(localStorage.getItem(directoryKey)).companies.at(-1).members[0].adminLogin.temporary,
      ).toBe(true),
    { timeout: 5000 },
  )
  expect(admin.getByText('No pending password requests for this company.')).toBeTruthy()
  fireEvent.click(admin.getByText('Sign out'))
  expect(remember()).toBe('')
  const updated = await initializeDirectory()
  expect(updated.companies.at(-1).id).toBe(id)
  await expect(loginDestination(updated, 'SenuraAdmin.SCE', 'fresh-demo-123')).rejects.toBeInstanceOf(
    FirstLogin,
  )
  const final = await replaceTemporary(
    updated,
    'SenuraAdmin.SCE',
    'fresh-demo-123',
    'configured-test-789',
    'configured-test-789',
  )
  await expect(loginDestination(final, 'SenuraAdmin.SCE', 'fresh-demo-123')).rejects.toThrow()
  expect((await loginDestination(final, 'SenuraAdmin.SCE', 'configured-test-789')).session.id).toBe(id)
  admin.unmount()
  vi.unstubAllGlobals()
}, 20000)
test('duplicate requests are coalesced and staff reset stays scoped to its company', async () => {
  vi.stubGlobal('crypto', webcrypto)
  localStorage.clear()
  const { directoryKey } = await import('../../src/services/storage/tenants')
  const { initial } = await import('../../src/features/saas/model')
  const { requests, requestReset, temporaryFor } = await import('../../src/features/saas/recovery')
  const { authenticate, replaceTemporary, FirstLogin } = await import('../../src/features/saas/adminLogin')
  const data = initial()
  localStorage.setItem(directoryKey, JSON.stringify(data))
  expect(() => requestReset(data, 'platform')).toThrow()
  expect(() => requestReset(data, 'unknown.ABC')).toThrow()
  requestReset(data, 'driver.ABC')
  requestReset(data, 'DRIVER.abc')
  requestReset(data, 'driver.METRO')
  expect(requests(data)).toHaveLength(2)
  const { c, m } = requests(data).find((x) => x.c.code === 'abc')
  m.adminLogin = await temporaryFor(c, m, 'local-test-456', 'local-test-456')
  m.epoch++
  expect(requests(data).map((x) => x.c.code)).toEqual(['metro'])
  await expect(authenticate(data, 'driver.ABC', 'ABC')).rejects.toThrow()
  await expect(authenticate(data, 'driver.ABC', 'local-test-456')).rejects.toBeInstanceOf(FirstLogin)
  const next = await replaceTemporary(
    data,
    'driver.ABC',
    'local-test-456',
    'new-test-789',
    'new-test-789',
  )
  expect((await authenticate(next, 'driver.ABC', 'new-test-789')).login).toBe('driver@abc')
  expect((await authenticate(next, 'driver.METRO', 'METRO')).login).toBe('driver@metro')
  vi.unstubAllGlobals()
})
