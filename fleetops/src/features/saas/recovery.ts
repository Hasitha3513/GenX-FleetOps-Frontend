import { resolveCompany, username } from './company.ts'
import { check, today, type Company, type Member, type Platform } from './model.ts'
import { readDirectory } from '../../services/storage/tenants.ts'
import { prepareAdmin } from './adminLogin.ts'

export function identify(data: Platform, name: string) {
  const input = name.trim().toLowerCase()
  if (input === 'platform') return { name: 'GeneX Admin' }
  const company = resolveCompany(data, input)
  const matches = company.members.filter((m) => username(m.login, company).toLowerCase() === input)
  const member = matches[0]
  check(
    matches.length === 1 &&
      member.active &&
      (!member.until || member.until >= today()) &&
      member.login !== 'platform',
    'Check your username and active company membership.',
  )
  return { name: company.name, company, member }
}
// Keep anonymous requests separate so requesting help never invalidates an active ERP session.
export const recoveryPrefix = 'fleetops.reset.v1.'
function key(c: Company, m: Member) {
  return recoveryPrefix + JSON.stringify([c.id, m.login])
}
export function requested(c: Company, m: Member) {
  try {
    const entry = JSON.parse(localStorage.getItem(key(c, m)) || 'null')
    return entry?.epoch === m.epoch &&
      typeof entry.at === 'string' &&
      Number.isFinite(Date.parse(entry.at))
      ? (entry.at as string)
      : ''
  } catch {
    return ''
  }
}
export function requestReset(data: Platform, name: string) {
  const { company: c, member: m } = identify(data, name)
  check(c && m, 'Contact the platform administrator.')
  check(JSON.stringify(data) === readDirectory(), 'Settings changed. Refresh this page first.')
  if (!requested(c, m))
    localStorage.setItem(key(c, m), JSON.stringify({ epoch: m.epoch, at: new Date().toISOString() }))
  check(requested(c, m), 'Could not save the request in this browser.')
}
export function requests(data: Platform) {
  return data.companies
    .flatMap((c) => c.members.map((m) => ({ c, m, at: requested(c, m) })))
    .filter((x) => x.at)
    .sort((a, b) => b.at.localeCompare(a.at))
}
export async function temporaryFor(c: Company, m: Member, pass: string, confirm: string) {
  const label = username(m.login, c)
  const prefix = label.slice(0, -c.code.length - 1)
  const result = await prepareAdmin(
    { adminUsername: prefix, temporaryPassword: pass, confirmPassword: confirm },
    c.code,
    m,
  )
  check(result.prefix === prefix, 'Username must stay unchanged.')
  return result
}
