import { day, get, round, setCapacity, shift, uid, type Db, type Project } from '../domain.ts'
import { ensure, records } from './access.ts'
export const phases = ['Planning', 'Active', 'On hold', 'Completed']
export const grades = ['Unspecified', 'Diesel', 'Petrol', 'Kerosene']
export type Milestone = { id: string; title: string; owner: string; due: string; done: string }
export type Profile = {
  code: string
  kind: string
  phase: string
  priority: string
  client: string
  contract: string
  manager: string
  supervisor: string
  contact: string
  email: string
  start: string
  finish: string
  progress: number
  value: number
  scope: string
  address: string
  lat: string
  lng: string
  emergency: string
  shiftStart: string
  shiftEnd: string
  costCenter: string
  maxPlant: number
  hire: boolean
}
export type FuelPlan = {
  name: string
  grade: string
  low: number
  target: number
  keeper: string
  supplier: string
  inspection: string
}
export const plan = (p: Project): FuelPlan =>
  p.storage ?? {
    name: 'Main tank',
    grade: 'Unspecified',
    low: 20,
    target: 100,
    keeper: '',
    supplier: '',
    inspection: '',
  }
export const phase = (p: Project) => p.profile?.phase || 'Active'
export function saveProfile(d: Db, id: string, s: Record<string, string>) {
  const p = get(d.projects, id)
  const v: Profile = {
    code: s.code.trim().toUpperCase(),
    kind: s.kind,
    phase: s.phase,
    priority: s.priority,
    client: s.client,
    contract: s.contract,
    manager: s.manager,
    supervisor: s.supervisor,
    contact: s.contact,
    email: s.email,
    start: s.start,
    finish: s.finish,
    progress: +s.progress,
    value: +s.value,
    scope: s.scope,
    address: s.address,
    lat: s.lat,
    lng: s.lng,
    emergency: s.emergency,
    shiftStart: s.shiftStart,
    shiftEnd: s.shiftEnd,
    costCenter: s.costCenter,
    maxPlant: +s.maxPlant,
    hire: !!s.hire,
  }
  ensure(p && s.name.trim() && s.site.trim() && v.code, 'Enter project code, name and location.')
  ensure(
    !d.projects.some(
      (x) =>
        x.id !== id &&
        (x.profile?.code === v.code || x.name.toLowerCase() === s.name.trim().toLowerCase()),
    ),
    'Project name or code already used.',
  )
  ensure(
    phases.includes(v.phase) &&
      Number.isFinite(v.value) &&
      v.value >= 0 &&
      v.progress >= 0 &&
      v.progress <= 100 &&
      Number.isInteger(v.maxPlant) &&
      v.maxPlant >= 0,
    'Check phase, amount, progress and asset limit.',
  )
  ensure(!v.finish || !v.start || v.start <= v.finish, 'Finish must be on or after start.')
  ensure(
    !!v.lat === !!v.lng && Math.abs(+v.lat) <= 90 && Math.abs(+v.lng) <= 180,
    'Enter both coordinates in range.',
  )
  ensure(
    !!v.shiftStart === !!v.shiftEnd && (!v.shiftStart || v.shiftStart !== v.shiftEnd),
    'Enter both shift times.',
  )
  ensure(
    !v.maxPlant || d.vehicles.filter((x) => x.project === id).length <= v.maxPlant,
    'Limit is below current allocation.',
  )
  if (v.phase === 'Completed') {
    ensure(
      !d.runs.some((r) => r.project === id && r.state === 'Running'),
      'End active runs before completion.',
    )
    ensure(!p.milestones?.some((m) => !m.done), 'Finish open milestones first.')
    v.progress = 100
  }
  Object.assign(p, { name: s.name.trim(), site: s.site.trim(), profile: v })
}
export function saveStorage(d: Db, id: string, s: Record<string, string>) {
  const p = get(d.projects, id)
  const v: FuelPlan = {
    name: s.name.trim(),
    low: +s.low,
    target: +s.target,
    grade: s.grade,
    keeper: s.keeper,
    supplier: s.supplier,
    inspection: s.inspection,
  }
  ensure(
    v.name && grades.includes(v.grade) && v.low > 0 && v.low < v.target && v.target <= 100,
    'Choose a grade and set low stock below the refill target.',
  )
  ensure(
    !records(d, 'tank').some((t) => t.project === id && t.name.toLowerCase() === v.name.toLowerCase()),
    'Tank name already used at this site.',
  )
  ensure(
    !p.level || plan(p).grade === 'Unspecified' || plan(p).grade === v.grade,
    'Empty the main tank before changing grade.',
  )
  setCapacity(p, +s.cap)
  p.storage = v
}
export function addMilestone(p: Project, s: Record<string, string>) {
  ensure(
    phase(p) !== 'Completed' && s.title.trim() && s.due,
    'Choose an open project and enter a title and deadline.',
  )
  const items = (p.milestones ??= [])
  ensure(
    !items.some((x) => x.title.toLowerCase() === s.title.trim().toLowerCase()),
    'Milestone already exists.',
  )
  items.push({ id: uid(), title: s.title.trim(), owner: s.owner, due: s.due, done: '' })
}
export function storage(d: Db, p: Project) {
  const cfg = plan(p)
  const tanks = [
    { id: '', name: cfg.name, grade: cfg.grade, level: p.level, cap: p.cap },
    ...records(d, 'tank')
      .filter((t) => t.project === p.id)
      .map((t) => ({ id: t.id, name: t.name, grade: t.grade, level: +t.level, cap: +t.capacity })),
  ]
  const cap = round(tanks.reduce((a, x) => a + x.cap, 0)),
    level = round(tanks.reduce((a, x) => a + x.level, 0))
  return {
    cap,
    level,
    free: round(cap - level),
    tanks: tanks.map((t) => ({
      ...t,
      free: round(t.cap - t.level),
      low: t.level * 100 < t.cap * cfg.low,
      order: Math.max(0, Math.floor(((t.cap * cfg.target) / 100 - t.level + 1e-8) * 100) / 100),
    })),
  }
}
export function fuelTrend(d: Db, p: Project) {
  const today = day()
  const ledger = d.fuel.filter(
    (x) => x.project === p.id && !x.void && x.day >= shift(today, -29) && x.day <= today,
  )
  const rate = ledger.filter((x) => x.source === 'Tank').reduce((a, x) => a + x.qty, 0) / 30
  return {
    rate: round(rate),
    days: rate ? round(p.level / rate) : null,
    issued: round(ledger.filter((x) => x.source !== 'Refill').reduce((a, x) => a + x.qty, 0)),
  }
}
