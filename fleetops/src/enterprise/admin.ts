import { changes } from './p1.ts'
import { directory } from './directory.ts'
import { areas, features } from './registry.ts'
import { names } from './boards.ts'
import type { Actor } from './access.ts'

// Use the existing unrestricted identity so old audits and maker/checker rules
// still refer to the same person after the change in display name.
export const roleName = (a: Actor) =>
  a.role === 'Administrator' ? (a.rights ? 'Company admin' : 'Super Admin') : a.role
export const administrator = (list: Actor[]) =>
  list.find((a) => a.role === 'Administrator' && a.company === 'FleetOps' && !a.project && !a.person)

export const dashboardRoutes = names.map((name) => ({ name, path: 'boards/' + name.replace(' ', '-') }))
// Keep the permission and deep-link keys independent of the visible navigation.
export const workspaces: Record<string, { title: string; pages: Record<string, string> }> = {
  dashboard: { title: 'Dashboards', pages: { dashboard: 'Fleet overview', boards: 'Analytics · 12' } },
  plants: {
    title: 'Master Plant',
    pages: { plants: 'Plant register', vehicles: 'Vehicle performance' },
  },
  runs: {
    title: 'Running charts',
    pages: { runs: 'Running charts', approvals: 'Approvals', review: 'Daily control' },
  },
  maintenance: {
    title: 'Maintenance & workshop',
    pages: { maintenance: 'Maintenance jobs', workshop: 'Workshop' },
  },
  fuel: { title: 'Fuel', pages: { fuel: 'Overview & ledger', energy: 'Fuel control' } },
  inventory: {
    title: 'Stores & inventory',
    pages: {
      inventory: 'Inventory',
      stores: 'Stores',
      supply: 'Purchasing & stock',
      transfers: 'Project transfers',
    },
  },
  contracts: {
    title: 'Hire accounts',
    pages: { contracts: 'Hire accounts', portal: 'Hire supplier portal' },
  },
}
export function homeOf(page: string) {
  return Object.keys(workspaces).find((k) => Object.hasOwn(workspaces[k].pages, page)) || page
}
export function visiblePages(home: string, allowed: (page: string) => boolean) {
  return Object.keys(workspaces[home]?.pages || { [home]: home }).filter(allowed)
}
export function uniquePaths<T extends { path: string }>(matches: T[]) {
  const seen = new Set<string>()
  return matches.filter((x) => {
    const key =
      (
        {
          'settings/projects': 'projects',
          energy: 'energy/tank',
          'supply/supplier': 'suppliers',
        } as Record<string, string>
      )[x.path] || x.path
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}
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
export const moduleGroups = categories.map((c) => ({
  ...c,
  items: c.items
    .filter((x) => homeOf(x.key) === x.key)
    .map((x) => ({
      ...x,
      title: workspaces[x.key]?.title || x.title,
      flows: features.filter((f) => homeOf(f.area) === x.key),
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
  return uniquePaths(
    [
      ...dashboardRoutes.map((x) => ({ ...x, name: x.name + ' dashboard', group: 'Analytics' })),
      { name: 'Fuel · Overview & ledger', group: 'Operations', path: 'fuel' },
      { name: 'Fuel storage · Tanks & capacity', group: 'Fuel', path: 'fuel/storage' },
      ...categories.flatMap((c) =>
        c.items
          .filter((x) => x.key !== 'energy')
          .map((x) => ({ name: x.title, path: x.key, group: c.title })),
      ),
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
    ].filter(({ group, name }) => (group + ' ' + name).toLowerCase().includes(q)),
  )
}
