import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type FormEvent,
} from 'react'
import { ChevronDown, X, Inbox, Search, ChevronLeft, ChevronRight, Download } from 'lucide-react'
import { get, type Vehicle, type Db } from '../domain'

export type Popup = { name: string; id?: string; sub?: string }
import { canAct } from '../enterprise/access'
export type Commit = (
  fn: ((db: Db) => void) | Db,
  message: string,
  intent?: 'post' | 'approve',
) => Promise<boolean>
export const Ctx = createContext<{
  garage?: boolean
  db: Db
  actor: import('../enterprise/access').Actor
  open: (name: string, id?: string, sub?: string) => void
  close: () => void
  saving?: boolean
  save: Commit
  go: (page: string, id?: string) => void
  error: string
  setError: (s: string) => void
  reset: (demo: boolean) => void
}>(null!)
export const useApp = () => useContext(Ctx)
export const num = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 })
export const short = (v: number) =>
  Math.abs(v) >= 1e6 ? num(v / 1e6) + 'M' : Math.abs(v) >= 1000 ? num(v / 1000) + 'K' : num(v)
export const cash = (v: number) => 'Rs. ' + num(v)
export const pct = (v: number | null) => (v === null ? '—' : num(v) + '%')
export const hit = (q: string, ...str: string[]) =>
  str.join(' ').toLocaleLowerCase().includes(q.trim().toLocaleLowerCase())
