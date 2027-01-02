import { ProjectPicker } from '../../src/app/ProjectPicker'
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
    if (url.pathname.includes('/fleetops/invitations')) return Response.json([])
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

test('first sign-in changes the invitation password without opening a workspace', async () => {
  const request = vi.fn(async (url: URL, options: RequestInit) => {
    expect(url.pathname).toBe('/api/v1/auth/accept-invitation')
    expect(JSON.parse(String(options.body))).toEqual({
      username: 'staff.TEST',
      temporaryPassword: 'temporary-fixture',
      newPassword: 'fresh-fixture',
    })
    return new Response(null, { status: 204 })
  })
  vi.stubGlobal('fetch', request)
  render(<Live base="https://example.invalid/api/v1" />)
  fireEvent.click(screen.getByText('First sign-in with invitation'))
  for (const [label, value] of [
    ['Username.CompanyCode', 'staff.TEST'],
    ['Temporary password', 'temporary-fixture'],
    ['New password', 'fresh-fixture'],
    ['Confirm new password', 'mistyped'],
  ]) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } })
  }
  fireEvent.click(screen.getByText('Accept invitation'))
  expect(request).not.toHaveBeenCalled()
  fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: 'fresh-fixture' } })
  fireEvent.click(screen.getByText('Accept invitation'))
  await screen.findByText(/Wait for company administrator activation/)
  expect(request).toHaveBeenCalledTimes(1)
  expect(screen.getByText('Sign in')).toBeTruthy()
})

test('company administrator activates only accepted invitations', async () => {
  const user = {
    user_id: userId,
    username: 'trainee',
    email: null,
    company_id: business.companyId,
    is_active: false,
    is_super_admin: false,
    is_company_admin: false,
    is_locked: false,
  }
  let state = 'INVITED'
  const request = vi.fn(async (url: URL, options: RequestInit) => {
    if (url.pathname.endsWith('/auth/login')) return Response.json(session)
    if (url.pathname.endsWith('/fleetops/me')) return Response.json({ ...business, companyAdmin: true })
    if (url.pathname.endsWith('/app-users')) return Response.json([user])
    if (url.pathname.endsWith('/invitations'))
      return Response.json(user.is_active ? [] : [{ userId, state }])
    if (url.pathname.endsWith('/activate')) {
      expect(options.method).toBe('POST')
      expect(url.pathname).toBe('/api/v1/fleetops/invitations/' + userId + '/activate')
      user.is_active = true
      return new Response(null, { status: 204 })
    }
    return Response.json([])
  })
  vi.stubGlobal('fetch', request)
  enter()
  fireEvent.click(await screen.findByText('Open user directory'))
  fireEvent.change(await screen.findByLabelText('Company account'), { target: { value: userId } })
  await screen.findByText(/INVITED/)
  expect(screen.queryByText('Activate trainee')).toBeNull()
  state = 'ACCEPTED'
  fireEvent.click(screen.getByText('Refresh directory'))
  fireEvent.click(await screen.findByText('Activate trainee'))
  await screen.findByText(/Active · Member/)
})

const sharedId = '00000000-0000-4000-8000-000000000034'
const shared = {
  projectId: sharedId,
  companyId: business.companyId,
  projectCode: 'OPS',
  projectName: 'Shared site',
  siteAddress: 'Zone A',
}
function projectSession(record: typeof shared, visible = true) {
  const request = vi.fn(async (url: URL, opts: RequestInit) => {
    if (url.pathname.endsWith('/auth/login')) return Response.json(session)
    expect(new Headers(opts.headers).get('X-Session-Token')).toBe(session.sessionToken)
    if (url.pathname.endsWith('/fleetops/me')) return Response.json(business)
    if (url.pathname.endsWith('/organizations/dropdowns/me'))
      return Response.json({
        companyId: business.companyId,
        projects: visible ? [{ id: sharedId, code: 'OPS', name: 'Shared site' }] : [],
      })
    if (url.pathname.endsWith('/organizations/projects/' + sharedId)) return Response.json(record)
    throw Error('Unexpected route')
  })
  vi.stubGlobal('fetch', request)
  enter()
  return request
}

test('live selection shares the server UUID and reloads renamed projects by ID', async () => {
  const current = { ...shared }
  projectSession(current)
  fireEvent.click(await screen.findByText('Open company projects'))
  fireEvent.change(await screen.findByLabelText('Project'), { target: { value: sharedId } })
  try {
    const link = await screen.findByText('Project link')
    expect(link.getAttribute('href')).toBe('#project/' + sharedId)
    expect(location.hash).toBe('#project/' + sharedId)
    current.projectName = 'Renamed site'
    fireEvent.click(screen.getByText('Refresh projects'))
    await screen.findByText('OPS · Renamed site')
    expect(screen.getByText('Project link').getAttribute('href')).toBe('#project/' + sharedId)
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
    fireEvent.click(screen.getByText('Refresh projects'))
    await screen.findByRole('alert')
    expect(screen.queryByText('Project link')).toBeNull()
    expect(screen.queryByLabelText('Project')).toBeNull()
  } finally {
    history.replaceState(null, '', location.pathname)
  }
})

