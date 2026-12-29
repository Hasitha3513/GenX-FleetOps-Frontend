import { day, shift, uid, type Db } from '../domain.ts'
export type Entry = Record<string, string> & {
  id: string
  kind: string
  date: string
  by: string
  state: string
}
export interface Actor {
  id: string
  name: string
  role: string
  project: string
  person: string
  company: string
}
export interface Change {
  at: string
  by: string
  action: string
  resource: string
  before: string
  after: string
  id: string
}
export interface Office {
  entries: Entry[]
  accounts: Actor[]
  log: Change[]
  grants: Record<string, string[]>
  mode: 'Sandbox' | 'Field preview'
}
export const permissions: Record<string, string[]> = {
  Administrator: ['*'],
  Executive: ['boards', 'reports'],
  Supervisor: [
    'boards',
    'field',
    'review',
    'approvals',
    'safety',
    'dispatch',
    'runs',
    'reports',
    'scan',
  ],
  Driver: ['field', 'scan'],
  Dispatcher: ['boards', 'dispatch', 'field', 'runs', 'safety'],
  Storekeeper: ['boards', 'supply', 'energy', 'inventory', 'stores', 'fuel'],
  Technician: ['boards', 'workshop', 'safety', 'maintenance'],
  Accountant: ['boards', 'contracts', 'finance', 'reports', 'portal'],
  Owner: ['portal'],
  Analyst: ['boards', 'reports', 'signals'],
}
export const resources = [
  'boards',
  'field',
  'review',
  'approvals',
  'safety',
  'dispatch',
  'runs',
  'reports',
  'scan',
  'supply',
  'energy',
  'inventory',
  'stores',
  'fuel',
  'workshop',
  'maintenance',
  'contracts',
  'finance',
  'signals',
  'portal',
]
export function ensure(ok: unknown, reason: string): asserts ok {
  if (!ok) throw Error(reason)
}
export function setup(d: Db) {
  if (!d.office) {
    const accounts = Object.keys(permissions)
      .filter((x) => !['Driver', 'Owner'].includes(x))
      .map((role, i) => ({
        id: role,
        name: [
          d.manager,
          'Ayesha Perera',
          'Ruwan Fernando',
          'Saman Silva',
          'Nilu Dias',
          'Ashan Silva',
          'Amali Kumar',
          'Ravi Perera',
        ][i],
        role,
        company: 'FleetOps',
        project: '',
        person: '',
      }))
    d.office = { accounts, entries: [], log: [], grants: {}, mode: 'Sandbox' }
  }
  return d.office
}
export function actors(d: Db): Actor[] {
  const list = [...setup(d).accounts]
  for (const role of ['Driver', 'Owner'])
    for (const x of role === 'Driver' ? d.drivers : d.owners) {
      if (!list.some((a) => a.role === role && a.person === x.id))
        list.push({
          id: role + x.id,
          role,
          name: x.name,
          company: 'FleetOps',
          person: x.id,
          project: '',
        })
    }
  return list
}
export const can = (a: Actor, d: Db, k: string) =>
  a.company === 'FleetOps' &&
  (a.role === 'Administrator' || (d.office?.grants[a.role] ?? permissions[a.role] ?? []).includes(k))
export const allowed = (
  a: Actor,
  x: { project?: string; company?: string; owner?: string; driver?: string },
) =>
  a.company === (x.company || 'FleetOps') &&
  (!a.project || a.project === x.project) &&
  (a.role !== 'Owner' || (!!a.person && x.owner === a.person)) &&
  (a.role !== 'Driver' || (!!a.person && x.driver === a.person))
