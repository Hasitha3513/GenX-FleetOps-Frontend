import { permissions, resources } from '../../enterprise/access.ts'
import { type Member, type Company, type Role, check } from './model.ts'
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
      actions: m.role === 'Executive' ? [] : ['post', 'approve', 'export'],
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
import { modules, effective, type Platform } from './model.ts'
export function enabled(d: Platform, c: Company) {
  const plan = d.plans.find((x) => x.name === c.plan)
  return plan?.modules.filter((k) => !c.disabled.includes(k)) || []
}
export function grants(d: Platform, c: Company, m: Member) {
  const r = policy(c, m)
  const pages = enabled(d, c)
    .flatMap((k) => modules[k])
    .filter((k) => r.pages.includes('*') || r.pages.includes(k))
  return {
    pages: Array.from(new Set(pages)),
    actions: effective(c) === 'Read only' ? ['export'].filter((k) => r.actions.includes(k)) : r.actions,
  }
}
