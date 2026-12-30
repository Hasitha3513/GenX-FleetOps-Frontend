// @vitest-environment jsdom
import { webcrypto } from 'node:crypto'
import { test, vi, expect } from 'vitest'
import { render, fireEvent, screen, waitFor } from '@testing-library/react'
import { initial } from '../../src/features/saas/model'
import Companies from '../../src/features/saas/Companies'
import { OwnerAccess } from '../../src/features/saas/AdminFields'
import { Login } from '../../src/features/saas/Login'
import { directoryKey, remember } from '../../src/services/storage/tenants'
vi.mock('../../src/services/storage/tenants.ts', async (orig) => ({
  ...(await orig()),
  snapshot: async (_id, cb) => cb?.(),
}))
test('company registration, admin setup and forced change in the UI', async () => {
  vi.stubGlobal('crypto', webcrypto)
  const data = initial(),
    c = data.companies[0]
  const save = vi.fn((action, fn) => fn(c, data))
  const view = render(<Companies.view {...{ data, c, platform: true, save }} />)
  const input = (name, value) =>
    fireEvent.change(document.querySelector('[name="' + name + '"]'), { target: { value } })
  fireEvent.click(screen.getByText('New company'))
  for (const [k, v] of Object.entries({
    code: 'autotest',
    name: 'Demo Works',
    sector: 'Civil',
    adminName: 'Test User',
    adminEmail: 'test@example.test',
    adminUsername: 'testadmin',
    temporaryPassword: 'temporary-demo-123',
    confirmPassword: 'temporary-demo-123',
  }))
    input(k, v)
  fireEvent.click(screen.getByText('Create draft'))
  await waitFor(() => expect(data.companies.length).toBe(6), { timeout: 5000 })
  const created = data.companies.at(-1)
  expect(created.status).toBe('Draft')
  view.rerender(<OwnerAccess c={created} save={save} />)
  expect(screen.getByText(/testadmin.AUTOTEST/)).toBeTruthy()
  created.status = 'Trial'
  created.owners[0].verified = 'Verified'
  localStorage.setItem(directoryKey, JSON.stringify(data))
  const navigate = vi.fn()
  vi.stubGlobal('location', { replace: navigate })
  view.rerender(<Login data={data} />)
  input('username', 'testadmin.AUTOTEST')
  input('password', 'temporary-demo-123')
  fireEvent.click(screen.getByText('Sign in'))
  await screen.findByText('Change password', {}, { timeout: 5000 })
  expect(remember()).toBe('')
  expect(navigate).not.toHaveBeenCalled()
  input('next', 'replacement-demo-456')
  input('confirm', 'replacement-demo-456')
  fireEvent.click(screen.getByText('Change password and sign in'))
  await waitFor(() => expect(navigate).toHaveBeenCalledWith('?saas=erp#overview'), { timeout: 6000 })
  expect(JSON.parse(remember()).id).toBe(created.id)
  expect(
    JSON.parse(localStorage.getItem(directoryKey)).companies.at(-1).members[0].adminLogin.temporary,
  ).toBe(false)
  vi.unstubAllGlobals()
}, 15000)
test('Platform admin sets an existing owner login without replacing the business', async () => {
  vi.stubGlobal('crypto', webcrypto)
  const data = initial(),
    c = data.companies[1],
    owner = c.owners[0],
    count = c.members.length
  const save = vi.fn((action, fn) => fn(c, data))
  const view = render(<OwnerAccess c={c} save={save} />)
  fireEvent.click(view.getByText('Set up admin login'))
  for (const [name, value] of Object.entries({
    adminUsername: 'SiteLead',
    temporaryPassword: 'local-test-admin',
    confirmPassword: 'local-test-admin',
  }))
    fireEvent.change(view.container.querySelector('[name="' + name + '"]'), { target: { value } })
  fireEvent.click(view.getByText('Save admin login'))
  await waitFor(() => expect(c.members[0].adminLogin?.prefix).toBe('SiteLead'), { timeout: 5000 })
  expect(c.members.length).toBe(count)
  expect(c.owners[0]).toBe(owner)
  view.rerender(<OwnerAccess c={c} save={save} />)
  fireEvent.click(view.getByText('Disable admin login'))
  expect(c.members[0].active).toBe(false)
  vi.unstubAllGlobals()
})
test('Senura shortcut loads the local sample only once and opens the first-login form', async () => {
  vi.stubGlobal('crypto', webcrypto)
  const { initializeDirectory, senuraName } = await import('../../src/features/saas/senura')
  localStorage.clear()
  sessionStorage.clear()
  window.history.replaceState({}, '', '/?saas=1&company=SCE')
  const first = await initializeDirectory()
  const data = await initializeDirectory()
  expect(data).toEqual(first)
  expect(data.companies.filter((c) => c.code === 'sce')).toHaveLength(1)
  const view = render(<Login data={data} />)
  expect(view.container.querySelector('[name=username]').value).toBe('SenuraAdmin.SCE')
  fireEvent.click(view.getByText(senuraName))
  fireEvent.click(view.container.querySelector('.foSubmit'))
  await waitFor(() => expect(view.container.querySelector('[name=next]')).toBeTruthy(), {
    timeout: 4000,
  })
  expect(remember()).toBe('')
  vi.unstubAllGlobals()
})
