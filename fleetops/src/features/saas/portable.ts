import { validate } from '../../enterprise/restore.ts'
import {
  seats,
  check,
  uid,
  validSession,
  effective,
  modules,
  type Platform,
  type Company,
  type Plan,
  type Fields,
} from './model.ts'
import { ownerMember } from './adminLogin.ts'
import { principal } from './company.ts'
import {
  snapshot,
  discardSnapshot,
  readDirectory,
  remember,
  saveDirectory,
  type Snapshot,
} from '../../services/storage/tenants.ts'

const enc = new TextEncoder()
const magic = enc.encode('GENEX-FLEETOPS-1\n')
const limit = 256 * 1024 * 1024
export type Archive = {
  version: 1
  created: string
  company: Company
  plan: Plan
  events: Fields[]
  live: Snapshot
}
export function capture(data: Platform, c: Company, live: Snapshot): Archive {
  const plan = data.plans.find((p) => p.name === c.plan)
  check(plan, 'Company plan missing.')
  return structuredClone({
    version: 1,
    created: new Date().toISOString(),
    company: c,
    plan,
    events: data.events.filter((e) => e.company === c.id),
    live,
  })
}
function verifyArchive(a: Archive, code: string) {
  check(a?.version === 1 && Number.isFinite(Date.parse(a.created)), 'Unsupported backup version.')
  const c = a.company
  check(
    c?.code === code && typeof c.name === 'string' && c.name.trim() && typeof c.id === 'string',
    'This file belongs to another company. Select the matching company first.',
  )
  check(
    c.profile &&
      [c.members, c.owners, c.roles, c.rules, c.units, c.disabled, c.items, a.events].every(
        Array.isArray,
      ) &&
      c.owners[0]?.name &&
      a.events.every((e) => e.company === c.id),
    'Invalid company directory.',
  )
  check(
    ['Active', 'Trial', 'Grace', 'Read only'].includes(c.status) &&
      new Set(c.members.map((m) => m.login)).size === c.members.length &&
      c.members.every(
        (m) =>
          m.login &&
          m.login !== 'platform' &&
          typeof m.role === 'string' &&
          Number.isSafeInteger(m.epoch),
      ),
    'Invalid membership data.',
  )
  const owner = ownerMember(c)
  check(
    owner?.active && !owner.adminLogin?.temporary && principal(c) !== 'Pending',
    'The original company must have an active owner.',
  )
  check(
    a.plan?.name === c.plan &&
      Array.isArray(a.plan.modules) &&
      a.plan.modules.every((k) => Object.hasOwn(modules, k)),
    'Invalid plan.',
  )
  check(Number.isSafeInteger(a.live?.revision) && a.live.revision > 0, 'Missing ERP revision.')
  validate(structuredClone(a.live.db))
  return a
}
async function fileKey(password: string, salt: Uint8Array<ArrayBuffer>) {
  check(
    password.length >= 12 && password.length <= 256 && password.trim() === password,
    'Use 12–256 characters without spaces at either end.',
  )
  const material = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, [
    'deriveKey',
  ])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', iterations: 600000, salt },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}