import { tr } from '../enterprise/lang'
import { safeCell } from '../enterprise/reporting'
export function csv(file: string, rows: (string | number | undefined)[][]) {
  const data = rows
    .map((row) =>
      row
        .map((x) => {
          let v = safeCell(x)
          if (typeof x === 'string' && /^\s*[=+@-]/.test(v)) v = "'" + v
          return '"' + v.replaceAll('"', '""') + '"'
        })
        .join(','),
    )
    .join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['\ufeff' + data], { type: 'text/csv;charset=utf-8' }))
  a.download = file + '.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 500)
}
export function Export({
  onClick,
  label = 'Export CSV',
  compact = false,
}: {
  onClick: () => void
  label?: string
  compact?: boolean
}) {
  const { actor, db } = useApp()
  if (!canAct(actor, db, 'export')) return <span className="muted">Export restricted</span>
  return (
    <button className="outline" aria-label={label} title={label} onClick={onClick}>
      <Download />
      {!compact && label}
    </button>
  )
}
export function Pill({ s }: { s: string }) {
  return (
    <span className={'pill ' + s.replaceAll(' ', '-')}>
      <i />
      {s}
    </span>
  )
}
export function Machine({ v }: { v: Vehicle }) {
  return (
    <img
      className="vehicle"
      src={'/fleetops/machine-' + v.img + (v.img === 9 ? '.svg' : '.webp')}
      alt=""
    />
  )
}
export function VehicleName({ id }: { id: string }) {
  const { db, go, garage } = useApp(),
    v = get(db.vehicles, id)
  if (garage)
    return (
      <strong>
        {v.assetLabel} · {v.model}
      </strong>
    )
  return (
    <button className="link name" onClick={() => go('vehicles', id)}>
      <Machine v={v} />
      <span>
        {v.assetLabel!}
        <small>{v.model}</small>
      </span>
    </button>
  )
}
export function SearchBox({ q, set, hint }: { q: string; set: (s: string) => void; hint: string }) {
  return (
    <div className="search">
      <Search />
      <input
        type="search"
        aria-label={hint}
        placeholder={hint}
        value={q}
        onChange={(e) => set(e.target.value)}
      />
    </div>
  )
}
export function Select({
  label,
  children,
  icon,
  ...props
}: { label: string; icon?: ReactNode } & React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className={'select ' + (icon ? 'hasIcon' : '')}>
      {icon}
      <select aria-label={label} {...props}>
        {children}
      </select>
      <ChevronDown size={15} />
    </span>
  )
}
export function Options({ rows }: { rows: { id: string; name: string }[] }) {
  return rows.map((x) => (
    <option key={x.id} value={x.id}>
      {x.name}
    </option>
  ))
}
export function VehicleOptions({ list }: { list: Vehicle[] }) {
  return list.map((v) => (
    <option key={v.id} value={v.id}>
      {v.assetLabel!} • {v.model}
    </option>
  ))
}
export function Field({
  label,
  children,
  full = false,
}: {
  label: string
  children: ReactNode
  full?: boolean
}) {
  return (
    <label className={full ? 'full' : ''}>
      {label}
      {children}
    </label>
  )
}
export function Input({
  label,
  full = false,
  ...props
}: { label: string; full?: boolean } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <Field label={label} full={full}>
      <input
        required
        maxLength={90}
        {...(props.type === 'number' ? { min: 0, step: 0.01, max: 1e9 } : {})}
        {...props}
      />
    </Field>
  )
}
export function Heading({
  title,
  sub,
  children,
}: {
  title: string
  sub?: string
  children?: ReactNode
}) {
  return (
    <div className="heading">
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      <div className="actions">{children}</div>
    </div>
  )
}
export function CardHead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="cardhead">
      <h2>{title}</h2>
      <div className="actions">{children}</div>
    </div>
  )
}
export function Metrics({ items }: { items: [string, ReactNode][] }) {
  return (
    <div className="metrics">
      {items.map(([key, val]) => (
        <div key={key} className="card">
          <span>{key}</span>
          <strong>{val}</strong>
        </div>
      ))}
    </div>
  )
}
export function Table<T>({
  heads,
  list,
  row,
  empty = 'No matching records',
  limit = 12,
}: {
  heads: string[]
  list: T[]
  row: (v: T, i: number) => ReactNode
  empty?: string
  limit?: number
}) {
  const [size, resize] = useState(limit),
    [dense, compact] = useState(false)
  const [page, set] = useState(0),
    pages = Math.ceil(list.length / size),
    p = Math.max(0, Math.min(page, pages - 1))
  useEffect(() => set(0), [list.length])
  return (
    <>
      <div
        className={dense ? 'overflow isDense' : 'overflow'}
        tabIndex={0}
        role="region"
        aria-label={heads.filter(Boolean).slice(0, 2).join(' · ') || 'Records'}
      >
        <table>
          <thead>
            <tr>
              {heads.map((h, i) => (
                <th scope="col" key={i}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>{list.slice(p * size, p * size + size).map(row)}</tbody>
        </table>
      </div>
      {!list.length ? (
        <div className="empty" role="status">
          <Inbox />
          {empty}
        </div>
      ) : (
        list.length > limit && (
          <div className="pager" role="group" aria-label="Table pagination">
            <span>
              {p * size + 1}–{Math.min(list.length, (p + 1) * size)} of {num(list.length)}
            </span>
            <label>
              Rows
              <select
                aria-label="Rows per page"
                value={size}
                onChange={(e) => {
                  resize(+e.target.value)
                  set(0)
                }}
              >
                {Array.from(new Set([limit, 25, 50, 100]))
                  .sort((a, b) => a - b)
                  .map((n) => (
                    <option key={n}>{n}</option>
                  ))}
              </select>
            </label>
            <button className="outline" aria-pressed={dense} onClick={() => compact(!dense)}>
              Compact
            </button>
            <button
              className="outline"
              disabled={p === 0}
              aria-label="Previous page"
              onClick={() => set(p - 1)}
            >
              <ChevronLeft />
            </button>
            <button
              className="outline"
              disabled={p === pages - 1}
              aria-label="Next page"
              onClick={() => set(p + 1)}
            >
              <ChevronRight />
            </button>
          </div>
        )
      )}
    </>
  )
}
export function Modal({ title, children }: { title: string; children: ReactNode }) {
  const { close, error, saving } = useApp(),
    ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={(event) => (saving ? event.preventDefault() : close())}
      onClick={(e) => {
        if (!saving && e.target === e.currentTarget) close()
      }}
    >
      {saving && <p role="status">Saving…</p>}
      <section inert={saving}>
        <div className="cardhead">
          <h2>{title}</h2>
          <button className="icon" aria-label={tr('Close')} onClick={close}>
            <X />
          </button>
        </div>
        {children}
        {error && (
          <div className="error" role="alert">
            {tr(error)}
          </div>
        )}
      </section>
    </dialog>
  )
}
export function Form({
  title,
  submit,
  children,
  button = 'Save changes',
}: {
  title: string
  submit: (s: Record<string, string>) => void
  children: ReactNode
  button?: string
}) {
  const { close, setError } = useApp()
  function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = e.currentTarget
    if (
      Array.from(f.querySelectorAll('input[required]')).some(
        (x) => !(x as HTMLInputElement).value.trim(),
      )
    )
      return setError('Please fill out the required fields.')
    submit(Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, String(v).trim()])))
  }
  return (
    <Modal title={title}>
      <form onSubmit={send}>
        <div className="fields">{children}</div>
        <div className="footer">
          <button type="button" className="outline" onClick={close}>
            {tr('Cancel')}
          </button>
          <button className="primary">{button}</button>
        </div>
      </form>
    </Modal>
  )
}
