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
