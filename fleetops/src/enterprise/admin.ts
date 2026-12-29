import { changes } from './p1.ts'
import { directory } from './directory.ts'
import { areas, features } from './registry.ts'
import { names } from './boards.ts'
import type { Actor } from './access.ts'

// Use the existing unrestricted identity so old audits and maker/checker rules
// still refer to the same person after the change in display name.
export const roleName = (a: Actor) => (a.role === 'Administrator' ? 'Super Admin' : a.role)
export const administrator = (list: Actor[]) =>
  list.find((a) => a.role === 'Administrator' && a.company === 'FleetOps' && !a.project && !a.person)

export const dashboardRoutes = names.map((name) => ({ name, path: 'boards/' + name.replace(' ', '-') }))
const sections = [
  [
    'Fleet & projects',
    'plants',
    'vehicles',
    'projects',
    'hr',
    'suppliers',
    'transfers',
    'dispatch',
    'contracts',
    'portal',
  ],
  ['Daily operations', 'field', 'runs', 'approvals', 'review', 'fuel', 'energy'],
  ['Workshop & stores', 'maintenance', 'workshop', 'safety', 'inventory', 'stores', 'supply'],
  ['Business & access', 'finance', 'reports', 'signals', 'access', 'settings'],
]
const main: Record<string, string> = {
  plants: 'Master Plant Register',
  vehicles: 'Vehicles',
  projects: 'Projects',
  hr: 'Human resources & drivers',
  suppliers: 'Suppliers',
  transfers: 'Project transfers',
  runs: 'Running charts',
  approvals: 'Approvals',
  fuel: 'Fuel management',
  inventory: 'Inventory',
  stores: 'Stores',
  maintenance: 'Maintenance',
  access: 'Access & identity',
  settings: 'Settings',
}
export const categories = sections.map(([title, ...keys]) => ({
  title,
  items: keys.map((key) => ({
    key,
    title: areas[key] || main[key],
    flows: features.filter((f) => f.area === key),
  })),
}))
export const advancedLinks = [
  { group: 'G24', name: 'Failure codes', path: 'workshop/failureCode' },
  { group: 'G30', name: 'Blind QR counts', path: 'supply/blindCount' },
  { group: 'G53', name: 'Delivery routes', path: 'dispatch/route' },
  { group: 'G54', name: 'Forecast quality', path: 'signals/quality' },
]
export function searchAdmin(input: string) {
  const q = input.trim().toLowerCase()
  return [
    ...dashboardRoutes.map((x) => ({ ...x, name: x.name + ' dashboard', group: 'Analytics' })),
    ...categories.flatMap((c) => c.items.map((x) => ({ name: x.title, path: x.key, group: c.title }))),
    ...features.map((f) => ({ name: f.title, path: f.area + '/' + f.key, group: areas[f.area] })),
    {
      name: 'Company projects · Project settings and fuel storage',
      group: 'Settings',
      path: 'settings/projects',
    },
    { name: 'Project transfers and stock requests', group: 'Stores', path: 'transfers' },
    ...advancedLinks,
    ...changes,
    ...directory.map(([id, name, path]) => ({ name, path, group: id })),
  ].filter(({ group, name }) => (group + ' ' + name).toLowerCase().includes(q))
}
