import { Inbox, Search, ChevronRight, ChevronLeft } from 'lucide-react'
import { isValidElement, useState, type ReactNode } from 'react'
import type { Company, Fields, Platform, Member } from './model'
export type Context = {
  data: Platform
  c: Company
  login: string
  member?: Member
  platform: boolean
  go: (page: string, id?: string) => void
  save: (event: string, fn: (company: Company, data: Platform) => void, committed?: () => void) => void
  fail: (message: string) => void
}
export type Panel = {
  title: string
  section: string
  scope?: 'platform' | 'owner' | 'all'
  view: (props: Context) => ReactNode
}
export function Grid({ stats }: { stats: [string, ReactNode][] }) {
  return (
    <div className="saMetrics">
      {stats.map(([k, v]) => (
        <article key={k}>
          <small>{k}</small>
          <strong>{v}</strong>
        </article>
      ))}
    </div>
  )
}
export function Form({
  fields,
  submit,
  label = 'Save changes',
  values = {},
  children,
}: {
  fields: Record<string, string | string[]>
  submit: (v: Fields) => void | Promise<void>
  label?: string
  values?: Fields
  children?: ReactNode
}) {
  const [saving, setSaving] = useState(false)
  return (
    <form
      className="saEdit"
      inert={saving}
      onSubmit={async (e) => {
        e.preventDefault()
        if (saving) return
        setSaving(true)
        try {
          await submit(
            Object.fromEntries(
              Array.from(new FormData(e.currentTarget), ([k, v]) => [
                k,
                k === 'temporaryPassword' || k === 'confirmPassword' ? String(v) : String(v).trim(),
              ]),
            ),
          )
        } finally {
          setSaving(false)
        }
      }}
    >
      {Object.keys(fields).length > 0 && <FieldGrid fields={fields} values={values} />}
      {children}
      <button disabled={saving} className="saPrimary">
        {saving ? 'Saving…' : label}
      </button>
    </form>
  )
}
function searchText(cell: ReactNode): string {
  if (isValidElement<{ children?: ReactNode }>(cell)) return searchText(cell.props.children)
  if (Array.isArray(cell)) return cell.map(searchText).join(' ')
  return typeof cell === 'number' || typeof cell === 'string' ? String(cell) : ''
}
export function List({
  rows,
  labels,
  empty = 'No records yet',
}: {
  rows: ReactNode[][]
  labels: string
  empty?: string
}) {
  const titles = labels.split('|')
  const [q, filter] = useState(''),
    [page, set] = useState(0)
  const query = q.trim().toLowerCase()
  const matches = query
    ? rows.filter((r) => r.some((v) => searchText(v).toLowerCase().includes(query)))
    : rows
  const max = Math.max(0, Math.ceil(matches.length / 10) - 1),
    active = Math.min(page, max)
  return (
    <div className="saLedger">
      {rows.length > 3 && (
        <div className="saTableTools">
          <label>
            <Search size={17} />
            <input
              type="search"
              aria-label={'Find by ' + titles[0]}
              placeholder="Search records"
              value={q}
              onChange={(e) => {
                filter(e.target.value)
                set(0)
              }}
            />
          </label>
          <span>
            {matches.length} of {rows.length} records
          </span>
        </div>
      )}
      {matches.length ? (
        <div className="saGridScroll" role="region" aria-label={titles[0] + ' records'} tabIndex={0}>
          <table>
            <thead>
              <tr>
                {titles.map((h) => (
                  <th scope="col" key={h}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {matches.slice(active * 10, active * 10 + 10).map((r, i) => (
                <tr key={i}>
                  {r.map((v, j) => (
                    <td key={j} data-label={titles[j]}>
                      {typeof v === 'string' &&
                      [
                        'Active',
                        'Paid',
                        'Approved',
                        'Enabled',
                        'Disabled',
                        'Suspended',
                        'Archived',
                        'Trial',
                        'Pending',
                        'Open',
                        'Rejected',
                        'Granted',
                        'Closed',
                        'Read only',
                        'Grace',
                      ].includes(v) ? (
                        <span className="suiteTag" data-state={v}>
                          {v}
                        </span>
                      ) : v || v === 0 ? (
                        v
                      ) : (
                        '—'
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="saEmpty">
          <Inbox size={24} />
          {query ? 'No matching records' : empty}
          {query && <button onClick={() => filter('')}>Clear search</button>}
        </div>
      )}
      {max > 0 && (
        <div className="saPager">
          <button aria-label="Previous records" disabled={!active} onClick={() => set(active - 1)}>
            <ChevronLeft size={17} />
          </button>
          {active + 1} / {max + 1}
          <button aria-label="Next records" disabled={active === max} onClick={() => set(active + 1)}>
            <ChevronRight size={17} />
          </button>
        </div>
      )}
    </div>
  )
}
export function Checks({
  items,
  selected,
  name,
}: {
  items: string[]
  selected: string[]
  name: string
}) {
  const [set, update] = useState(selected)
  return (
    <fieldset>
      <legend>{name}</legend>
      {items.map((k) => (
        <label key={k}>
          <input
            type="checkbox"
            checked={set.includes(k)}
            onChange={(e) => update(e.target.checked ? [...set, k] : set.filter((v) => v !== k))}
          />
          {k}
        </label>
      ))}
      <input type="hidden" name={name} value={set.join(',')} />
    </fieldset>
  )
}

export function FieldGrid({
  fields,
  values,
}: {
  fields: Record<string, string | string[]>
  values: Fields
}) {
  return (
    <div className="saFields">
      {Object.entries(fields).map(([spec, type]) => {
        const [key, title] = spec.split('|')
        const required = !spec.endsWith('?')
        const props = { name: key, required, defaultValue: values[key] ?? '' }
        return (
          <label key={key}>
            <span>
              {(title || key).replace(/\?$/, '')}
              {required && (
                <b className="foRequired" aria-hidden="true">
                  {' '}
                  *
                </b>
              )}
            </span>
            {Array.isArray(type) ? (
              <select {...props}>
                <option value="">Choose…</option>
                {type.map((o) => {
                  const [id, text] = o.split('|')
                  return (
                    <option key={id} value={id}>
                      {text || id}
                    </option>
                  )
                })}
              </select>
            ) : (
              <input
                {...props}
                type={type}
                pattern={type === 'text' ? '.*\\S.*' : undefined}
                min={type === 'number' ? 0 : undefined}
                maxLength={250}
              />
            )}
          </label>
        )
      })}
    </div>
  )
}
