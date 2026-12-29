import { registered } from './plants.ts'
import { openSignals } from './reporting.ts'
import { openForEntry } from './periods.ts'
import { day, get, type Db } from '../domain.ts'
import { can, canAct, scoped, ensure, entry, record, records, type Actor, type Entry } from './access.ts'
export type Event = (db: Db, e: Entry, a: Actor) => void
export type Sheet = { title: string; columns: string; rows: (number | string)[][] }
export type Feature = {
  key: string
  title: string
  area: string
  fields: string
  help: string
  submit?: Event
  steps?: string[]
  next?: Event
  analysis?: (db: Db) => Sheet[]
}
export function feature(
  area: string,
  key: string,
  title: string,
  help: string,
  fields: string,
  submit?: Event,
  flow = '',
  next?: Event,
  analysis?: Feature['analysis'],
): Feature {
  return {
    area,
    key,
    title,
    help,
    fields,
    submit,
    steps: flow ? flow.split('>') : undefined,
    next,
    analysis,
  }
}
export const specs = (f: Feature) =>
  f.fields
    .split(' ')
    .filter(Boolean)
    .map((s) => {
      const [key, kind = 'text', label] = s.replace('?', '').split(':')
      const title =
        label?.replaceAll('_', ' ') ||
        key[0].toUpperCase() + key.slice(1).replace(/[A-Z]/g, (m) => ' ' + m.toLowerCase())
      return { key, kind, label: title, required: !s.includes('?') }
    })
export function choices(d: Db, kind: string): [string, string][] | null {
  if (kind.includes('|')) return kind.split('|').map((x) => [x, x.replaceAll('_', ' ')])
  if (kind === '@exportLine')
    return records(d, 'exportLine')
      .filter((x) => x.state !== 'Accepted')
      .map((x) => [x.id, [x.ref, x.unit, x.value, x.state, x.id.slice(0, 6)].join(' · ')])
  if (kind === '@delivery')
    return records(d, 'delivery')
      .filter((x) => !['Delivered', 'Escalated'].includes(x.state))
      .map((x) => [x.id, [x.report, x.recipient, x.due, x.state].join(' · ')])
  if (kind.startsWith('@'))
    return records(d, kind.slice(1))
      .filter((x) => x.state !== 'Superseded')
      .map((x) => [x.id, caption(d, x)])
  if (kind === 'signal')
    return openSignals(d).map((x) => [x.id, [x.name, x.when, x.reason, x.id.slice(0, 6)].join(' · ')])
  if (kind === 'staff') return (d.office?.accounts ?? []).map((x) => [x.id, x.name + ' · ' + x.role])
  if (kind === 'run')
    return d.runs.map((x) => [
      x.id,
      [day(x.start), get(d.vehicles, x.vehicle)?.assetLabel!, x.state, x.from].join(' · '),
    ])
  if (kind === 'job')
    return d.jobs.map((x) => [
      x.id,
      x.title + ' · ' + get(d.vehicles, x.vehicle)?.assetLabel! + ' · ' + x.status,
    ])
  if (kind === 'issue')
    return d.moves
      .filter((x) => x.action === 'Issue')
      .map((x) => [
        x.id,
        x.day +
          ' · ' +
          get(d.parts, x.part)?.name +
          ' × ' +
          x.qty +
          ' · ' +
          get(d.vehicles, x.vehicle)?.assetLabel!,
      ])
  if (kind === 'fuel')
    return d.fuel
      .filter((x) => x.vehicle)
      .map((x) => [
        x.id,
        [x.day, get(d.vehicles, x.vehicle)?.assetLabel!, x.qty + ' L', x.source].join(' · '),
      ])
  if (kind === 'vehicle') return d.vehicles.map((x) => [x.id, x.assetLabel! + ' · ' + x.model])
  const list = {
    project: d.projects,
    driver: d.drivers.filter((x) => !x.disabled),
    owner: d.owners,
    store: d.stores,
    part: d.parts,
  }[kind]
  return list ? list.map((x) => [x.id, x.name]) : null
}
export function caption(d: Db, x: Entry) {
  return [
    x.ref || x.title || x.name || x.supplier || x.serial || x.date,
    get(d.vehicles, x.vehicle)?.assetLabel! ||
      get(d.parts, x.part)?.name ||
      get(d.projects, x.project)?.name,
    x.state,
    x.id.slice(0, 5),
  ]
    .filter(Boolean)
    .join(' · ')
}
export const total = (xs: Entry[], key: string) => xs.reduce((n, x) => n + (Number(x[key]) || 0), 0)
export const unique = (xs: Entry[], e: Entry, key = 'ref') =>
  ensure(
    !xs.some((x) => x.id !== e.id && x[key]?.toLowerCase() === e[key]?.toLowerCase()),
    'Duplicate ' + key,
  )
