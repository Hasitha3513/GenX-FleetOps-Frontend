import { day, get, round, uid, type Db } from '../domain.ts'
import { can, canAct, ensure, records, type Actor, type Entry } from './access.ts'
import { checkLot, lotQuantity } from './lots.ts'
import { adjust, free } from './supply.ts'
import { isClosed } from './periods.ts'
import { storage } from './projectConfig.ts'

export const duties = ['request', 'approve', 'dispatch', 'receive'] as const
export type Duty = (typeof duties)[number]
export type Routing = Record<Duty, string>
type Step =
  | 'Destination review'
  | 'Source review'
  | 'Approved'
  | 'In transit'
  | 'Received'
  | 'Rejected'
  | 'Cancelled'
export type Draft = {
  source: string
  destination: string
  from: string
  to: string
  part: string
  lot: string
  qty: number
  reason: string
  due: string
  mode: 'Request' | 'Offer'
  kind: 'Stock' | 'Fuel'
}
export type Transfer = Draft & {
  id: string
  ref: string
  title: string
  origin: string
  target: string
  grade: string
  maker: string
  state: Step
  received: number
  rate: number
  events: {
    at: string
    actor: string
    name: string
    action: string
    note: string
    amount?: number
    movement?: string
  }[]
}
export const remaining = (t: Transfer) => round(t.qty - t.received)
const validQty = (n: number) => Number.isFinite(n) && n > 0 && round(n) === n
export const live = (t: Transfer) => !['Received', 'Rejected', 'Cancelled'].includes(t.state)
export function eligibleFor(d: Db, a: Actor, site: string, duty: Duty) {
  return (
    !!a &&
    a.company === 'FleetOps' &&
    !['Driver', 'Owner'].includes(a.role) &&
    (!a.project || a.project === site) &&
    can(a, d, 'transfers') &&
    canAct(a, d, duty === 'approve' ? 'approve' : 'post')
  )
}
export function setRouting(d: Db, admin: Actor, id: string, r: Routing) {
  ensure(
    admin.company === 'FleetOps' &&
      admin.role === 'Administrator' &&
      !admin.project &&
      canAct(admin, d, 'post'),
    'Super Admin only',
  )
  const p = get(d.projects, id)
  ensure(p, 'Unknown project')
  for (const k of duties)
    ensure(eligibleFor(d, get(d.office!.accounts, r[k]), id, k), 'Choose eligible staff for ' + k)
  ensure(r.request !== r.approve, 'Requester and approver must differ.')
  p.routing = { request: r.request, approve: r.approve, dispatch: r.dispatch, receive: r.receive }
}
export function participants(d: Db, t: Pick<Draft, 'source' | 'destination' | 'mode'>) {
  const src = get(d.projects, t.source)?.routing,
    dst = get(d.projects, t.destination)?.routing
  return {
    maker: (t.mode === 'Request' ? dst : src)?.request,
    first: dst?.approve,
    second: src?.approve,
    send: src?.dispatch,
    accept: dst?.receive,
  }
}
export function currentDuty(t: Transfer): [string, Duty] | null {
  switch (t.state) {
    case 'Destination review':
      return [t.destination, 'approve']
    case 'Source review':
      return [t.source, 'approve']
    case 'Approved':
      return [t.source, 'dispatch']
    case 'In transit':
      return [t.destination, 'receive']
    default:
      return null
  }
}
function authorized(d: Db, a: Actor, id: string, k: Duty) {
  return eligibleFor(d, a, id, k) && get(d.projects, id)?.routing?.[k] === a.id
}
function tank(d: Db, id: string, site: string) {
  const p = get(d.projects, site)
  ensure(p, 'Unknown project')
  const t = storage(d, p).tanks.find((t) => (t.id || 'main') === id)
  ensure(t && t.grade !== 'Unspecified', 'Select a tank with a configured fuel grade.')
  return t
}
function store(d: Db, id: string, site: string) {
  const s = get(d.stores, id)
  ensure(s && s.project === site, 'Store does not belong to this project.')
  return s
}
export function routesReady(d: Db, v: Draft) {
  const r = participants(d, v)
  ensure(
    r.first && r.second && r.send && r.accept && r.maker,
    'Set transfer responsibilities at both projects.',
  )
  ensure(
    r.first !== r.second && ![r.first, r.second].includes(r.maker),
    'Choose two different approvers, independent of the requester.',
  )
  ensure(r.send !== r.accept, 'Choose different people for dispatch and receipt.')
  for (const [site, key] of [
    [v.source, 'dispatch'],
    [v.destination, 'receive'],
    [v.source, 'approve'],
    [v.destination, 'approve'],
  ] as const) {
    const id = get(d.projects, site).routing![key]
    ensure(eligibleFor(d, get(d.office!.accounts, id), site, key), 'Update staff permissions for ' + key)
  }
}
function available(d: Db, t: Transfer) {
  if (t.kind === 'Fuel') {
    const from = tank(d, t.from, t.source),
      to = tank(d, t.to, t.destination)
    ensure(t.grade === from.grade && t.grade === to.grade, 'Fuel grades must match.')
    ensure(from.level >= t.qty, 'Insufficient fuel.')
    ensure(to.free >= t.qty, 'Insufficient destination capacity.')
  } else {
    store(d, t.from, t.source)
    store(d, t.to, t.destination)
    ensure(get(d.parts, t.part) && free(d, t.part, t.from) >= t.qty, 'Insufficient unreserved stock.')
    checkLot(d, t.part, t.from, t.lot, t.qty)
  }
}
function log(t: Transfer, a: Actor, action: string, note: string, amount?: number, movement?: string) {
  t.events.push({
    at: new Date().toISOString(),
    actor: a.id,
    name: a.name,
    action,
    note,
    amount,
    movement,
  })
}
export function requestTransfer(d: Db, a: Actor, v: Draft) {
  ensure(
    ['Request', 'Offer'].includes(v.mode) && ['Stock', 'Fuel'].includes(v.kind),
    'Invalid transfer mode.',
  )
  ensure(v.source !== v.destination && v.source && v.destination, 'Choose two different projects.')
  const site = v.mode === 'Request' ? v.destination : v.source
  ensure(authorized(d, a, site, 'request'), 'Only the assigned requester can initiate this transfer.')
  routesReady(d, v)
  ensure(
    validQty(v.qty) && v.reason.trim() && (!v.due || day(v.due) === v.due),
    'Enter quantity, reason and a valid date.',
  )
  const src = get(d.projects, v.source),
    dst = get(d.projects, v.destination)
  const fuel = v.kind === 'Fuel'
  const from = fuel ? tank(d, v.from, v.source) : store(d, v.from, v.source)
  const to = fuel ? tank(d, v.to, v.destination) : store(d, v.to, v.destination)
  const grade = fuel ? tank(d, v.from, v.source).grade : ''
  const part = get(d.parts, v.part)
  ensure(fuel || part, 'Choose an item.')
  const batch = v.lot && records(d, 'batch').find((x) => x.id === v.lot)
  const id = uid()
  const t: Transfer = {
    ...v,
    id,
    ref: 'TR-' + id.slice(0, 8).toUpperCase(),
    part: fuel ? '' : v.part,
    lot: fuel ? '' : v.lot,
    grade,
    title: fuel ? grade + ' · L' : part.sku + ' · ' + part.name + (batch ? ' · ' + batch.ref : ''),
    origin: src.name + ' / ' + from.name,
    target: dst.name + ' / ' + to.name,
    maker: a.id,
    state: 'Destination review',
    received: 0,
    rate: 0,
    events: [],
  }
  available(d, t)
  log(t, a, v.mode, v.reason.trim())
  ;(d.transfers ??= []).unshift(t)
  return t
}
export type Action = 'Approve' | 'Reject' | 'Dispatch' | 'Receive' | 'Cancel'
export function act(d: Db, a: Actor, id: string, action: Action, note: string, amount = 0, price = 0) {
  const t = get(d.transfers || [], id)
  ensure(t && live(t), 'Transfer already closed.')
  const pending = currentDuty(t)!
  ensure(pending, 'Unknown transfer state.')
  ensure(note.trim(), 'Enter a reference or reason.')
  if (action === 'Cancel') {
    ensure(
      t.state !== 'In transit' &&
        t.maker === a.id &&
        eligibleFor(d, a, t.mode === 'Request' ? t.destination : t.source, 'request'),
      'Cannot cancel after dispatch or on behalf of others.',
    )
    t.state = 'Cancelled'
    log(t, a, action, note)
    return
  }
  const [site, duty] = pending
  ensure(authorized(d, a, site, duty), 'Only the currently assigned ' + duty + ' officer may act.')
  if (duty === 'approve') {
    ensure(action === 'Approve' || action === 'Reject', 'Approval required.')
    ensure(
      a.id !== t.maker && !t.events.some((e) => e.action === 'Approve' && e.actor === a.id),
      'Independent approval required.',
    )
    if (action === 'Reject') t.state = 'Rejected'
    else {
      available(d, t)
      t.state = t.state === 'Destination review' ? 'Source review' : 'Approved'
    }
    log(t, a, action, note)
    return
  }
  const send = duty === 'dispatch'
  ensure(action === (send ? 'Dispatch' : 'Receive'), 'Unexpected transfer step.')
  ensure(!isClosed(d, day().slice(0, 7), site), 'Project period closed.')
  if (send) {
    ensure(
      get(d.projects, t.destination).routing?.receive !== a.id,
      'Dispatch and receipt must be independent.',
    )
    available(d, t)
    amount = t.qty
  } else {
    ensure(
      !t.events.some((x) => x.action === 'Dispatch' && x.actor === a.id),
      'Dispatcher cannot confirm receipt.',
    )
    ensure(
      !t.events.some(
        (e) => e.action === 'Receive' && e.note.toLowerCase() === note.trim().toLowerCase(),
      ),
      'Use a unique receipt reference for each arrival.',
    )
    ensure(validQty(amount) && amount <= remaining(t), 'Receipt exceeds the outstanding amount.')
  }
  let movement = ''
  if (t.kind === 'Stock') {
    const location = send ? t.from : t.to
    store(d, location, site)
    adjust(
      d,
      {
        id: t.id,
        by: a.id,
        date: day(),
        state: t.state,
        kind: 'interProject',
        store: location,
        part: t.part,
        project: site,
        lot: t.lot,
      } as Entry,
      send ? -amount : amount,
      location,
      '',
      send ? 0 : t.rate,
    )
    const m = d.moves[0]
    m.transfer = t.id
    movement = m.id
    if (send) t.rate = m.price
  } else {
    const location = send ? t.from : t.to
    const current = tank(d, location, site)
    ensure(current.grade === t.grade, 'Tank grade changed.')
    ensure(send || current.free >= amount, 'Insufficient destination capacity.')
    const level = round(current.level + (send ? -amount : amount))
    const x = location === 'main' ? undefined : get(records(d, 'tank'), location)
    if (send) {
      const rate = x ? +x.price : price
      ensure(validQty(rate), 'Enter a positive dispatch value per litre.')
      t.rate = rate
    }
    if (x) {
      if (!send) x.price = String(round((current.level * +x.price + amount * t.rate) / level))
      x.level = String(level)
    } else get(d.projects, site).level = level
  }
  if (send) t.state = 'In transit'
  else {
    t.received = round(t.received + amount)
    if (!remaining(t)) t.state = 'Received'
  }
  log(t, a, action, note.trim(), amount, movement)
}
// Only location names, compatible SKUs and available quantities cross the site boundary.
export function directory(d: Db, a: Actor) {
  if (!can(a, d, 'transfers') || !d.projects.some((p) => authorized(d, a, p.id, 'request'))) return []
  return d.projects
    .filter((p) => p.routing)
    .map((p) => ({
      id: p.id,
      name: p.name,
      request: authorized(d, a, p.id, 'request'),
      stores: d.stores
        .filter((s) => s.project === p.id)
        .map((s) => ({
          id: s.id,
          name: s.name,
          items: d.parts.flatMap((part) => {
            const limit = free(d, part.id, s.id)
            if (limit <= 0) return []
            const lots = records(d, 'batch').filter(
              (x) => x.part === part.id && (!x.expiry || x.expiry >= day()),
            )
            return [{ id: '', ref: 'Unbatched' }, ...lots]
              .map((l) => ({
                part: part.id,
                lot: l.id,
                name: part.sku + ' · ' + part.name + ' · ' + l.ref,
                qty: Math.min(limit, lotQuantity(d, part.id, s.id, l.id)),
              }))
              .filter((x) => x.qty > 0)
          }),
        })),
      tanks: storage(d, p)
        .tanks.filter((t) => t.grade !== 'Unspecified')
        .map((t) => ({ ...t, id: t.id || 'main' })),
    }))
}
