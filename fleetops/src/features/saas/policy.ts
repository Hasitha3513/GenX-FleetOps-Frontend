import {
  provisioned,
  type Member,
  type Company,
  type Role,
  check,
  modules,
  effective,
  type Platform,
  uid,
  today,
  type Fields,
} from './model.ts'
import { permits } from './modes.ts'
import { permissions, resources } from '../../enterprise/access.ts'

export const configurable = resources.filter((k) => !['portal', 'field', 'scan'].includes(k))
export const defaults = [
  'Executive',
  'Supervisor',
  'Dispatcher',
  'Storekeeper',
  'Technician',
  'Accountant',
  'Analyst',
]
export function policy(c: Company, m: Member): Role {
  return (
    c.roles.find((r) => r.name === m.role) ?? {
      name: m.role,
      pages: permissions[m.role] || [],
      actions:
        m.role === 'Executive' ? [] : m.role === 'Driver' ? ['post'] : ['post', 'approve', 'export'],
    }
  )
}
export function role(c: Company, r: Role) {
  check(
    r.name.trim() &&
      (!Object.hasOwn(permissions, r.name) || defaults.includes(r.name)) &&
      !Object.hasOwn(Object.prototype, r.name),
    'Reserved role',
  )
  check(
    r.pages.length && r.pages.every((k) => configurable.includes(k) || permissions[r.name]?.includes(k)),
    'Select allowed workspaces',
  )
  check(
    r.actions.every((k) => ['post', 'approve', 'export'].includes(k)),
    'Unknown action',
  )
  c.roles = [...c.roles.filter((x) => x.name !== r.name), r]
}
export function authorize(c: Company, m: Member, project: string, amount: number, action: string) {
  check(
    m.active &&
      (!m.until ||
        m.until >= new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Colombo' }).format(new Date())),
    'Membership expired or disabled',
  )
  check(!m.project || m.project === project, 'Outside assigned project')
  check(action === 'view' || policy(c, m).actions.includes(action), 'Action denied')
  check(!m.limit || amount <= m.limit, 'Above member limit')
}

function approved(c: Company, code: string): Fields[] {
  return c.items
    .filter((x) => x.kind === 'Control' && x.code === code && x.status === 'Approved')
    .map((x) => JSON.parse(x.payload))
}
export function enabled(d: Platform, c: Company) {
  const windows = approved(c, 'M01.02')
  const now = today()

  const plan = d.plans.find((x) => x.name === c.plan)
  return (
    plan?.modules.filter(
      (k) =>
        !c.disabled.includes(k) &&
        (!windows.some((x) => x.module === k) ||
          windows.some((x) => x.module === k && x.start <= now && x.end >= now)),
    ) || []
  )
}
export function grants(d: Platform, c: Company, m: Member) {
  const r = policy(c, m)
  const pages = enabled(d, c)
    .flatMap((k) => modules[k])
    .filter((k) => permits(c, k))
    .filter((k) => r.pages.includes('*') || r.pages.includes(k))
  return {
    pages: Array.from(new Set(pages)),
    actions: effective(c) === 'Read only' ? ['export'].filter((k) => r.actions.includes(k)) : r.actions,
  }
}

export function request(c: Company, m: Member, v: Fields) {
  authorize(c, m, v.project, 0, 'post')
  const rule = c.rules.find((x) => x.type === v.type)
  check(rule && +v.amount > 0, 'Configure a workflow and enter a positive amount')
  check(!m.project || m.project === v.project, 'Outside member project')
  const steps = +v.amount > +rule.limit ? [rule.first, rule.second] : [rule.first]
  check(
    !steps.includes(m.login) && new Set(steps).size === steps.length,
    'An independent reviewer is required at each step',
  )
  c.items.unshift({
    ...v,
    id: uid(),
    kind: 'Request',
    date: today(),
    steps: steps.join(','),
    by: m.login,
    status: 'Pending',
    history: '',
  })
}
export function canDecide(c: Company, m: Member, item: Fields) {
  if (item.status !== 'Pending' || item.by === m.login || item.decidedBy?.split(',').includes(m.login))
    return false
  const [first, ...remaining] = item.steps.split(',')
  if (remaining.includes(m.login)) return false
  const principal = c.members.find((x) => x.login === first),
    current = c.members.find((x) => x.login === m.login)
  if (
    !principal ||
    !current ||
    ![principal, current].every((x) => provisioned(x) && !x.adminLogin?.temporary)
  )
    return false
  try {
    for (const actor of [principal, current]) authorize(c, actor, item.project, +item.amount, 'approve')
  } catch {
    return false
  }
  if (first === m.login) return true
  const now = today()
  return (
    approved(c, 'M04.03').some(
      (x) =>
        x.principal === first &&
        x.deputy === m.login &&
        x.start <= now &&
        x.end >= now &&
        +x.ceiling >= +item.amount,
    ) ||
    approved(c, 'M04.05').some(
      (x) =>
        x.task === item.id && x.substitute === m.login && x.expiry >= now && x.forReviewer === first,
    )
  )
}
export function decide(c: Company, m: Member, id: string, approve: boolean) {
  const item = c.items.find((x) => x.id === id && x.kind === 'Request')
  check(item && canDecide(c, m, item), 'Not your approval')
  authorize(c, m, item.project, +item.amount, 'approve')
  item.decidedBy = [item.decidedBy, m.login].filter(Boolean).join(',')
  item.steps = item.steps.split(',').slice(1).join(',')
  item.status = !approve ? 'Rejected' : item.steps ? 'Pending' : 'Approved'
  item.history += m.login + ' ' + (approve ? 'approved' : 'rejected') + ' ' + today() + ' '
}
