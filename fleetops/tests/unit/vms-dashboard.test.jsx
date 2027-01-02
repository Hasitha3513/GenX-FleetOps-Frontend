import { afterEach, expect, test, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import DashboardConfigPage from '../../../src/pages/DashboardConfigPage'
import { dashboardService } from '../../../src/services/dashboardService'

vi.mock('../../../src/app/AuthContext', () => ({ useAuth: () => ({ token: 'test' }) }))
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const widget = { config_id: 0, widget_name: 'Example', is_visible: 'false', company_code: 'A' }
const click = (name) => fireEvent.click(screen.getByRole('button', { name }))

test('dashboard accepts paged rows, handles false and zero, and confirms deletes', async () => {
  vi.spyOn(dashboardService, 'listAll')
    .mockResolvedValueOnce({ content: [widget] })
    .mockResolvedValue([{ ...widget, is_visible: true }])
  const update = vi.spyOn(dashboardService, 'update').mockResolvedValue(null)
  const remove = vi.spyOn(dashboardService, 'remove').mockResolvedValue(null)
  vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  render(<DashboardConfigPage />)
  const toggle = await screen.findByLabelText('Show Example')
  expect(toggle.checked).toBe(false)
  fireEvent.click(toggle)
  expect(update).toHaveBeenCalledWith('test', '0', { is_visible: true, company_code: 'A' })
  await waitFor(() => expect(screen.getByLabelText('Show Example').checked).toBe(true))
  click('Delete widget')
  expect(remove).not.toHaveBeenCalled()
  click('Delete widget')
  await waitFor(() => expect(remove).toHaveBeenCalledWith('test', '0'))
})

test('dashboard prevents duplicate writes and retries only the read after a malformed refresh', async () => {
  const list = vi
    .spyOn(dashboardService, 'listAll')
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce({ content: [null] })
    .mockResolvedValue([widget])
  let finish
  const create = vi.spyOn(dashboardService, 'create').mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve
      }),
  )
  render(<DashboardConfigPage />)
  await screen.findByText('No widgets configured')
  fireEvent.change(screen.getByLabelText('Widget Name'), { target: { value: 'Example' } })
  click('Add Widget')
  click('Add Widget')
  await act(async () => finish(null))
  await screen.findByText('Unexpected widget list.')
  click('Retry loading')
  await screen.findByText('Example')
  expect(list).toHaveBeenCalledTimes(3)
  expect(create).toHaveBeenCalledTimes(1)
})
