import { test, expect, vi } from 'vitest'
import { fireEvent, screen, render, waitFor } from '@testing-library/react'
import { initial } from '../../src/features/saas/model'
import Billing from '../../src/features/saas/Billing'
test('Live quote, saved invoice and company switch reset', async () => {
  const data = initial(),
    [c, b] = data.companies
  const save = vi.fn((_, fn) => fn(c, data))
  const view = render(<Billing.view {...{ data, c, platform: true, save }} />)
  fireEvent.click(screen.getByText('Monthly seats and add-ons'))
  for (const [k, value] of Object.entries({
    month: '2028-02',
    full: '10',
    extra: '2',
    active: '15',
    rate: '1000',
    addon: '1500',
  }))
    fireEvent.change(document.querySelector('[name="' + k + '"]'), { target: { value } })
  expect(screen.getByText('Invoice LKR 12,534.48')).toBeTruthy()
  fireEvent.click(screen.getByText('Issue seat invoice'))
  await waitFor(() => expect(c.items[0].total).toBe('12534.48'))
  view.rerender(<Billing.view {...{ data, c: b, platform: true, save }} />)
  expect(document.querySelector('[name=rate]').value).toBe('')
  expect(screen.queryByText('Invoice LKR 12,534.48')).toBeNull()
})
