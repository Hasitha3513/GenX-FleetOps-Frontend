import { registered, type PlantType } from './enterprise/plants.ts'
import { checkLot, lotFields } from './enterprise/lots.ts'
import { checkClearance } from './enterprise/clearance.ts'
import type { Profile, FuelPlan, Milestone } from './enterprise/projectConfig.ts'
export type Project = {
  routing?: import('./enterprise/exchange.ts').Routing
  profile?: Profile
  storage?: FuelPlan
  milestones?: Milestone[]
  id: string
  name: string
  site: string
  cap: number
  level: number
}
export type Person = {
  disabled?: boolean
  licenceUntil?: string
  site?: string
  joined?: string
  absences?: string[][]
  qr?: string
  id: string
  name: string
  phone: string
  details: string
}
export type Vehicle = {
  customer?: string
  customerPhone?: string
  assetEnabled?: boolean
  plantNo?: string
  brandId?: string
  modelId?: string
  variant?: string
  modelYear?: string
  typeId?: string
  assetLabel?: string
  qr?: string
  id: string
  plate: string
  model: string
  img: number
  project: string
  owner: string
  meter: number
  unit: 'KM' | 'HR'
  charge: number
  hire: number
}
export type Run = {
  booking?: string
  contract?: string
  included?: boolean
  maker?: string
  startPhoto?: string
  endPhoto?: string
  id: string
  vehicle: string
  driver: string
  project: string
  owner: string
  start: string
  end?: string
  from: number
  to?: number
  unit: 'KM' | 'HR'
  charge: number
  hire: number
  note: string
  state: 'Running' | 'Pending' | 'Approved' | 'Returned' | 'Cancelled'
  review?: string
  reviewed?: string
  reason?: string
}
export type Fuel = {
  run?: string
  contract?: string
  receipt?: string
  capacity?: number
  voucher?: string
  void?: boolean
  included?: boolean
  id: string
  day: string
  project: string
  vehicle: string
  owner: string
  source: 'Tank' | 'Owner' | 'Station' | 'Refill'
  qty: number
  price: number
}
export type Job = {
  customer?: string
  customerPhone?: string
  estimate?: number
  technician?: string
  id: string
  vehicle: string
  project: string
  title: string
  due: string
  status: 'Scheduled' | 'In progress' | 'Completed'
  done?: string
  cost: number
}
export type Store = { project?: string; id: string; name: string; site: string; keeper: string }
export type Part = { id: string; sku: string; name: string; price: number; min: number }
export type Movement = {
  transfer?: string
  lot?: string
  bin?: string
  expiry?: string
  lotRef?: string
  job?: string
  id: string
  day: string
  part: string
  store: string
  action: 'Receive' | 'Issue' | 'Transfer' | 'Adjustment'
  target: string
  vehicle: string
  project: string
  qty: number
  price: number
}
export type Db = {
  controlState?: {
    holds: string[]
    serviceBlocks?: string[]
    reserved: { part: string; store: string; qty: number }[]
    meters: { plant: string; serial: string; old: number; reading: number; ref: string }[]
  }
  hr?: import('./enterprise/people.ts').HR
  transfers?: import('./enterprise/exchange.ts').Transfer[]
  categories?: import('./enterprise/catalog.ts').Branch[]
  makes?: import('./enterprise/makes.ts').Make[]
  levels?: Record<string, import('./enterprise/makes.ts').Level[]>
  plantTypes?: PlantType[]
  office?: import('./enterprise/access').Office
  projects: Project[]
  owners: Person[]
  drivers: Person[]
  vehicles: Vehicle[]
  runs: Run[]
  fuel: Fuel[]
  jobs: Job[]
  stores: Store[]
  parts: Part[]
  moves: Movement[]
  // Derived for scoped views only. A vehicle may cost one project and draw stock from another.
  stockLedger?: Movement[]
  manager: string
}
export const uid = () => crypto.randomUUID()
import { day, round } from './domain/values.ts'
export { day, round }
export const at = (d: string, h = 12) => new Date(d + 'T' + String(h).padStart(2, '0') + ':00:00+05:30')
export const shift = (d: string, n: number) => day(new Date(+at(d) + n * 86400000))
export const first = (d: string, n = 0) =>
  day(new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1 + n, 1, 6)))
