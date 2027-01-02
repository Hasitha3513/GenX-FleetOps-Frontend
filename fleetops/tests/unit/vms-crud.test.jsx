// @vitest-environment jsdom
import { afterEach, test, vi, expect } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import CrudEntityPage from '../../../src/pages/organization/shared/CrudEntityPage'

vi.mock('../../../src/app/AuthContext', () => ({ useAuth: () => ({ token: 'test' }) }))
vi.mock('../../../src/app/ThemeContext', () => ({ useThemeMode: () => ({ mode: 'light' }) }))
afterEach(cleanup)

function mount(changes = {}) {
  const props = {
    title: 'Vehicles',
    idKey: 'id',
    columns: [{ key: 'name', label: 'Name' }],
    formFields: [
      { key: 'name', label: 'Name', required: true },
      { key: 'notes', label: 'Notes' },
      { key: 'count', label: 'Count', type: 'number', required: true, integer: true },
      { key: 'extra', label: 'Extra', required: true, hiddenByForm: () => true },
    ],
    filterFields: [{ key: 'query', label: 'Query' }],
    defaultFilters: { query: '' },
    emptyForm: { name: '', notes: '', count: 0 },
    normalizePayload: (form) => form,
    listFetcher: vi.fn(async () => []),
    createFetcher: vi.fn(async () => ({})),
    ...changes,
  }
  render(<CrudEntityPage {...props} />)
  return props
}

const click = (name) => fireEvent.click(screen.getByRole('button', { name }))
const draft = () => within(screen.getByRole('dialog'))
const change = (name, value) => fireEvent.change(draft().getByLabelText(name), { target: { value } })

test('newer lookup and manual edits survive out-of-order responses', async () => {
  const work = {}
  const { createFetcher } = mount({
    onFormFieldChange: (next, key, value) =>
      key === 'name'
        ? new Promise((resolve) => {
            work[value] = () => resolve({ ...next, notes: value, count: value.length })
          })
        : next,
  })
  click('New Vehicle')
  change(/^Name/, 'A')
  change(/^Name/, 'AB')
  change('Notes', 'manual')
  expect(draft().getByRole('button', { name: 'Create' }).disabled).toBe(true)
  await act(async () => work.AB())
  await act(async () => work.A())
  click('Create')
  await waitFor(() =>
    expect(createFetcher).toHaveBeenCalledWith('test', { name: 'AB', notes: 'manual', count: 2 }),
  )
})

test('a cancelled draft cannot populate a new dialog and zero is a valid required value', async () => {
  let finish
  const { createFetcher } = mount({
    onFormFieldChange: (next, key, value) =>
      value === 'old'
        ? new Promise((resolve) => {
            finish = () => resolve({ ...next, notes: 'obsolete' })
          })
        : next,
  })
  click('New Vehicle')
  change(/^Name/, 'old')
  click('Cancel')
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  click('New Vehicle')
  change(/^Name/, 'fresh')
  await act(async () => finish())
  click('Create')
  await waitFor(() =>
    expect(createFetcher).toHaveBeenCalledWith('test', { name: 'fresh', notes: '', count: 0 }),
  )
})

test('late details cannot replace the new draft and a missing ID cannot start editing', async () => {
  let finish
  const getByIdFetcher = vi.fn(
    () =>
      new Promise((resolve) => {
        finish = resolve
      }),
  )
  mount({
    listFetcher: async () => [
      { id: '', name: 'Missing' },
      { id: 1, name: 'First' },
    ],
    getByIdFetcher,
  })
  fireEvent.click(await screen.findByText('Missing'))
  expect(screen.getByRole('alert').textContent).toContain('Missing record ID')
  expect(getByIdFetcher).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText('First'))
  click('New Vehicle')
  change(/^Name/, 'Draft')
  await act(async () => finish({ id: 1, name: 'First' }))
  expect(draft().getByLabelText(/^Name/).value).toBe('Draft')
})

test('search and refresh pass the active filter object, including company scope', async () => {
  const { listFetcher } = mount({ prefillFilters: { companyId: 'c1' } })
  await waitFor(() => expect(listFetcher).toHaveBeenCalledWith('test', { companyId: 'c1', query: '' }))
  fireEvent.change(screen.getByLabelText('Query'), { target: { value: 'bus' } })
  for (const name of ['Search', 'Refresh']) {
    await waitFor(() => expect(screen.getByRole('button', { name }).disabled).toBe(false))
    click(name)
    expect(listFetcher).toHaveBeenLastCalledWith('test', { companyId: 'c1', query: 'bus' })
  }
  expect(listFetcher).toHaveBeenCalledTimes(3)
})

test('integer fields reject silent truncation before normalization', async () => {
  const { createFetcher } = mount()
  click('New Vehicle')
  change(/^Name/, 'Sample')
  change(/^Count/, '2.5')
  click('Create')
  expect(draft().getByRole('alert').textContent).toContain('Count must be a whole number')
  expect(createFetcher).not.toHaveBeenCalled()
  change(/^Count/, '2')
  click('Create')
  await waitFor(() => expect(createFetcher).toHaveBeenCalledTimes(1))
})
