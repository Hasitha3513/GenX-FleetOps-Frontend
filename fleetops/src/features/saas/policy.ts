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
