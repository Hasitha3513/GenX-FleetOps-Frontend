import { company, future, initial, withDemoTenant, type Platform, type Company } from './model.ts'
import { installAdmin, ownerMember, prepareAdmin } from './adminLogin.ts'
import { principal } from './company.ts'
import { readDirectory, saveDirectory } from '../../services/storage/tenants.ts'

export const senuraName = 'Senura Civil Engineering'
export const samplePassword = 'SCE-Demo-Start'
const admin = {
  adminName: 'Senura',
  adminEmail: 'admin@senura.example',
  adminUsername: 'SenuraAdmin',
  temporaryPassword: samplePassword,
  confirmPassword: samplePassword,
}
const matches = (c: Company) =>
  /^senuracivilengin{1,2}e{1,2}ring(?:pvtltd|privatelimited)?$/.test(
    c.name.toLowerCase().replace(/[^a-z]/g, ''),
  )
export function senuraLogin(data: Platform) {
  const c = data.companies.find((t) => t.code.toLowerCase() === 'sce' && matches(t))
  const m = c && ownerMember(c)
  if (!c || !m?.active || !m.adminLogin || !['Active', 'Trial', 'Grace', 'Read only'].includes(c.status))
    return null
  return { name: principal(c), temporary: !!(m.adminLogin.temporary && m.adminLogin.publicSample) }
}
export async function withSenura(data: Platform & { senuraRevision?: number }) {
  if (data.senuraRevision) return data
  const conflicts = data.companies.filter((t) => matches(t) || t.code.toLowerCase() === 'sce')
  const existing = conflicts[0]
  // Never merge unrelated business records or replace custom or suspended accounts.
  if (existing && (conflicts.length !== 1 || !matches(existing) || existing.code !== 'sce')) return data
  const prior = existing && ownerMember(existing)
  if (
    existing &&
    (['Suspended', 'Archived'].includes(existing.status) ||
      prior?.adminLogin ||
      prior?.employee ||
      prior?.active === false ||
      existing.members.some(
        (m) => m !== prior && m.login.split('@')[0].toLowerCase() === 'senuraadmin',
      ) ||
      (!prior && existing.members.length > 0))
  )
    return data
  if (!existing && !data.plans.some((p) => p.name === 'Enterprise')) return data
  const next = { ...data, companies: [...data.companies], rev: data.rev + 1, senuraRevision: 1 }
  const c = existing ? structuredClone(existing) : company('sce', senuraName, 'Civil engineering')
  if (!existing) {
    c.owners = []
    c.renew = future(3650)
    next.companies.push(c)
  } else next.companies[data.companies.indexOf(existing)] = c
  const login = await prepareAdmin(admin, c.code)
  installAdmin(c, admin, { ...login, publicSample: true })
  const owner = c.owners[0]
  if (!owner.name || owner.name === c.name + ' Director') owner.name = admin.adminName
  if (!owner.email || owner.email === 'owner@sce.example') owner.email = admin.adminEmail
  return next
}
export async function initializeDirectory() {
  for (let i = 0; i < 3; i++) {
    const raw = readDirectory()
    const data = raw !== null ? JSON.parse(raw) : initial()
    const next = await withSenura(withDemoTenant(data))
    if (raw !== readDirectory()) continue
    if (next !== data || !raw) saveDirectory(JSON.stringify(next), raw)
    return next
  }
  throw Error('Company directory changed. Refresh to continue.')
}
