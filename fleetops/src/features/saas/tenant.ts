import { attach } from './controls/operations.ts'
import { state as controlContext } from './controls/core.ts'
import { free } from '../../enterprise/supply.ts'
import { authenticate } from './adminLogin.ts'
import { permits, available } from './modes.ts'
import { alertOwner } from './insights.ts'
import { snapshot, readDirectory, saveDirectory, remember } from '../../services/storage/tenants.ts'
import {
  modules,
  provisioned,
  type Member,
  today,
  type Company,
  check,
  type Platform,
  type Session,
  validSession,
  effective,
} from './model.ts'
import { demo, empty } from '../../seed.ts'
import { examples } from '../../enterprise/samples.ts'
import { prepare, register } from '../../enterprise/plants.ts'
import { preparePeople } from '../../enterprise/people.ts'

export function seed(c: Company) {
  const sample = c.id.startsWith('fo-')
  const d = sample ? demo() : prepare(empty())
  d.manager = c.name
  if (!sample && permits(c, 'customers')) workshop(d)
  if (sample) {
    for (const group of [d.projects, d.stores, d.drivers, d.owners])
      for (const row of group) row.name = c.code.toUpperCase() + ' · ' + row.name
    examples(d)
    const target = [150, 85, 65, 120, 200, 48][Number(c.id.slice(-1)) - 1]
    for (let i = d.vehicles.length; i < target; i++) {
      const v = d.vehicles[i % 9]
      const brand = d.makes!.find(
        (x) => x.type === v.typeId && x.enabled && x.models.some((y) => y.enabled),
      )!
      const x = register(d, v.typeId!, {
        plate: c.code + '-EQ-' + (10000 + i),
        brandId: brand.id,
        modelId: brand.models.find((x) => x.enabled)!.id,
        model: v.model,
        meter: i * 5,
        unit: v.unit,
        owner: '',
        charge: v.charge,
        hire: 0,
      })
      x.project = d.projects[i % 4].id
    }
  }
  preparePeople(d)
  if (sample)
    for (const [k, title] of [
      ['hr', 'HR Manager'],
      ['store', 'Storekeeper'],
      ['director', 'Director'],
    ]) {
      d.hr!.people.push({
        id: 'staff-' + k,
        name: c.code.toUpperCase() + ' ' + title,
        code: 'FO-' + k,
        driver: '',
        status: 'Active',
        department: 'Operations',
        title,
        project: '',
        salary: '0',
        allowance: '0',
        rate: '0',
        annual: '14',
      })
    }
  return d
}
export function workshop(db: import('../../domain.ts').Db) {
  const id = 'garage-main'
  if (!db.projects.some((p) => p.id === id))
    db.projects.push({ id, name: 'Main workshop', site: 'Service centre', cap: 0, level: 0 })
  if (!db.stores.some((s) => s.project === id))
    db.stores.push({
      id: 'garage-parts',
      name: 'Parts counter',
      project: id,
      site: 'Main workshop',
      keeper: '',
    })
  return id
}
export async function loadTenant(c: Company) {
  check(c.status !== 'Draft', 'Finish provisioning first.')
  if (c.liveKey) {
    const saved = await snapshot(c.id, undefined, c.liveKey)
    check(saved, 'Restored records unavailable. Check browser storage before continuing.')
    return saved!
  }
  return ((await snapshot(c.id)) ??
    (await snapshot(c.id, (previous) => previous ?? { revision: 1, db: seed(c) })))!
}

import { companySession, resolveCompany } from './company.ts'
import { grants, enabled } from './policy.ts'
import type { Db } from '../../domain.ts'
import { setup, type Actor } from '../../enterprise/access.ts'

