import { useState, type ReactNode } from 'react'
import type { Company, Fields, Platform, Member } from './model'
export type Context = {
  data: Platform
  c: Company
  login: string
  member?: Member
  platform: boolean
  go: (page: string, id?: string) => void
  save: (event: string, fn: (company: Company, data: Platform) => void) => void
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
  submit: (v: Fields) => void
  label?: string
  values?: Fields
  children?: ReactNode
}) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        submit(
          Object.fromEntries(
            Array.from(new FormData(e.currentTarget), ([k, v]) => [k, String(v).trim()]),
          ),
        )
      }}
    >
      {Object.keys(fields).length > 0 && <FieldGrid fields={fields} values={values} />}
      {children}
      <button className="saPrimary">{label}</button>
    </form>
  )
}
export function List({ rows, empty = 'No records yet' }: { rows: ReactNode[][]; empty?: string }) {
  return (
    <div className="saList">
      {!rows.length && <p>{empty}</p>}
      {rows.map((row, i) => (
        <div key={i}>
          {row.map((v, j) => (
            <span key={j}>{v}</span>
          ))}
        </div>
      ))}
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
            {(title || key).replace(/\?$/, '')}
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