test('a shared URL cannot select a hidden project or display a foreign response', async () => {
  history.replaceState(null, '', '#project/' + sharedId)
  try {
    const request = projectSession(shared, false)
    await screen.findByText('This project is unavailable to your account.')
    expect(request).toHaveBeenCalledTimes(3)
    cleanup()
    projectSession({ ...shared, companyId: userId })
    await screen.findByRole('alert')
    expect(screen.queryByText('Project link')).toBeNull()
    expect(screen.queryByText('Site · Zone A')).toBeNull()
  } finally {
    history.replaceState(null, '', location.pathname)
  }
})

test('live vehicle returns are opt-in, project scoped and cleared when the date changes', async () => {
  const request = vi.fn(async (url: URL, options: RequestInit) => {
    expect(new Headers(options.headers).get('X-Session-Token')).toBe(session.sessionToken)
    if (url.pathname.endsWith('/dropdowns/me'))
      return Response.json({
        companyId: business.companyId,
        projects: [{ id: sharedId, code: 'OPS', name: 'Shared site' }],
      })
    if (url.pathname.endsWith('/projects/' + sharedId)) return Response.json(shared)
    if (url.pathname.endsWith('/vehicles/project-ledger/' + sharedId + '/vehicles/through/2026-04-30'))
      return Response.json([
        {
          vehicle: sharedId,
          registration: 'Test asset',
          cost: 25,
          sales: 100,
          external_profit: 75,
          internal_recovery: 0,
          disposal_gain: 0,
          net_return: 75,
          return_percent: null,
        },
      ])
    throw Error('Unexpected request')
  })
  vi.stubGlobal('fetch', request)
  render(
    <ProjectPicker
      base="https://example.invalid/api/v1"
      identity={session}
      member={{ ...business, companyAdmin: true }}
    />,
  )
  fireEvent.click(screen.getByText('Open company projects'))
  fireEvent.change(await screen.findByLabelText('Project'), { target: { value: sharedId } })
  const through = await screen.findByLabelText('Through date')
  fireEvent.change(through, { target: { value: '2026-04-30' } })
  expect(request.mock.calls.some(([url]) => url.pathname.includes('/project-ledger/'))).toBe(false)
  fireEvent.click(screen.getByText('Load vehicle returns'))
  expect(await screen.findByText('Test asset')).toBeTruthy()
  expect(screen.getByText('—')).toBeTruthy()
  fireEvent.change(through, { target: { value: '2026-04-29' } })
  expect(screen.queryByText('Test asset')).toBeNull()
  fireEvent.click(screen.getByText('Load vehicle returns'))
  expect((await screen.findByRole('alert')).textContent).toContain('Could not load vehicle returns')
})

test('project assurance uses scoped reports and a stable retry key', async () => {
  window.history.replaceState(null, '', window.location.pathname)
  const request = vi.fn(async (url: URL, options: RequestInit) => {
    if (url.pathname.endsWith('/dropdowns/me'))
      return Response.json({
        companyId: business.companyId,
        projects: [{ id: sharedId, code: 'OPS', name: 'Shared site' }],
      })
    if (url.pathname.endsWith('/projects/' + sharedId)) return Response.json(shared)
    if (url.pathname.endsWith('/entries')) {
      expect(new Headers(options.headers).get('Idempotency-Key')).toBeTruthy()
      return Response.json({ id: sharedId })
    }
    expect(url.searchParams.get('month')).toBe('2026-04')
    expect(url.pathname).toContain('/vehicles/insights/' + sharedId + '/')
    return Response.json({ filter: { project: sharedId }, rows: [] })
  })
  vi.stubGlobal('fetch', request)
  render(
    <ProjectPicker
      base="https://example.invalid/api/v1"
      identity={session}
      member={{ ...business, companyAdmin: true }}
    />,
  )
  fireEvent.click(screen.getByText('Open company projects'))
  fireEvent.change(await screen.findByLabelText('Project'), { target: { value: sharedId } })
  fireEvent.click(await screen.findByText('Routes and assurance'))
  fireEvent.change(screen.getByLabelText('Reporting month'), { target: { value: '2026-04' } })
  fireEvent.click(screen.getByText('Load project reports'))
  expect(await screen.findByText('Cases opened this month (0)')).toBeTruthy()
  fireEvent.click(screen.getByText('Register case'))
  for (const [field, value] of Object.entries({
    'Event date': '2026-04-01',
    'Case reference': 'DR01',
    'Control or follow-up': 'Verify',
    'Review in days': '5',
    Reason: 'Test',
  }))
    fireEvent.change(screen.getByLabelText(field), { target: { value } })
  request.mockRejectedValueOnce(new Error('Response lost'))
  fireEvent.click(screen.getByText('Record case'))
  fireEvent.click(await screen.findByText('Retry submission'))
  expect(await screen.findByText(/Saved. Load/)).toBeTruthy()
  const keys = request.mock.calls
    .slice(-2)
    .map(([, options]) => new Headers(options.headers).get('Idempotency-Key'))
  expect(keys[0]).toBeTruthy()
  expect(keys[1]).toEqual(keys[0])
})
