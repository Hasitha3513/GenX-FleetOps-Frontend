import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Live } from '../../src/app/Live'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
const userId = '00000000-0000-4000-8000-000000000001'
const session = { userId, companyCode: 'TEST', sessionToken: 'fixture-only' }
const business = {
  userId,
  username: 'test',
  companyCode: 'TEST',
  companyName: 'Shared business',
  companyAdmin: false,
  companyId: '00000000-0000-4000-8000-000000000002',
}

function enter() {
  render(<Live base="https://example.invalid/api/v1" />)
  fireEvent.change(screen.getByLabelText('Username.CompanyCode'), { target: { value: 'test.TEST' } })
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'fixture' } })
  fireEvent.click(screen.getByText('Sign in'))
}

test('live refresh clears stale membership on outage and permits an explicit retry', async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(Response.json(session))
    .mockResolvedValueOnce(Response.json(business))
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(Response.json({ ...business, companyName: 'Updated business' }))
    .mockResolvedValueOnce(new Response(null, { status: 200 }))
  vi.stubGlobal('fetch', request)
  enter()
  await screen.findByText('Shared business')
  expect(request.mock.calls[1][0].pathname).toBe('/api/v1/fleetops/me')
  expect(request.mock.calls[1][1].headers.get('X-Session-Token')).toBe(session.sessionToken)
  fireEvent.click(screen.getByText('Refresh membership'))
  await screen.findByRole('alert')
  expect(screen.queryByText('Shared business')).toBeNull()
  fireEvent.click(screen.getByText('Refresh membership'))
  await screen.findByText('Updated business')
  fireEvent.click(screen.getByText('Sign out'))
  await screen.findByText('Sign in')
  expect(request.mock.calls[4][0].pathname).toBe('/api/v1/auth/logout')
  expect(screen.queryByRole('alert')).toBeNull()
})

test('expired live session returns to login', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(Response.json(session))
      .mockResolvedValueOnce(new Response(null, { status: 401 })),
  )
  enter()
  await screen.findByRole('alert')
  expect(screen.getByText('Sign in')).toBeTruthy()
})

test('company admin creates a named account and removes just the selected direct grant', async () => {
  const profile = { ...business, companyAdmin: true }
  const id = '00000000-0000-4000-8000-000000000003'
  const user = {
    user_id: id,
    company_id: business.companyId,
    username: 'staff',
    email: 'staff@example.invalid',
    is_active: true,
    is_locked: false,
    is_super_admin: false,
    is_company_admin: false,
  }
  const permission = {
    permission_id: '00000000-0000-4000-8000-000000000004',
    permission_code: 'FLEET.VIEW',
    is_active: true,
  }
  const item = {
    user_permission_id: '00000000-0000-4000-8000-000000000005',
    user_id: id,
    permission_id: permission.permission_id,
    permission_code: permission.permission_code,
    grant_type: 'GRANT',
  }
  let users: (typeof user)[] = []
  let grants: (typeof item)[] = []
  const request = vi.fn(async (url: URL, options: RequestInit) => {
    if (url.pathname.endsWith('/auth/login')) return Response.json(session)
    expect(new Headers(options.headers).get('X-Session-Token')).toBe(session.sessionToken)
    if (url.pathname.endsWith('/fleetops/me')) return Response.json(profile)
    if (url.pathname.endsWith('/app-users')) {
      if (options.method === 'POST') {
        expect(JSON.parse(String(options.body))).toMatchObject({
          username: 'staff',
          company_id: business.companyId,
          is_company_admin: false,
          is_super_admin: false,
        })
        users = [user]
        return Response.json(user, { status: 201 })
      }
      return Response.json(users)
    }
    if (url.pathname.endsWith('/permissions')) return Response.json([permission])
    if (options.method === 'POST') {
      expect(JSON.parse(String(options.body))).toEqual({
        user_id: id,
        permission_id: permission.permission_id,
        grant_type: 'GRANT',
      })
      grants = [item]
      return Response.json(item, { status: 201 })
    }
    if (options.method === 'DELETE') {
      expect(url.pathname).toBe('/api/v1/access/user-permissions/' + item.user_permission_id)
      grants = []
      return new Response(null, { status: 204 })
    }
    return Response.json(grants)
  })
  vi.stubGlobal('fetch', request)
  vi.stubGlobal('confirm', () => true)
  enter()
  fireEvent.click(await screen.findByText('Open user directory'))
  fireEvent.click(await screen.findByText('Add a named user'))
  for (const [label, value] of [
    ['Username', 'staff'],
    ['Email', 'staff@example.invalid'],
    ['Initial password', 'fixture-only'],
  ]) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } })
  }
  fireEvent.click(screen.getByText('Create active member'))
  await screen.findByText('Apply to staff')
  fireEvent.change(screen.getByLabelText('Permission'), { target: { value: permission.permission_id } })
  fireEvent.click(screen.getByText('Apply to staff'))
  fireEvent.click(await screen.findByText('Remove grant'))
  await screen.findByText('No direct permissions.')
  expect(grants).toEqual([])
})
