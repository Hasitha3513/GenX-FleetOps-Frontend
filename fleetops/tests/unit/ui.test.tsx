import { afterEach, expect, test } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { Table, Input } from '../../src/components/ui'
import { demo } from '../../src/seed'
import { newProject, createProject } from '../../src/features/projects/project'
import { load, persist, dbKey } from '../../src/services/storage/workspace'
afterEach(() => {
  cleanup()
  localStorage.clear()
})
test('table paging and empty status remain accessible', () => {
  const row = (n: number) => (
    <tr key={n}>
      <td>{n}</td>
    </tr>
  )
  const view = render(<Table heads={['Capacity']} list={[1, 2]} row={row} limit={1} />)
  expect(screen.getByRole('columnheader').getAttribute('scope')).toBe('col')
  fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
  expect(screen.getByRole('cell').textContent).toBe('2')
  view.rerender(<Table heads={['Capacity']} list={[]} row={row} />)
  expect(screen.getByRole('status').textContent).toMatch(/No matching/)
})
test('numeric control is labelled with native range constraints', () => {
  render(<Input label="Tank" type="number" min={1} />)
  const field = screen.getByRole('spinbutton', { name: 'Tank' }) as HTMLInputElement
  fireEvent.change(field, { target: { value: '0' } })
  expect(field.validity.rangeUnderflow).toBe(true)
})
test('project creation rejects duplicate and invalid inputs', () => {
  const db = demo(),
    fields = { name: ' West ', site: 'Colombo', cap: 150 }
  createProject(db, 'new', fields)
  expect(db.projects.at(-1)).toMatchObject({ name: 'West', level: 0 })
  expect(() => createProject(db, 'other', { ...fields, name: 'WEST' })).toThrow(/already exists/)
  for (const cap of [-1, 0, Infinity, NaN])
    expect(newProject.safeParse({ ...fields, cap }).success).toBe(false)
})
test('corrupt and stale workspaces cannot be overwritten', () => {
  localStorage.setItem(dbKey, '{')
  const blank = load()
  expect(blank.projects.length).toBe(0)
  expect(() => persist(blank)).toThrow(/unavailable/)
  expect(localStorage.getItem(dbKey)).toBe('{')
  localStorage.removeItem(dbKey)
  const db = load()
  localStorage.setItem(dbKey, 'changed')
  expect(() => persist(db)).toThrow(/another tab/)
  expect(localStorage.getItem(dbKey)).toBe('changed')
})

test('empty saved bytes and external deletion never trigger demo initialization', () => {
  localStorage.setItem(dbKey, '')
  expect(load().projects).toHaveLength(0)
  expect(localStorage.getItem(dbKey)).toBe('')
  localStorage.removeItem(dbKey)
  const missing = load(false)
  expect(localStorage.getItem(dbKey)).toBeNull()
  expect(() => persist(missing)).toThrow(/unavailable/)
})
