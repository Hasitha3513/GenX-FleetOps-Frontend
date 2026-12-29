import { day, get, round, uid, type Db } from '../domain.ts'
import { record, records, ensure, setup, canAct, type Actor } from './access.ts'

export const categories = [
  'Vehicle hire',
  'Spare parts',
  'Tyres',
  'Lubricants',
  'Fuel',
  'Equipment rental',
  'Tool rental',
  'Battery & electrical',
  'Repairs & service',
  'Transport',
  'Construction materials',
  'Insurance',
  'Inspection',
  'Other',
]
export const suppliers = (d: Db) => records(d, 'supplier').filter((x) => x.state !== 'Superseded')
export const hireType = (s: string) =>
  s.split('|').some((x) => ['Vehicle hire', 'Equipment rental', 'Tool rental'].includes(x))
export function syncSuppliers(d: Db) {
  const admin = setup(d).accounts.find((x) => x.role === 'Administrator')!
  for (const o of d.owners) {
    const entry = suppliers(d).find((x) => x.ownerId === o.id)
    if (entry) {
      o.name = entry.name
      o.phone = entry.phone
      o.details = entry.address
      o.disabled = entry.paused === 'yes'
    } else {
      let code = 'HIRE-' + o.id.toUpperCase()
      while (suppliers(d).some((x) => x.ref === code)) code += 'X'
      record(d, admin, 'supplier', {
        ref: code,
        name: o.name,
        phone: o.phone,
        address: o.details,
        ownerId: o.id,
        types: 'Vehicle hire',
        entity: 'Existing supplier',
      })
    }
  }
}
export type Fields = Record<string, string>
export function saveSupplier(d: Db, a: Actor, id: string, s: Fields) {
  ensure(a.role === 'Administrator' && canAct(a, d, 'post'), 'Super Admin only')
  const old = suppliers(d).find((x) => x.id === id)
  ensure(!id || old, 'This profile changed. Reload the register.')
  const ref = s.ref.trim().toUpperCase()
  ensure(
    ref &&
      s.name &&
      s.address &&
      s.phone &&
      s.types &&
      s.types.split('|').every((x) => categories.includes(x)),
    'Complete the supplier details and select at least one type.',
  )
  ensure(
    !suppliers(d).some((x) => x.ref === ref && x.id !== id) && (!old || old.ref === ref),
    'Duplicate or changed supplier code.',
  )
  ensure(
    !old?.ownerId || hireType(s.types),
    'Keep a hire category to retain hire history. Pause the supplier to stop new work.',
  )
  const ownerId = old?.ownerId || (hireType(s.types) ? uid() : '')
  if (old) old.state = 'Superseded'
  const row = record(d, a, 'supplier', { ...s, ref, ownerId, previous: id })
  if (ownerId && !get(d.owners, ownerId))
    d.owners.push({ id: ownerId, name: s.name, details: s.address, phone: s.phone })
  syncSuppliers(d)
  return row
}