export async function seal(a: Archive, password: string) {
  verifyArchive(a, a.company.code)
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12))
  const bytes = enc.encode(JSON.stringify(a))
  check(bytes.length + magic.length + 44 <= limit, 'This backup exceeds the 256 MB file limit.')
  const body = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: magic },
    await fileKey(password, salt),
    bytes,
  )
  const file = new Uint8Array(magic.length + 28 + body.byteLength)
  file.set(magic)
  file.set(salt, magic.length)
  file.set(iv, magic.length + 16)
  file.set(new Uint8Array(body), magic.length + 28)
  return file
}
export async function unseal(file: Uint8Array<ArrayBuffer>, password: string, code: string) {
  const n = magic.length
  check(
    file.byteLength <= limit && file.length > n + 44 && magic.every((x, i) => file[i] === x),
    'Select a valid GeneX FleetOps .fleetops file (up to 256 MB).',
  )
  const key = await fileKey(password, file.slice(n, n + 16))
  let a: Archive
  try {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: file.slice(n + 16, n + 28), additionalData: magic },
      key,
      file.slice(n + 28),
    )
    a = JSON.parse(new TextDecoder().decode(plain), (k, v) => {
      if (['__proto__', 'prototype', 'constructor'].includes(k)) throw Error('Invalid object')
      return v
    })
  } catch {
    throw Error('Incorrect backup password or damaged file. No records changed.')
  }
  return verifyArchive(a, code)
}
export async function fingerprint(a: Archive) {
  const hash = await crypto.subtle.digest(
    'SHA-256',
    enc.encode(JSON.stringify([a.company, a.plan, a.events, a.live])),
  )
  return Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join('')
}
export function ownerGuard(d: Platform, c: Company) {
  const session = JSON.parse(remember() || 'null')
  const m = ownerMember(c)
  check(
    session &&
      validSession(c, session) &&
      m &&
      session.login === m.login &&
      !m.project &&
      !m.employee &&
      readDirectory() === JSON.stringify(d),
    'Sign in again as the company owner. The session or company data changed.',
  )
}
export function restoreDirectory(d: Platform, current: Company, a: Archive, id: string) {
  verifyArchive(a, current.code)
  check(
    !d.companies.some((t) => t.id === id) &&
      d.companies.some((t) => t.id === current.id && t.code === current.code),
    'Invalid destination.',
  )
  check(effective(current) !== 'Read only', 'Restore requires a writable company.')
  const next = structuredClone(d),
    c = structuredClone(a.company)
  const plan = next.plans.find((p) => p.name === c.plan)
  if (!plan) next.plans.push(structuredClone(a.plan))
  else
    check(
      plan.fleet >= a.live.db.vehicles.length &&
        plan.users >= seats(c) &&
        a.plan.modules.every((k) => plan.modules.includes(k)),
      'Destination plan is incompatible. Check subscription limits.',
    )
  c.id = id
  delete c.liveKey
  c.size = a.live.db.vehicles.length
  c.members.forEach((m) => m.epoch++)
  c.items = c.items.filter((i) => i.kind !== 'Snapshot')
  for (const i of c.items)
    if (i.kind === 'Ticket' && i.status === 'Granted') {
      i.status = 'Revoked'
      i.expires = '0'
    }
  next.companies = next.companies.map((t) => (t.id === current.id ? c : t))
  next.events = [
    {
      company: id,
      login: ownerMember(c)!.login,
      action: 'Restored portable backup',
      at: new Date().toISOString(),
    },
    ...a.events.map((e) => ({ ...e, company: id })),
    ...next.events.filter((e) => e.company !== current.id),
  ]
  next.rev++
  return next
}
// Write an isolated database first. A failed directory change leaves the old database selected.
export async function restoreFile(d: Platform, current: Company, a: Archive, revision: number) {
  ownerGuard(d, current)
  const id = uid()
  const next = restoreDirectory(d, current, a, id)
  await snapshot(id, (old) => {
    check(!old, 'Restore destination already exists.')
    return { revision: a.live.revision + 1, db: structuredClone(a.live.db) }
  })
  try {
    const staged = await snapshot(id)
    check(
      staged && JSON.stringify(staged.db) === JSON.stringify(a.live.db),
      'Could not verify staged records.',
    )
    const old = await snapshot(current.id, undefined, current.liveKey)
    check(old?.revision === revision, 'Local records changed. Review the file again.')
    ownerGuard(d, current)
    saveDirectory(JSON.stringify(next), JSON.stringify(d))
  } catch (error) {
    // This isolated destination was never published. Keep the original company untouched.
    await discardSnapshot(id, 'live').catch(() => {})
    throw error
  }
  try {
    remember('')
  } catch {
    // Already published. The old tenant ID is invalid and the caller redirects to sign-in.
  }
}
