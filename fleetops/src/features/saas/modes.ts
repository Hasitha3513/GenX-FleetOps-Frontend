import { check, modules, type Company, type Plan } from './model.ts'
export const features: Record<string, string> = {
  plants: 'Master Plant',
  vehicles: 'Vehicle performance',
  projects: 'Company projects',
  runs: 'Running charts',
  approvals: 'Approvals',
  review: 'Daily review',
  field: 'Driver desk',
  scan: 'QR scanning',
  dispatch: 'Dispatch',
  safety: 'Safety',
  fuel: 'Fuel management',
  energy: 'Fuel control',
  maintenance: 'Maintenance jobs',
  workshop: 'Workshop',
  customers: 'Customer vehicles & job cards',
  inventory: 'Inventory',
  stores: 'Stores',
  supply: 'Purchasing',
  transfers: 'Project transfers',
  hr: 'Human resources',
  drivers: 'Driver profiles',
  finance: 'Finance',
  contracts: 'Hire accounts',
  portal: 'Hire supplier portal',
  overview: 'Company overview',
  dashboard: 'Fleet dashboard',
  boards: 'Analytics dashboards',
  reports: 'Reports',
  signals: 'Telematics',
  suppliers: 'Suppliers',
  settings: 'Plant settings',
}
export const sections = Object.fromEntries(
  Object.entries(modules).map(([k, v]) => [
    k,
    [
      ...v.filter((x) => x !== 'owners'),
      ...(k === 'Fleet' ? ['settings', 'suppliers'] : k === 'Maintenance' ? ['customers'] : []),
    ],
  ]),
)
export const requires: Record<string, string[]> = {
  customers: ['maintenance'],
  drivers: ['hr'],
  transfers: ['projects', 'stores'],
  scan: ['runs'],
  approvals: ['runs'],
  review: ['runs'],
  portal: ['contracts'],
  field: ['runs'],
  energy: ['fuel'],
}
export const available = (plan: Plan) => plan.modules.flatMap((k) => sections[k] || [])
export function selected(c: Company, plan: Plan) {
  const all = available(plan)
  if (c.pages) return all.filter((k) => c.pages!.includes(k))
  const legacy =
    c.mode === 'garage'
      ? [
          'plants',
          'maintenance',
          'workshop',
          'inventory',
          'stores',
          'hr',
          'finance',
          'reports',
          'customers',
        ]
      : all.filter((k) => k !== 'customers')
  return plan.modules
    .filter((k) => !c.disabled.includes(k))
    .flatMap((k) => sections[k] || [])
    .filter((k) => legacy.includes(k))
}
export function permits(c: Company, key: string) {
  if (c.pages) return c.pages.includes(({ owners: 'contracts' } as Record<string, string>)[key] || key)
  if (c.mode === 'garage')
    return [
      'plants',
      'maintenance',
      'workshop',
      'inventory',
      'stores',
      'hr',
      'finance',
      'reports',
      'customers',
    ].includes(key)
  return key !== 'customers'
}
export function configureERP(c: Company, keys: string[], plan: Plan) {
  const all = available(plan)
  check(keys.includes('plants'), 'Master Plant is required.')
  check(
    keys.every((k) => all.includes(k)),
    'Choose features included in this plan.',
  )
  for (const k of keys)
    for (const dep of requires[k] || [])
      check(keys.includes(dep), features[k] + ' requires ' + features[dep])
  c.pages = [...new Set(keys)]
  delete c.mode
  c.disabled = Object.keys(modules).filter((k) => !sections[k].some((x) => keys.includes(x)))
}