export const sheet = (title: string, columns: string, rows: Sheet['rows']): Sheet => ({
  title,
  columns,
  rows,
})
function permit(d: Db, f: Feature, a: Actor, e: Entry) {
  ensure(
    can(a, d, f.area) || (f.key === 'inspection' && a.role === 'Driver' && can(a, d, 'field')),
    'Permission denied',
  )
  if (a.project) {
    const project = e.project || (f.area === 'supply' && get(d.stores, e.store)?.project)
    ensure(project === a.project, 'Choose a record from your site')
    if (f.area === 'supply')
      for (const id of [e.store, e.kind === 'shipment' && e.target].filter(Boolean))
        ensure(
          d.stores.some((s) => s.id === id && s.project === a.project),
          'Store outside the assigned site',
        )
  }
  if (a.role === 'Driver') ensure(!e.driver || e.driver === a.person, 'Not your driver record')
  if (a.role === 'Owner') ensure(e.owner === a.person, 'Outside owner account')
}
export function post(d: Db, f: Feature, values: Record<string, string>, a: Actor) {
  ensure(
    can(a, d, f.area) || (f.key === 'inspection' && a.role === 'Driver' && can(a, d, 'field')),
    'Permission denied',
  )
  ensure(canAct(a, d, 'post'), 'Posting permission denied')
  const view = a.project || f.key === 'event' ? scoped(d, a) : d
  if (['shipment', 'tankMove'].includes(f.key))
    ensure(!values.received, 'Only the receiver enters measured quantity')
  const data: Record<string, string> = {}
  for (const { key, kind, required, label } of specs(f)) {
    const v = values[key]?.trim() || ''
    ensure(!required || v, 'Enter ' + label)
    if (!v) continue
    if (kind === 'vehicle') registered(d, get(d.vehicles, v))
    const opts = choices(view, kind)
    if (opts)
      ensure(
        opts.some(([id]) => id === v),
        'Invalid ' + label,
      )
    if (['num', 'positive', 'int', 'decimal'].includes(kind))
      ensure(
        Number.isFinite(+v) &&
          Math.abs(+v) <= 1e10 &&
          (kind === 'decimal' || +v >= 0) &&
          (kind !== 'int' || Number.isInteger(+v)) &&
          (kind !== 'positive' || +v > 0),
        'Check ' + label,
      )
    if (kind === 'date') ensure(/^\d{4}-\d\d-\d\d$/.test(v) && day(v) === v, 'Invalid date')
    data[key] = v
  }
  const prev = specs(f)
    .filter((x) => x.kind.startsWith('@'))
    .map((x) => entry(d, data[x.key]))
    .find(Boolean)
  const v = get(d.vehicles, data.vehicle || prev?.vehicle || '')
  const e = record(
    d,
    a,
    f.key,
    {
      ...data,
      project:
        data.project ||
        entry(d, data.source)?.project ||
        get(d.runs, data.run)?.project ||
        (prev?.kind !== 'supplier' && prev?.project) ||
        v?.project ||
        get(d.jobs, data.job)?.project ||
        get(d.stores, data.store)?.project ||
        a.project,
      owner: data.owner || prev?.owner || v?.owner || (a.role === 'Owner' ? a.person : ''),
      driver: data.driver || (a.role === 'Driver' ? a.person : ''),
    },
    f.steps?.[0],
  )
  try {
    permit(d, f, a, e)
    openForEntry(d, e)
    f.submit?.(d, e, a)
    permit(d, f, a, e)
    return e
  } catch (err) {
    // The UI also discards the draft, so failed submissions never appear in the register.
    if (d.office) d.office.entries = d.office.entries.filter((x) => x.id !== e.id)
    throw err
  }
}
export function advance(
  d: Db,
  f: Feature,
  id: string,
  a: Actor,
  reason: string,
  input: Record<string, string> = {},
) {
  ensure(canAct(a, d, 'approve'), 'Approval permission denied')
  const e = entry(d, id)
  ensure(e && e.kind === f.key, 'Missing record')
  permit(d, f, a, e)
  const i = f.steps?.indexOf(e.state) ?? -1
  const next = f.steps?.[i + 1]
  ensure(i >= 0 && next, 'No further action')
  if (['Approved', 'Released', 'Certified', 'Verified', 'Received', 'Reopened'].includes(next))
    ensure(e.by !== a.id, 'A different authorized user must confirm this step')
  ensure(reason.trim(), 'Enter a reason or evidence')
  openForEntry(d, e)
  const prior = { ...e }
  if (f.key === 'shipment' || f.key === 'tankMove') {
    const qty = input.received?.trim()
    ensure(
      qty && Number.isFinite(+qty) && +qty >= 0 && +qty <= Number(e.sent || e.qty),
      'Enter the actual received quantity up to the sent amount',
    )
    e.received = qty
  }
  if (!e.project && f.area === 'supply' && e.store) e.project = get(d.stores, e.store)?.project || ''
  e.state = next
  e.decision = reason.trim()
  e.reviewer = a.id
  e.changed = day()
  try {
    f.next?.(d, e, a)
    if (['tankMove', 'shipment'].includes(f.key)) {
      const gap = Number((+(e.sent || e.qty) - Number(e.received)).toFixed(3))
      e.loss = e.short = String(gap)
      if (gap > 0)
        record(
          d,
          a,
          'shortage',
          {
            project: e.project,
            ref: e.ref || e.id,
            source: e.id,
            quantity: String(gap),
            unit: e.sent ? 'Litres' : 'Units',
          },
          'Open',
        )
    }
  } catch (error) {
    for (const k of Object.keys(e)) if (!(k in prior)) delete e[k]
    Object.assign(e, prior)
    throw error
  }
}