export type Employee = Fields & {
  id: string
  name: string
  driver: string
  code: string
  status: string
}
export type HrEntry = Fields & { id: string; kind: string; employee: string; state: string; by: string }
export type HR = { people: Employee[]; entries: HrEntry[] }
export function preparePeople(d: Db) {
  const o = setup(d)
  if (!o.accounts.some((x) => x.role === 'HR Manager' && !x.project))
    o.accounts.push({
      id: 'HR Manager',
      name: 'HR Manager',
      role: 'HR Manager',
      company: 'FleetOps',
      project: '',
      person: '',
    })
  syncSuppliers(d)
  const hr = (d.hr ??= { people: [], entries: [] })
  ensure(Array.isArray(hr.people) && Array.isArray(hr.entries), 'Invalid HR data')
  const ids = new Set<string>(),
    codes = new Set<string>(),
    links = new Set<string>()
  for (const e of hr.people) {
    ensure(
      e.id &&
        e.code &&
        e.name &&
        !ids.has(e.id) &&
        !codes.has(e.code.toUpperCase()) &&
        (!e.driver || !links.has(e.driver)) &&
        (!e.project || get(d.projects, e.project)),
      'Invalid employee identity or assignment.',
    )
    ids.add(e.id)
    codes.add(e.code.toUpperCase())
    links.add(e.driver)
  }
  for (const r of hr.entries)
    ensure(
      r.id && hrKinds.includes(r.kind) && (r.kind === 'Recruitment' || ids.has(r.employee)),
      'Invalid HR record.',
    )

  for (const x of d.drivers) {
    if (!hr.people.some((e) => e.driver === x.id)) {
      let code = x.details || 'DRV-' + x.id
      if (hr.people.some((e) => e.code.toLowerCase() === code.toLowerCase())) code = 'DRV-' + uid()
      hr.people.push({
        id: 'staff-' + x.id,
        driver: x.id,
        code,
        name: x.name,
        phone: x.phone,
        department: 'Transport',
        title: 'Driver',
        status: 'Active',
        project: '',
        type: 'Permanent',
        salary: '0',
        annual: '14',
        rate: '0',
        allowance: '0',
      })
    }
  }
  for (const e of hr.people) {
    if (!e.driver) continue
    const x = get(d.drivers, e.driver)
    ensure(x, 'Missing driver link')
    Object.assign(x, {
      name: e.name,
      phone: e.phone,
      details: e.code,
      disabled: e.status !== 'Active' || e.operator === 'no',
      licenceUntil: e.licenceUntil,
      site: e.project,
      joined: e.joined,
      absences: hr.entries
        .filter((y) => y.employee === e.id && y.kind === 'Leave' && y.state === 'Approved')
        .map((y) => [y.date, y.end]),
    })
  }
  return d
}
export function hrAccess(a: Actor) {
  return a.company === 'FleetOps' && ['HR Manager', 'Administrator'].includes(a.role) && !a.project
}
function check(d: Db, a: Actor, review = false) {
  ensure(hrAccess(a) && canAct(a, d, review ? 'approve' : 'post'), 'HR access required')
}
const amount = (s: string) => Number.isFinite(+s) && +s >= 0
export function employee(d: Db, a: Actor, id: string, s: Fields) {
  check(d, a)
  const hr = d.hr!,
    old = get(hr.people, id)
  ensure(!id || old, 'Unknown employee')
  const code = s.code.trim().toUpperCase()
  ensure(
    code && s.name && s.phone && s.title && s.department && (!s.project || get(d.projects, s.project)),
    'Complete the employee details.',
  )
  ensure(
    !hr.people.some((e) => e.id !== id && e.code.toUpperCase() === code),
    'Duplicate employee number',
  )
  ensure(
    [s.salary, s.allowance, s.rate, s.annual].every(amount) &&
      ['Active', 'Suspended', 'Exited'].includes(s.status),
    'Check employment and compensation.',
  )
  ensure(!old || old.status !== 'Exited', 'Exited employee records are historical.')
  ensure(s.status !== 'Exited', 'Use the reviewed exit workflow.')
  const drives = s.operator === 'yes'
  ensure(!drives || (s.licence && s.licenceUntil), 'Enter licence details for drivers.')
  if (drives)
    ensure(
      !hr.people.some(
        (x) => x.id !== id && x.licence && x.licence.toUpperCase() === s.licence.toUpperCase(),
      ),
      'Licence already assigned.',
    )
  if (old?.driver && d.runs.some((r) => r.driver === old.driver && r.state === 'Running'))
    ensure(drives && s.status === 'Active' && s.project === old.project, 'End the current run first.')
  const driver = old?.driver || (drives ? uid() : '')
  const e: Employee = { ...s, code, driver, id: id || uid(), name: s.name, status: s.status, by: a.id }
  if (old) Object.assign(old, e)
  else hr.people.push(e)
  if (driver && !get(d.drivers, driver))
    d.drivers.push({ id: driver, name: s.name, phone: s.phone, details: code })
  preparePeople(d)
  return e
}
export const hrKinds = [
  'Attendance',
  'Leave',
  'Shift',
  'Payroll',
  'Advances',
  'Skills',
  'Documents',
  'Training',
  'Performance',
  'Discipline',
  'Recruitment',
  'Exit',
]
export const days = (from: string, to: string) => 1 + (Date.parse(to) - Date.parse(from)) / 86400000
export function payslip(d: Db, e: Employee, period: string) {
  const rows = d.hr!.entries.filter(
    (x) => x.employee === e.id && x.kind === 'Attendance' && x.date.startsWith(period),
  )
  const hours = round(rows.reduce((n, x) => n + +x.overtime, 0))
  return {
    hours,
    days: rows.length,
    advances: round(
      d
        .hr!.entries.filter(
          (x) =>
            x.kind === 'Advances' && x.employee === e.id && x.period === period && x.state === 'Paid',
        )
        .reduce((n, x) => n + +x.amount, 0),
    ),
    overtime: round(hours * +e.rate),
    base: +e.salary,
    allowance: +e.allowance,
  }
}
export function addHr(d: Db, a: Actor, kind: string, s: Fields) {
  check(d, a)
  const h = d.hr!,
    e = get(h.people, s.employee)
  ensure(
    hrKinds.includes(kind) && (kind === 'Recruitment' || (e && e.status !== 'Exited')),
    'Choose a current employee.',
  )
  const rows = h.entries.filter((x) => x.employee === s.employee && x.state !== 'Rejected')
  ensure(kind === 'Payroll' || (s.date && day(s.date) === s.date), 'Choose a valid record date.')
  const x: HrEntry = {
    ...s,
    id: uid(),
    employee: s.employee || '',
    kind,
    state: ['Leave', 'Payroll', 'Advances', 'Exit'].includes(kind) ? 'Pending' : 'Recorded',
    by: a.id,
  }
  if (kind === 'Attendance' || kind === 'Shift') {
    ensure(
      s.start &&
        s.finish &&
        s.start !== s.finish &&
        !rows.some((t) => t.kind === kind && t.date === s.date),
      'Check times or duplicate date.',
    )
    ensure(
      !rows.some(
        (t) => t.kind === 'Leave' && t.state === 'Approved' && t.date <= s.date && s.date <= t.end,
      ),
      'Employee is on leave.',
    )
    if (kind === 'Attendance') {
      ensure(amount(s.overtime) && +s.overtime <= 24, 'Check overtime.')
      ensure(
        !rows.some((t) => t.kind === 'Payroll' && t.period === s.date.slice(0, 7)),
        'Payroll already prepared.',
      )
    }
  }
  if (kind === 'Leave') {
    ensure(
      days(s.date, s.end) > 0 && s.date.slice(0, 4) === s.end.slice(0, 4),
      'Check dates. Split leave across calendar years.',
    )
    ensure(
      !rows.some((t) => t.kind === 'Leave' && s.date <= t.end && s.end >= t.date),
      'Overlapping leave.',
    )
    if (s.category === 'Annual') {
      const used = rows
        .filter(
          (t) =>
            t.kind === 'Leave' && t.category === 'Annual' && t.date.slice(0, 4) === s.date.slice(0, 4),
        )
        .reduce((n, t) => n + days(t.date, t.end), 0)
      ensure(used + days(s.date, s.end) <= +e.annual, 'Annual allowance exceeded.')
    }
  }
  if (kind === 'Advances') {
    ensure(
      +s.amount > 0 && amount(s.amount) && s.period >= s.date.slice(0, 7),
      'Choose a positive amount and a valid recovery month.',
    )
    ensure(!rows.some((x) => x.kind === 'Payroll' && x.period === s.period), 'Payroll already prepared.')
  }
  if (kind === 'Payroll') {
    ensure(
      !rows.some((x) => x.kind === 'Advances' && x.period === s.period && x.state !== 'Paid'),
      'Resolve advances before payroll.',
    )
    ensure(
      s.period && !rows.some((t) => t.kind === 'Payroll' && t.period === s.period),
      'Payroll already prepared.',
    )
    const pay = payslip(d, e, s.period)
    ensure(amount(s.bonus) && amount(s.deduction), 'Check adjustments.')
    const net = round(pay.base + pay.allowance + pay.overtime + +s.bonus - +s.deduction - pay.advances)
    ensure(net >= 0, 'Deductions exceed gross.')
    for (const [k, v] of Object.entries({ ...pay, net })) x[k] = String(v)
    x.name = e.name
    x.code = e.code
  }
  if (kind === 'Recruitment') x.state = 'Applied'
  if (kind === 'Documents') ensure(!s.expiry || s.expiry >= s.date, 'Invalid document expiry.')
  if (kind === 'Exit')
    ensure(s.date <= day() && !rows.some((t) => t.kind === 'Exit'), 'Check date or existing exit.')
  h.entries.unshift(x)
  return x
}
export function decide(d: Db, a: Actor, id: string, action: string) {
  const h = d.hr!,
    x = get(h.entries, id)
  check(d, a, x?.state === 'Pending')
  ensure(x, 'Missing HR entry')
  const e = get(h.people, x.employee)
  if (x.kind === 'Recruitment') {
    const next: Record<string, string> = {
      Applied: 'Interview',
      Interview: 'Offered',
      Offered: 'Accepted',
    }
    ensure(
      next[x.state] && (action === next[x.state] || action === 'Rejected'),
      'Invalid recruitment stage',
    )
  } else if (x.state === 'Approved' && ['Payroll', 'Advances'].includes(x.kind))
    ensure(action === 'Paid', 'Invalid payroll action')
  else {
    ensure(
      x.state === 'Pending' && x.by !== a.id && ['Approved', 'Rejected'].includes(action),
      'Another authorized reviewer must decide this entry.',
    )
    if (action === 'Approved' && ['Leave', 'Exit'].includes(x.kind)) {
      ensure(e.status !== 'Exited', 'Employee has exited.')
      ensure(
        !e.driver ||
          !d.runs.some(
            (r) =>
              r.driver === e.driver &&
              r.state === 'Running' &&
              (x.kind === 'Exit' || (x.date <= day() && x.end >= day())),
          ),
        'End active run first.',
      )
      if (x.kind === 'Exit') e.status = 'Exited'
      else
        ensure(
          !h.entries.some(
            (t) => t.kind === 'Attendance' && t.employee === e.id && t.date >= x.date && t.date <= x.end,
          ),
          'Leave conflicts with attendance.',
        )
    }
  }
  x.state = action
  if (action === 'Paid') x.paidBy = a.id
  else x.reviewer = a.id
  x.changed = day()
  preparePeople(d)
}