export function bind(data: Platform, s: Session, db: Db) {
  const c = data.companies.find((t) => t.id === s.id)
  check(c && validSession(c, s), 'Choose an active company.')
  const m = c.members.find((x) => x.login === s.login)!
  if (permits(c, 'customers')) workshop(db)
  attach(controlContext(c, data, m.login, db), db)
  const actor = identityFor(data, c, db, m)
  const rights = actor.rights!
  setup(db).accounts = c.members.flatMap((row) => {
    const person = db.hr?.people.find((x) => x.id === row.employee)
    if (
      !row.active ||
      !provisioned(row) ||
      (row.until && row.until < today()) ||
      (row.employee && person?.status !== 'Active') ||
      (row.role === 'Driver' && (!person?.driver || person.operator === 'no'))
    )
      return []
    if (
      (row.project || person?.project) &&
      !db.projects.some((p) => p.id === (row.project || person?.project))
    )
      return []
    return [identityFor(data, c, db, row)]
  })
  return {
    actor,
    start:
      permits(c, 'customers') &&
      !rights.pages.includes('overview') &&
      rights.pages.includes('maintenance')
        ? 'maintenance'
        : landing(rights.pages, m),
    c,
  }
}
function identityFor(data: Platform, c: Company, db: Db, m: Member) {
  const e = db.hr?.people.find((x) => x.id === m.employee)
  check(!m.employee || e?.status === 'Active', 'HR membership inactive')
  check(m.role !== 'Driver' || (e?.driver && e.operator !== 'no'), 'Driver access unavailable')
  const rights = grants(data, c, m)
  if (m.role === 'Administrator') {
    if (rights.pages.includes('plants') && permits(c, 'settings')) rights.pages.push('settings')
    if (
      enabled(data, c).length === Object.keys(modules).length &&
      !c.disabled.length &&
      available(data.plans.find((p) => p.name === c.plan)!).every(
        (k) => k === 'customers' || permits(c, k),
      )
    )
      rights.pages.push('search', 'alerts')
    if (permits(c, 'suppliers') && (rights.pages.includes('supply') || rights.pages.includes('plants')))
      rights.pages.push('suppliers')
  }
  const actor: Actor = {
    id: m.login,
    name: e?.name || c.owners[0].name,
    role: m.role,
    company: 'FleetOps',
    person: m.role === 'Driver' ? e!.driver : '',
    project: m.project || e?.project || '',
    rights,
  }
  check(
    !actor.project || db.projects.some((p) => p.id === actor.project),
    'Assigned project unavailable',
  )
  return actor
}
function landing(pages: string[], m: Member) {
  const rights = { pages }
  const home = [
    'field',
    'hr',
    'inventory',
    'boards',
    'overview',
    'fuel',
    'maintenance',
    'plants',
    'reports',
  ].filter((k) => rights.pages.includes(k))
  const start =
    m.role === 'Administrator'
      ? ['overview', 'plants', 'inventory', 'hr', 'maintenance', 'fuel', 'finance'].find((x) =>
          rights.pages.includes(x),
        ) || rights.pages[0]
      : home[0] || rights.pages[0]
  check(start, 'No workspaces enabled. Contact the owner.')
  return start
}
// Browser-only preview. Only publish a session after reading the chosen database
// and checking the employee, role, entitlements and project scope.
export async function loginDestination(data: Platform, input: string, pass: string, read = loadTenant) {
  if (input.trim().toLowerCase() === 'platform')
    return { session: companySession(data, input, pass), url: '?saas=1' }
  const company = resolveCompany(data, input)
  const session = await authenticate(data, input, pass)
  const { db } = await read(company)
  const { start } = bind(data, session, db)
  return { session, url: '?saas=erp#' + start }
}
export async function openERP() {
  const source = readDirectory(),
    identity = remember()
  check(source && identity, 'Sign in to GeneX FleetOps')
  const data: Platform = JSON.parse(source),
    s: Session = JSON.parse(identity)
  const c = data.companies.find((x) => x.id === s.id)!
  check(c && validSession(c, s), 'Membership expired. Sign in again.')
  const state = await loadTenant(c)
  const { actor, start } = bind(data, s, state.db)
  let revision = state.revision,
    expected = source
  const entitlement = enabled(data, c).join(',')
  function valid() {
    return (
      entitlement === enabled(data, c).join(',') &&
      remember() === identity &&
      readDirectory() === expected &&
      !!validSession(c, s)
    )
  }
  async function persist(db: Db) {
    check(valid() && effective(c) !== 'Read only', 'Session changed or expired')
    const plan = data.plans.find((x) => x.name === c.plan)!
    check(db.vehicles.length <= plan.fleet, 'Upgrade the plant limit before registering another asset')
    preparePeople(prepare(db))
    for (const r of db.controlState?.reserved || [])
      check(free(db, r.part, r.store) >= 0, 'Stock is reserved. Release the reservation first.')
    await snapshot(
      c.id,
      (old) => {
        check(valid() && old?.revision === revision, 'Stale company data. Reopen the workspace.')
        const copy = { ...db }
        delete copy.controlState
        return { db: copy, revision: revision + 1 }
      },
      c.liveKey,
    )
    revision++
    // The business record is committed. Only retry derived metadata, never the transaction.
    try {
      updateDirectory(db)
    } catch {
      return 'Records saved. Company totals or alerts may be outdated. Retry the summary only.'
    }
  }
  function updateDirectory(db: Db) {
    const nextCompany = { ...c, items: [...c.items], size: db.vehicles.length }
    if (c.profile.automation === 'On')
      for (const owner of c.members.filter((m) => m.active && m.role === 'Administrator'))
        alertOwner(nextCompany, db, owner.login)
    if (nextCompany.size === c.size && nextCompany.items.length === c.items.length) return
    const next = JSON.stringify({
      ...data,
      rev: data.rev + 1,
      companies: data.companies.map((x) => (x === c ? nextCompany : x)),
    })
    saveDirectory(next, expected)
    expected = next
    data.rev++
    c.size = nextCompany.size
    c.items = nextCompany.items
  }
  return {
    async retrySummary() {
      const saved = await snapshot(c.id, undefined, c.liveKey)
      check(valid() && saved?.revision === revision, 'Workspace changed. Reopen before continuing.')
      updateDirectory(saved!.db)
    },
    initial: state.db,
    actor,
    start,
    persist,
    valid,
    name: c.profile.brand || c.name,
    color: c.color,
    customerJobs:
      permits(c, 'customers') &&
      data.plans.find((p) => p.name === c.plan)!.modules.includes('Maintenance'),
    code: c.code.toUpperCase(),
    portable:
      c.members.find((m) => m.role === 'Administrator')?.login === s.login &&
      !actor.project &&
      !c.members.find((m) => m.login === s.login)?.employee,
    status: effective(c),
    logout: () => {
      remember('')
      location.replace('?saas=1')
    },
  }
}