export function scoped(d: Db, a: Actor): Db {
  const o = setup(d)
  if (a.role === 'Administrator') return d
  const privacy = (x: Entry) => {
    const k = x.kind === 'position' ? 'Location' : x.kind === 'document' ? 'Document' : ''
    if (!k) return true
    const rule = o.entries.find((r) => r.kind === 'privacy' && r.resource === k)
    return !rule || (rule.audience === a.role && x.date >= shift(day(), -Number(rule.retention)))
  }
  const owns = a.role === 'Owner',
    drives = a.role === 'Driver'
  const visible = (x: { project?: string; driver?: string; owner?: string }) => allowed(a, x)
  const vehicles = d.vehicles.filter((x) => visible({ ...x, driver: a.person }))
  const runs = d.runs.filter(visible)
  // Show identity only for assets referenced by historical assignments.
  const used = new Set([...runs, ...d.jobs.filter(visible)].map((x) => x.vehicle))
  for (const v of d.vehicles)
    if (used.has(v.id) && !vehicles.includes(v))
      vehicles.push({ ...v, project: '', hire: 0, charge: 0, meter: 0 })
  return {
    ...d,
    manager: a.name,
    projects: d.projects.filter((p) => !a.project || p.id === a.project),
    vehicles,
    runs,
    owners: d.owners.filter((x) => !owns || a.person === x.id),
    drivers: d.drivers.filter((x) => !drives || a.person === x.id),
    jobs: d.jobs.filter(visible),
    moves: d.moves.filter(visible),
    fuel: d.fuel.filter(visible),
    office: {
      ...o,
      accounts: [],
      log: [],
      entries: o.entries
        .filter(privacy)
        .filter((x) => visible({ project: x.project, owner: x.owner, driver: x.driver })),
    },
  }
}
export function track(old: Db, next: Db, a: Actor, action: string) {
  const office = setup(next)
  const add = (resource: string, b: unknown, c: unknown) => {
    const clean = (v: unknown) =>
      JSON.stringify(v ?? null, (k, x) =>
        ['photo', 'receipt', 'startPhoto', 'endPhoto', 'evidence'].includes(k) ? '[attachment]' : x,
      )
    office.log.unshift({
      at: new Date().toISOString(),
      by: a.id,
      action,
      resource,
      before: clean(b),
      after: clean(c),
      id: uid(),
    })
  }
  for (const key of [
    'projects',
    'vehicles',
    'runs',
    'fuel',
    'jobs',
    'moves',
    'parts',
    'stores',
    'drivers',
    'owners',
    'entries',
    'accounts',
  ] as const) {
    const from = key === 'entries' || key === 'accounts' ? setup(old)[key] : old[key]
    const to = key === 'entries' || key === 'accounts' ? office[key] : next[key]
    const prev = new Map<string, { id: string }>(from.map((x) => [x.id, x] as const))
    for (const x of to) {
      const was = prev.get(x.id)
      if (JSON.stringify(was) === JSON.stringify(x)) continue
      if (a.role !== 'Administrator') {
        const k = key === 'runs' ? 'driver' : key === 'vehicles' ? 'vehicle' : ''
        if ('project' in x && k !== 'vehicle')
          ensure(!a.project || x.project === a.project, 'Outside the assigned site')
        if (a.role === 'Driver')
          ensure(
            key === 'entries' ||
              key === 'vehicles' ||
              (key === 'runs' && 'driver' in x && x.driver === a.person),
            'Only your own runs are allowed',
          )
        if (a.role === 'Owner')
          ensure(key === 'entries' && 'owner' in x && x.owner === a.person, 'Outside owner scope')
      }
      if (key === 'runs' && 'state' in x && ['Approved', 'Returned'].includes(x.state)) {
        ensure(
          can(a, next, 'approvals') && (!('maker' in x) || x.maker !== a.id),
          'An independent supervisor must review this run',
        )
      }
      add(key + '/' + x.id, was, x)
    }
  }
  if (JSON.stringify(setup(old).grants) !== JSON.stringify(office.grants))
    add('Role grants', setup(old).grants, office.grants)
  if (setup(old).mode !== office.mode) add('Workspace', setup(old).mode, office.mode)
}
export const records = (d: Db, k: string) => d.office?.entries.filter((x) => x.kind === k) ?? []
export const entry = (d: Db, id: string) => d.office?.entries.find((x) => x.id === id)
export function record(
  d: Db,
  actor: Actor,
  kind: string,
  values: Record<string, string>,
  state = 'Recorded',
) {
  const x: Entry = { date: day(), ...values, by: actor.id, id: uid(), kind, state }
  setup(d).entries.unshift(x)
  return x
}