export const stamp = (s: string) =>
  new Date(s).toLocaleTimeString('en-GB', {
    timeZone: 'Asia/Colombo',
    hour: '2-digit',
    minute: '2-digit',
  })
export const nice = (s: string) =>
  at(s.slice(0, 10)).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Colombo',
  })
export const amount = (r: Run) => round((r.to ?? r.from) - r.from)
export const value = (f: Fuel) => round(f.qty * f.price)
export const stock = (db: Db, p: string, s: string) =>
  (db.stockLedger ?? db.moves).reduce(
    (n, m) =>
      m.part !== p
        ? n
        : n +
          (m.store === s
            ? m.action === 'Receive' || m.action === 'Adjustment'
              ? m.qty
              : -m.qty
            : m.target === s
              ? m.qty
              : 0),
    0,
  )
export const active = (db: Db, id: string) =>
  db.runs.find((r) => r.vehicle === id && r.state === 'Running')
export const status = (db: Db, v: Vehicle) =>
  active(db, v.id)
    ? 'Running'
    : db.controlState?.holds.includes(v.id) ||
        db.jobs.some((j) => j.vehicle === v.id && j.status === 'In progress')
      ? 'Maintenance'
      : v.project
        ? 'Available'
        : 'Unassigned'
export const eligible = (r: Run, now = day()) => r.state === 'Pending' && !!r.end && day(r.end) < now
export const meteredHours = (r: Run, time = new Date()) => round((+time - +new Date(r.start)) / 3600000)
export const get = <T extends { id: string }>(a: T[], id: string) => a.find((row) => row.id === id)!
function check(ok: unknown, reason: string): asserts ok {
  if (!ok) throw new Error(reason)
}
function positive(n: number) {
  check(Number.isFinite(n) && n > 0, 'Enter a positive amount.')
}
export function allocate(db: Db, id: string, project: string) {
  check(!db.controlState?.holds.includes(id), 'Equipment on safety hold.')
  check(
    !db.office?.entries.some((x) => x.kind === 'disposal' && x.vehicle === id && x.state === 'Approved'),
    'Disposed vehicle',
  )
  const v = get(db.vehicles, id)
  registered(db, v)
  check(
    project === v.project ||
      !db.office?.entries.some((x) => x.kind === 'custody' && x.vehicle === id && x.state === 'Issued'),
    'Return the asset before reassignment.',
  )
  check(!active(db, id), 'End the current run before reallocating this vehicle.')
  check(!project || get(db.projects, project), 'Choose a project.')
  const cfg = get(db.projects, project)?.profile
  if (cfg && project !== v.project) {
    check(cfg.phase !== 'Completed' && cfg.phase !== 'On hold', 'Project is closed to new allocations.')
    check(!v.owner || cfg.hire, 'Hired plant is disabled for this project.')
    check(
      !cfg.maxPlant || db.vehicles.filter((x) => x.project === project).length < cfg.maxPlant,
      'Project plant limit reached.',
    )
  }
  v.project = project
}
export function startRun(
  db: Db,
  id: string,
  driver: string,
  reading: number,
  note: string,
  now = new Date(),
) {
  const v = get(db.vehicles, id)
  registered(db, v)
  check(v && status(db, v) === 'Available', 'Choose an available vehicle allocated to a project.')
  const cfg = get(db.projects, v.project)?.profile
  check(!cfg || cfg.phase === 'Active', 'Project must be active to start a run.')
  check(get(db.drivers, driver), 'Choose a driver.')
  check(
    !db.runs.some((r) => r.driver === driver && r.state === 'Running'),
    'This driver already has an open run.',
  )
  check(
    reading >= v.meter && Number.isFinite(reading),
    'Start reading cannot be below the last reading.',
  )
  checkClearance(db, v, driver, new Date(+now + 330 * 60000).toISOString().slice(0, 16))
  const slot = new Date(+now + 330 * 60000).toISOString().slice(0, 16)
  const booking = db.office?.entries.find(
    (x) =>
      x.kind === 'booking' &&
      !x.run &&
      !x.unused &&
      x.start <= slot &&
      slot < x.end &&
      (x.vehicle === id || x.driver === driver),
  )
  check(
    !booking || (booking.vehicle === id && booking.driver === driver && booking.project === v.project),
    'Vehicle or driver reserved for another booking',
  )
  const { project, owner, charge, unit } = v
  const agreement = db.office?.entries.find(
    (x) => x.kind === 'contract' && x.vehicle === id && x.start <= day(now) && x.end >= day(now),
  )
  const hire = agreement ? +agreement.rate : v.hire
  db.runs.unshift({
    id: uid(),
    vehicle: id,
    driver,
    project,
    owner,
    start: now.toISOString(),
    from: reading,
    unit,
    charge,
    hire,
    note,
    state: 'Running',
    booking: booking?.id,
    contract: agreement?.id,
    included: agreement?.fuelPolicy === 'Included',
  })
  if (booking) {
    booking.run = db.runs[0].id
    booking.state = 'Used'
  }
  v.meter = reading
}
export function endRun(
  db: Db,
  id: string,
  driver: string,
  reading: number,
  note: string,
  now = new Date(),
) {
  const r = active(db, id)
  check(r && r.driver === driver, 'Scan the vehicle and select its current driver.')
  check(+now >= +new Date(r.start), 'The end time precedes the start time.')
  check(Number.isFinite(reading) && reading > r.from, 'End reading must exceed the start reading.')
  for (const x of db.office?.entries ?? [])
    if (x.kind === 'abort' && x.run === r.id && x.state === 'Requested') x.state = 'Withdrawn'
  r.to = reading
  r.end = now.toISOString()
  r.note = note
  r.state = 'Pending'
  get(db.vehicles, id).meter = reading
}
export function review(
  db: Db,
  id: string,
  decision: 'Approved' | 'Returned',
  reason: string,
  now = new Date(),
) {
  const r = get(db.runs, id)
  check(eligible(r, day(now)), 'Only pending runs closed before today can be reviewed.')
  check(decision === 'Approved' || reason.trim(), 'Give a reason to return this run.')
  check(db.manager.trim(), 'Enter the supervisor name in Settings.')
  r.review = db.manager
  r.reviewed = now.toISOString()
  r.reason = reason
  r.state = decision
}
export function resubmit(db: Db, id: string, to: number, note: string) {
  const r = get(db.runs, id),
    v = get(db.vehicles, r.vehicle)
  check(r.state === 'Returned' && note.trim(), 'Explain the correction in the notes.')
  const next = db.runs
    .filter((x) => x.vehicle === v.id && x.start > r.start)
    .sort((a, b) => a.start.localeCompare(b.start))[0]
  check(
    Number.isFinite(to) && to > r.from && (!next || to <= next.from),
    'Enter a valid end reading within the next start reading.',
  )
  if (!next) v.meter = to
  r.to = to
  r.note = note
  r.state = 'Pending'
}
export function setCapacity(p: Project, cap: number) {
  positive(cap)
  check(cap >= p.level, 'Capacity cannot be less than current stock.')
  p.cap = cap
}
export function fuelEntry(
  db: Db,
  project: string,
  vehicle: string,
  source: Fuel['source'],
  qty: number,
  price: number,
  date = day(),
  run = '',
) {
  const p = get(db.projects, project),
    v = get(db.vehicles, vehicle)
  const linked = get(db.runs, run)
  const current = db.office?.entries.find(
    (x) => x.kind === 'contract' && x.vehicle === vehicle && x.start <= date && x.end >= date,
  )
  check(
    !run ||
      (linked &&
        linked.state !== 'Cancelled' &&
        linked.vehicle === vehicle &&
        linked.project === project &&
        linked.owner === v.owner),
    'Select a matching active or completed run',
  )
  check(p, 'Choose a project.')
  positive(qty)
  positive(price)
  if (source === 'Refill') {
    check(round(p.level + qty) <= p.cap, 'Not enough free tank capacity.')
    p.level = round(p.level + qty)
  } else {
    registered(db, v)
    check(v && v.project === project, 'Select a vehicle allocated to this project.')
    check(source !== 'Owner' || v.owner, 'Owner-paid fuel requires a hired vehicle.')
    if (source === 'Tank') {
      check(qty <= p.level, 'Insufficient fuel in this project tank.')
      p.level = round(p.level - qty)
    }
  }
  db.fuel.unshift({
    id: uid(),
    day: date,
    project,
    vehicle: source === 'Refill' ? '' : vehicle,
    owner: source === 'Refill' ? '' : v.owner,
    source,
    run,
    contract: linked ? linked.contract : current?.id,
    included: source !== 'Refill' && (linked ? !!linked.included : current?.fuelPolicy === 'Included'),
    qty,
    price,
  })
}
export function move(
  db: Db,
  part: string,
  store: string,
  action: Movement['action'],
  qty: number,
  target = '',
  vehicle = '',
  date = day(),
  lot = '',
) {
  const item = get(db.parts, part),
    v = get(db.vehicles, vehicle)
  check(item && get(db.stores, store), 'Select an item and store.')
  positive(qty)
  check(Number.isInteger(qty), 'Enter a whole quantity.')
  if (action !== 'Receive')
    check(stock(db, part, store) >= qty, 'Insufficient stock at the selected store.')
  if (action === 'Transfer') {
    check(get(db.stores, target) && store !== target, 'Choose a different destination store.')
    check(
      get(db.stores, store).project === get(db.stores, target).project,
      'Use Project transfers for cross-project movements.',
    )
  }
  if (action === 'Issue') registered(db, v)
  const approval =
    action !== 'Receive' && checkLot(db, part, store, lot, qty, action === 'Issue' ? vehicle : '', date)
  db.moves.unshift({
    ...lotFields(db, lot),
    id: uid(),
    day: date,
    part,
    store,
    action,
    qty,
    price: item.price,
    target: action === 'Transfer' ? target : '',
    vehicle: action === 'Issue' ? vehicle : '',
    project: action === 'Issue' ? v.project : get(db.stores, store).project || '',
  })
  if (approval) approval.issue = db.moves[0].id
}
export function beginJob(db: Db, id: string) {
  const j = get(db.jobs, id),
    v = get(db.vehicles, j.vehicle)
  registered(db, v)
  check(
    !db.office?.entries.some(
      (x) => x.kind === 'custody' && x.vehicle === j.vehicle && x.state === 'Issued',
    ),
    'Return the asset before service.',
  )
  check(
    // A dispatch hold must still allow the jobs needed for handback.
    j.status === 'Scheduled' &&
      !active(db, v.id) &&
      !(db.controlState?.serviceBlocks ?? db.controlState?.holds)?.includes(v.id) &&
      !db.jobs.some((other) => other.vehicle === v.id && other.status === 'In progress'),
    'End the open run or existing service first.',
  )
  j.status = 'In progress'
  j.project = v.project
}
export function finishJob(db: Db, id: string, cost: number) {
  const j = get(db.jobs, id)
  check(
    j.status === 'In progress' && Number.isFinite(cost) && cost >= 0,
    'Check the service status and cost.',
  )
  j.status = 'Completed'
  j.done = day()
  j.cost = cost
  const plan = db.office?.entries.find((x) => x.kind === 'plan' && x.job === id)
  if (plan && !plan.successor) {
    const next = uid(),
      v = get(db.vehicles, j.vehicle)
    const interval =
      Number(plan.intervalDays) ||
      Math.max(1, Math.ceil((Date.parse(plan.due) - Date.parse(plan.date)) / 86400000))
    db.office!.entries.unshift({
      id: next,
      kind: 'plan',
      date: day(),
      by: plan.by,
      project: v.project,
      vehicle: v.id,
      base: String(v.meter),
      title: plan.title,
      hours: plan.hours,
      distance: plan.distance,
      due: shift(day(), interval),
      intervalDays: String(interval),
      previous: plan.id,
      state: 'Monitoring',
    })
    plan.successor = next
    plan.state = 'Completed'
  }
}
export type Scope = { from?: string; until?: string; vehicle?: string; project?: string; owner?: string }
export function stats(db: Db, s: Scope = {}) {
  const within = (x: { vehicle: string; project: string; owner?: string }, d: string) =>
    (!s.vehicle || s.vehicle === x.vehicle) &&
    (!s.project || s.project === x.project) &&
    (!s.owner || x.owner === s.owner) &&
    (!s.from || d >= s.from) &&
    (!s.until || d <= s.until)
  let revenue = 0,
    gross = 0,
    deduction = 0,
    fuel = 0,
    service = 0,
    parts = 0,
    km = 0,
    hr = 0,
    litres = 0,
    count = 0
  for (const r of db.runs) {
    if (r.state !== 'Approved' || !within(r, day(r.start))) continue
    const n = amount(r)
    revenue += round(n * r.charge)
    gross += round(n * r.hire)
    count++
    if (r.unit === 'KM') km += n
    else hr += n
  }
  for (const f of db.fuel) {
    if (f.void || f.source === 'Refill' || !within(f, f.day)) continue
    litres += f.qty
    if (f.source === 'Owner') continue
    fuel += value(f)
    if (f.owner && !f.included) deduction += value(f)
  }
  for (const j of db.jobs) if (j.done && within(j, j.done)) service += j.cost
  for (const m of db.moves) if (m.action === 'Issue' && within(m, m.day)) parts += round(m.qty * m.price)
  const payable = round(gross - deduction),
    cost = round(fuel + payable + service + parts),
    profit = round(revenue - cost)
  return {
    revenue: round(revenue),
    gross: round(gross),
    deduction: round(deduction),
    payable,
    fuel: round(fuel),
    service: round(service),
    parts: round(parts),
    cost,
    profit,
    roi: cost ? round((profit * 100) / cost) : null,
    km: round(km),
    hr: round(hr),
    litres: round(litres),
    count,
  }
}
export const qrText = (kind: 'driver' | 'vehicle', id: string) => 'fleetops:v1:' + kind + ':' + id
export function resolveCode(db: Db, code: string) {
  let s = code.trim().toLowerCase()
  if (s.startsWith('{')) {
    try {
      const payload = JSON.parse(code)
      s = String(payload.registrationNumber || payload.plate || '')
        .trim()
        .toLowerCase()
    } catch {
      throw Error('Invalid legacy QR')
    }
  }

  const v = db.vehicles.find(
    (v) =>
      qrText('vehicle', v.qr || v.id).toLowerCase() === s ||
      v.plate.toLowerCase() === s ||
      v.plantNo?.toLowerCase() === s,
  )
  if (v) return { vehicle: v.id, driver: active(db, v.id)?.driver || '' }
  const d = db.drivers.find((d) => qrText('driver', d.qr || d.id).toLowerCase() === s)
  if (d)
    return {
      driver: d.id,
      vehicle: db.runs.find((r) => r.driver === d.id && r.state === 'Running')?.vehicle || '',
    }
  throw new Error('Code not recognized. Use a GeneX FleetOps QR code or exact plate number.')
}
