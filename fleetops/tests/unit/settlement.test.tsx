import { test, vi, expect } from 'vitest'
import { render, fireEvent, screen, waitFor } from '@testing-library/react'
import { initial, future } from '../../src/features/saas/model'
import Billing from '../../src/features/saas/Billing'
import { balance } from '../../src/features/saas/settlement'

test('platform records a partial bank deposit through the invoice form', async () => {
  const data = initial(),
    c = data.companies[0]
  c.renew = future(20)
  c.items = []
  const save = vi.fn((action, fn) => fn(c, data))
  const panel = <Billing.view {...{ data, c, platform: true, save }} />
  const view = render(panel)
  fireEvent.change(document.querySelector('[name=cycle]'), { target: { value: 'Monthly' } })
  fireEvent.click(screen.getByText('Issue invoice'))
  await waitFor(() => expect(c.items[0]?.kind).toBe('Invoice'))
  const bill = c.items[0]
  view.rerender(<Billing.view {...{ data, c, platform: true, save }} />)
  for (const [k, v] of Object.entries({
    status: 'Bank',
    account: 'test',
    ref: 'REF01',
    amount: '23.45',
  })) {
    fireEvent.change(document.querySelector('[name="' + k + '"]'), { target: { value: v } })
  }
  fireEvent.click(screen.getByText('Record evidence'))
  await waitFor(() => expect(balance(c, bill).applied).toBe(2345))
  expect(bill.status).toBe('Open')
  view.rerender(<Billing.view {...{ data, c, platform: false, save }} />)
  expect(view.container.textContent).toBe('')
})
