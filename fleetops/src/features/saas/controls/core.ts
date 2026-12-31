import {
  check,
  today,
  provisioned,
  effective,
  type Company,
  type Platform,
  type Fields,
} from '../model.ts'
import { grants } from '../policy.ts'
import type { Db } from '../../../domain.ts'
export { check, today }
export type F = Fields
export type State = {
  c: Company
  data: Platform
  login: string
  db?: Db
  rows: (code: string) => F[]
  one: (code: string, ref: string) => F
}
export type Spec = { schema: string; run: (v: F, s: State) => string; apply?: (v: F, s: State) => void }
export type Control = Spec & { id: string; group: string; name: string; rule: string }
export const spec = (schema: string, run: Spec['run'], apply?: Spec['apply']): Spec => ({
  schema,
  run,
  apply,
})
export const identity = (value: string) => value.trim().toUpperCase()
export const fmt = (n: number) =>
  (n / 100).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export function money(x: string) {
  check(/^\d{1,10}(\.\d\d?)?$/.test(x), 'Use a non-negative amount with up to two decimals.')
  return Math.round(Number(x) * 100)
}
export function active(c: Company, login: string) {
  const m = c.members.find((m) => m.login === login)
  check(
    m?.active && provisioned(m) && (!m.until || m.until >= today()) && !m.adminLogin?.temporary,
    'Active member required.',
  )
  return m
}
export function canUse(data: Platform, c: Company, login: string, id: string, action = 'view') {
  const code = id.slice(0, 3)
  if (!data.companies.includes(c)) return false
  if (login === 'platform') return code === 'M01'
  try {
    const m = active(c, login)
    if (m.project || !['Active', 'Trial', 'Grace', 'Read only'].includes(effective(c))) return false
    const g = grants(data, c, m)
    if (action !== 'view' && !g.actions.includes(action)) return false
    const page: Record<string, string> = {
      M08: 'finance',
      M09: 'finance',
      M10: 'finance',
      M16: 'hr',
      M22: 'inventory',
      M24: 'runs',
      M25: 'maintenance',
    }
    if (page[code])
      return (
        g.pages.includes(page[code]) &&
        [
          'Administrator',
          'Accountant',
          'Storekeeper',
          'Supervisor',
          'HR Manager',
          'Technician',
          'Dispatcher',
        ].includes(m.role)
      )
    if (code === 'M04') return m.role === 'Administrator' || m.role === 'Supervisor'
    return (
      m.role === 'Administrator' ||
      (m.role === 'Supervisor' && ['M31', 'M02', 'M33'].includes(code) && action !== 'post')
    )
  } catch {
    return false
  }
}
export function fields(schema: string) {
  return schema.split(' ').map((token) => {
    const [key, type = 'text'] = token.split(':')
    return { key: key.replace('?', ''), optional: key.endsWith('?'), type }
  })
}
export const ledger = (c: Company) => c.items.filter((x) => x.kind === 'Control')
export function state(c: Company, data: Platform, login: string, db?: Db): State {
  const rows = (code: string) =>
    ledger(c)
      .filter((x) => x.code === code && x.status === 'Approved')
      .map(
        (x) =>
          ({
            ...JSON.parse(x.payload),
            ref: x.ref,
            by: x.by,
            reviewedBy: x.reviewer,
            submittedOn: x.date,
          }) as F,
      )
  return {
    c,
    data,
    login,
    db,
    rows,
    one: (code, ref) => {
      const row = rows(code).find((x) => x.ref === ref)
      check(row, 'Select an approved ' + code + ' reference.')
      return row
    },
  }
}
export function evaluate(def: Control, input: F, s: State) {
  const v: F = {}
  for (const { key, type, optional } of fields(def.schema)) {
    const val = (input[key] || '').trim()
    if (key === 'month') check(/^\d{4}-(0[1-9]|1[012])$/.test(val), 'Use YYYY-MM.')
    if (!val && optional) {
      v[key] = ''
      continue
    }
    check(val && val.length <= (type === 'lines' ? 12000 : 180), 'Check ' + key + '.')
    if (type === 'date')
      check(
        /^\d{4}-\d\d-\d\d$/.test(val) &&
          Number.isFinite(Date.parse(val)) &&
          new Date(val).toISOString().slice(0, 10) === val,
        'Invalid date',
      )
    if (type === 'amount') money(val)
    if (type === 'int') check(/^\d{1,9}$/.test(val), 'Enter whole units.')
    if (type === 'member') active(s.c, val)
    if (type === 'part')
      check(
        s.db?.parts.some((p) => p.id === val),
        'Choose a registered part.',
      )
    if (type === 'store')
      check(
        s.db?.stores.some((p) => p.id === val),
        'Choose a project store.',
      )
    if (type === 'plant')
      check(
        s.db?.vehicles.some((x) => x.id === val),
        'Choose a registered plant.',
      )
    if (type === 'driver')
      check(
        s.db?.drivers.some((x) => x.id === val),
        'Choose a registered driver.',
      )
    if (type === 'employee')
      check(
        s.db?.hr?.people.some((x) => x.id === val && x.status === 'Active'),
        'Choose an active employee.',
      )
    if (type.includes('|')) check(type.split('|').includes(val), 'Use a listed option.')
    if (/^M[0-9]/.test(type)) s.one(type, val)
    v[key] = val
  }
  if (v.start && v.end) check(v.start <= v.end, 'Invalid date range.')
  return { v, result: def.run(v, s) }
}
export function submit(def: Control, values: F, s: State) {
  const { c, data, login } = s
  check(canUse(data, c, login, def.id, 'post'), 'No posting permission.')
  const ref = values.ref.trim().toUpperCase()
  check(/^[A-Z0-9][A-Z0-9._/-]{0,48}$/.test(ref), 'Use a reference of 1–49 letters, digits or . _ / -')
  const prev = ledger(c).filter((x) => x.code === def.id && x.ref === ref)
  check(
    !prev.length || (prev[0].status === 'Returned' && prev[0].by === login),
    'Duplicate or stale reference.',
  )
  const { v, result } = evaluate(def, values, s)
  c.items.unshift({
    kind: 'Control',
    code: def.id,
    ref,
    status: 'Pending',
    rev: String(prev.length + 1),
    id: crypto.randomUUID(),
    date: today(),
    by: login,
    payload: JSON.stringify(v),
    result,
  })
}
export function review(def: Control, id: string, approve: boolean, reason: string, s: State) {
  const { c, data, login } = s
  const x = ledger(c).find((t) => t.id === id && t.code === def.id)
  check(
    x && x.status === 'Pending' && x.by !== login && canUse(data, c, login, x.code, 'approve'),
    'Independent current reviewer required.',
  )
  check(reason.trim() && reason.length <= 200, 'Enter the review reason.')
  if (approve) {
    check(canUse(data, c, x.by, x.code, 'post'), 'Maker no longer authorized.')
    const { v, result } = evaluate(def, JSON.parse(x.payload), { ...s, login: x.by })
    check(result === x.result, 'Record changed. Return for revision.')
    def.apply?.(v, s)
  }
  Object.assign(x, {
    status: approve ? 'Approved' : 'Returned',
    reason: reason.trim(),
    reviewer: login,
    reviewed: today(),
  })
}
export function noCycle(rows: F[], a: string, b: string, from: string, to: string) {
  const seen = new Set([from])
  let pending = [to]
  while (pending.length) {
    const id = pending.pop()!
    check(id !== from, 'Circular relationship.')
    if (!seen.has(id)) {
      seen.add(id)
      pending.push(...rows.filter((x) => x[a] === id).map((x) => x[b]))
    }
  }
}
