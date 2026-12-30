import { day, shift, uid, type Db } from '../domain.ts'
export type Entry = Record<string, string> & {
  id: string
  kind: string
  date: string
  by: string
  state: string
}
export interface Actor {
  rights?: { pages: string[]; actions: string[] }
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
export const actions = ['post', 'approve', 'export'] as const
export type Action = (typeof actions)[number]
export interface Office {
  actions?: Record<string, Action[]>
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
    'transfers',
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
  Dispatcher: ['transfers', 'boards', 'dispatch', 'field', 'runs', 'safety'],
  Storekeeper: ['transfers', 'boards', 'supply', 'energy', 'inventory', 'stores', 'fuel'],
  Technician: ['transfers', 'boards', 'workshop', 'safety', 'maintenance'],
  Accountant: ['transfers', 'boards', 'contracts', 'finance', 'reports', 'portal'],
  Owner: ['portal'],
  Analyst: ['boards', 'reports', 'signals'],
  'HR Manager': ['hr', 'drivers'],
}
export const resources = [
  'transfers',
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
          'HR Manager',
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
  (a.rights
    ? a.rights.pages.includes(k)
    : a.role === 'Administrator' || (d.office?.grants[a.role] ?? permissions[a.role] ?? []).includes(k))
export const roleActions = (d: Db, role: string): readonly Action[] =>
  role === 'Administrator'
    ? actions
    : (d.office?.actions?.[role] ?? (role === 'Executive' ? [] : actions))
export function canAct(a: Actor, d: Db, k: Action) {
  if (
    a.company !== 'FleetOps' ||
    !(a.rights ? a.rights.actions.includes(k) : roleActions(d, a.role).includes(k))
  )
    return false
  if (k !== 'export' || a.role === 'Administrator') return true
  return !['Location', 'Document'].some(
    (resource) =>
      d.office?.entries.find((e) => e.kind === 'privacy' && e.resource === resource)?.export === 'Deny',
  )
}
export const allowed = (
  a: Actor,
  x: { project?: string; company?: string; owner?: string; driver?: string },
) =>
  a.company === (x.company || 'FleetOps') &&
  (!a.project || a.project === x.project) &&
  (a.role !== 'Owner' || (!!a.person && x.owner === a.person)) &&
  (a.role !== 'Driver' || (!!a.person && x.driver === a.person))
export function mayReview(a: Actor, d: Db, r: { project: string; maker?: string }, date = day()) {
  if (
    !can(a, d, 'approvals') ||
    !canAct(a, d, 'approve') ||
    a.id === r.maker ||
    (a.project && a.project !== r.project)
  )
    return false
  if (a.role === 'Administrator') return true
  const all = records(d, 'cover').filter(
    (x) => setup(d).accounts.some((z) => z.id === x.deputy) || x.named === 'Yes',
  )
  const active = all.find((x) => x.project === r.project && x.start <= date && date <= x.end)
  if (active) return active.deputy === a.id
  return (
    !all.some((x) => x.deputy === a.id) ||
    all.some((x) => x.supervisor === a.id && x.project === r.project)
  )
}
export function scoped(d: Db, a: Actor): Db {
  const o = setup(d)
  if (a.role === 'Administrator' && a.company === 'FleetOps') return d
  const privacy = (x: Entry) => {
    const kind = x.kind === 'event' ? x.sourceType : x.kind
    const k = ['position', 'telemetry', 'pair', 'fence'].includes(kind)
      ? 'Location'
      : kind === 'document'
        ? 'Document'
        : ''
    if (!k) return true
    const rule = o.entries.find((r) => r.kind === 'privacy' && r.resource === k)
    return (
      !rule ||
      (rule.audience === a.role &&
        (x.timestamp || x.date).slice(0, 10) >= shift(day(), -Number(rule.retention)))
    )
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
  const stores = d.stores.filter(visible)
  const ids = new Set(stores.map((s) => s.id))
  const localStore = (s: string) => !s || ids.has(s)
  // Keep only the visible leg of a transfer. The financial ledger still follows the vehicle.
  const stockLedger = d.moves
    .filter((m) => ids.has(m.store) || ids.has(m.target))
    .map((m) => {
      if (!ids.has(m.store))
        return { ...m, store: m.target, action: 'Receive' as const, target: '', project: a.project }
      if (!localStore(m.target)) return { ...m, target: '' }
      return a.project && m.project && m.project !== a.project
        ? { ...m, vehicle: '', job: '', project: a.project }
        : m
    })
  const incoming = new Set(stockLedger.map((m) => m.lot).filter(Boolean))
  const lotLabels = o.entries
    .filter((x) => x.kind === 'batch' && incoming.has(x.id) && !localStore(x.store))
    .map(
      (x) =>
        ({
          id: x.id,
          kind: x.kind,
          by: '',
          date: x.date,
          state: x.state,
          project: a.project,
          part: x.part,
          ref: x.ref,
          expiry: x.expiry,
          bin: x.bin,
        }) as Entry,
    )
  return {
    ...d,
    hr: a.role === 'HR Manager' && !a.project && a.company === 'FleetOps' ? d.hr : undefined,
    transfers: (d.transfers || []).filter(
      (t) =>
        can(a, d, 'transfers') &&
        d.projects.some(
          (p) =>
            (p.id === t.source || p.id === t.destination) &&
            (!a.project || a.project === p.id) &&
            Object.values(p.routing || {}).includes(a.id),
        ),
    ),
    stores,
    stockLedger,
    manager: a.name,
    projects: d.projects.filter((p) => !a.project || p.id === a.project),
    vehicles,
    runs,
    owners: d.owners.filter((x) => !owns || a.person === x.id),
    drivers: d.drivers.filter((x) => !drives || a.person === x.id),
    jobs: d.jobs.filter(visible),
    moves: d.moves.filter(visible).map((m) => ({
      ...m,
      store: localStore(m.store) ? m.store : '',
      target: localStore(m.target) ? m.target : '',
    })),
    fuel: d.fuel.filter(visible),
    office: {
      ...o,
      accounts:
        owns || drives
          ? []
          : o.accounts.filter((x) => !a.project || !x.project || x.project === a.project),
      log: [],
      entries: o.entries
        .filter(privacy)
        .filter((x) => {
          if (x.kind === 'supplier') return !drives && !owns
          if (x.kind === 'privacy') return !drives && !owns
          if (x.kind === 'cover' && x.deputy === a.id) return true
          if (x.store && (!localStore(x.store) || (x.kind === 'shipment' && !localStore(x.target))))
            return false
          return visible({
            project: x.project || (x.store && stores.find((s) => s.id === x.store)?.project),
            owner: x.owner,
            driver: x.driver,
          })
        })
        .concat(lotLabels),
    },
  }
}
export function track(
  old: Db,
  next: Db,
  a: Actor,
  action: string,
  intent: Exclude<Action, 'export'> = 'post',
) {
  ensure(canAct(a, old, intent), 'Action permission denied')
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
        if (a.project) {
          if (key === 'parts')
            throw Error('Only all-project profiles can change the shared parts catalogue')
          if (key === 'stores' && was)
            ensure(
              old.stores.find((s) => s.id === x.id)?.project === a.project,
              'Outside the assigned site',
            )
          if (key === 'moves' && 'store' in x) {
            for (const id of [x.store, x.target].filter(Boolean))
              ensure(
                next.stores.some((s) => s.id === id && s.project === a.project),
                'Store outside the assigned site',
              )
          }
        }
        const k = key === 'runs' ? 'driver' : key === 'vehicles' ? 'vehicle' : ''
        if ('project' in x && k !== 'vehicle')
          ensure(!a.project || x.project === a.project, 'Outside the assigned site')
        if (a.role === 'Driver')
          ensure(
            key === 'entries' ||
              key === 'vehicles' ||
              (key === 'jobs' &&
                !was &&
                office.entries.some(
                  (e) => e.kind === 'inspection' && e.job === x.id && e.driver === a.person,
                )) ||
              (key === 'runs' && 'driver' in x && x.driver === a.person),
            'Only your own runs are allowed',
          )
        if (a.role === 'Owner')
          ensure(key === 'entries' && 'owner' in x && x.owner === a.person, 'Outside owner scope')
      }
      if (key === 'runs' && 'state' in x && ['Approved', 'Returned', 'Cancelled'].includes(x.state)) {
        ensure(
          mayReview(a, old, next.runs.find((r) => r.id === x.id)!),
          'An independent supervisor must review this run',
        )
      }
      add(key + '/' + x.id, was, x)
    }
  }
  if (JSON.stringify(old.hr) !== JSON.stringify(next.hr)) {
    ensure(
      a.company === 'FleetOps' && !a.project && ['Administrator', 'HR Manager'].includes(a.role),
      'HR access required',
    )
    for (const key of ['people', 'entries'] as const)
      for (const item of next.hr?.[key] || []) {
        const previous = old.hr?.[key].find((x) => x.id === item.id)
        if (JSON.stringify(previous) !== JSON.stringify(item))
          add('hr/' + key + '/' + item.id, previous, item)
      }
  }
  for (const t of next.transfers || []) {
    const prev = old.transfers?.find((x) => x.id === t.id)
    if (JSON.stringify(t) === JSON.stringify(prev)) continue
    ensure(
      can(a, old, 'transfers') &&
        (!a.project || [t.source, t.destination].includes(a.project)) &&
        t.events.at(-1)?.actor === a.id,
      'Unauthorized transfer change',
    )
    add('transfers/' + t.id, prev, t)
  }
  if (JSON.stringify(setup(old).actions) !== JSON.stringify(office.actions))
    add('Action permissions', setup(old).actions, office.actions)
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
