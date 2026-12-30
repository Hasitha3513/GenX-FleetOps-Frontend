import {
  check,
  makeMember,
  signIn,
  type Company,
  type Fields,
  type Platform,
  type Member,
} from './model.ts'
import { resolveCompany, username, companySession } from './company.ts'

export type AdminLogin = {
  publicSample?: boolean
  prefix: string
  salt: string
  digest: string
  temporary: boolean
}
export class FirstLogin extends Error {}
export const ownerMember = (c: Company) => c.members.find((m) => m.role === 'Administrator')
const invalid = 'Check the username, password and account status.'
const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
async function derive(password: string, salt: string) {
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ])
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode(salt), iterations: 600000 },
    key,
    256,
  )
  return hex(new Uint8Array(bits))
}
async function credential(
  prefix: string,
  pass: string,
  confirm: string,
  code: string,
  temporary: boolean,
) {
  check(pass === confirm, 'Passwords do not match.')
  check(
    pass.length >= 10 && pass.length <= 128 && pass.trim() === pass,
    'Use 10–128 characters without leading or trailing spaces.',
  )
  check(
    pass.toLowerCase() !== code.toLowerCase() && pass.toLowerCase() !== prefix.toLowerCase(),
    'Choose a password different from the company code and username.',
  )
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)))
  return { prefix, salt, digest: await derive(pass, salt), temporary }
}
export async function prepareAdmin(v: Fields, code: string, existing?: Member) {
  const suffix = '.' + code.toLowerCase()
  const input = v.adminUsername.trim()
  const prefix = input.toLowerCase().endsWith(suffix) ? input.slice(0, -suffix.length) : input
  check(
    /^[a-z0-9][a-z0-9._-]{1,39}$/i.test(prefix) &&
      !prefix.endsWith('.') &&
      !prefix.includes('..') &&
      prefix.toLowerCase() !== 'platform',
    'Use 2–40 letters, digits, dots, underscores or hyphens for the admin username.',
  )
  if (existing?.adminLogin)
    check(
      (await derive(v.temporaryPassword, existing.adminLogin.salt)) !== existing.adminLogin.digest,
      'Choose a different temporary password.',
    )
  return credential(prefix, v.temporaryPassword, v.confirmPassword, code, true)
}
export function installAdmin(c: Company, v: Fields, login: AdminLogin) {
  let m = ownerMember(c)
  if (!m) {
    check(!c.members.some((x) => x.login === 'owner@' + c.code), 'Owner ID already assigned.')
    m = makeMember('owner@' + c.code, 'Administrator')
    c.members.push(m)
  }
  check(
    !c.members.some(
      (x) =>
        x !== m &&
        username(x.login, c).toLowerCase() === login.prefix.toLowerCase() + '.' + c.code.toLowerCase(),
    ),
    'That username is already assigned.',
  )
  if (!c.owners.length) {
    check(v.adminName?.trim() && v.adminEmail?.trim(), 'Enter the owner name and email.')
    c.owners.push({
      name: v.adminName.trim(),
      email: v.adminEmail.trim(),
      title: 'Director',
      verified: 'Pending',
    })
  }
  m.adminLogin = login
  m.epoch++
}
async function verify(c: Company, input: string, pass: string) {
  const matches = c.members.filter(
    (m) => username(m.login, c).toLowerCase() === input.trim().toLowerCase(),
  )
  check(matches.length === 1, invalid)
  const m = matches[0]
  if (m.adminLogin)
    check(m.active && (await derive(pass, m.adminLogin.salt)) === m.adminLogin.digest, invalid)
  return m
}
export async function authenticate(d: Platform, input: string, pass: string) {
  const c = resolveCompany(d, input)
  const m = await verify(c, input, pass)
  if (!m.adminLogin) return companySession(d, input, pass)
  const s = signIn(d, m.login, c.id)
  if (m.adminLogin.temporary)
    throw new FirstLogin('Change your temporary password before opening GeneX FleetOps.')
  check(
    !m.invitation || m.invitation.stage === 'Activated',
    'Invitation accepted. Ask your company administrator to activate access.',
  )
  return s
}
export async function replaceTemporary(
  d: Platform,
  input: string,
  pass: string,
  next: string,
  confirm: string,
) {
  const copy = structuredClone(d)
  const c = resolveCompany(copy, input)
  const m = await verify(c, input, pass)
  signIn(copy, m.login, c.id)
  check(m.adminLogin?.temporary, 'Temporary password is no longer valid.')
  check(next !== pass, 'Choose a different password from the temporary one.')
  m.adminLogin = await credential(m.adminLogin.prefix, next, confirm, c.code, false)
  if (m.invitation?.stage === 'Invited') m.invitation.stage = 'Accepted'
  m.epoch++
  copy.rev++
  copy.events.unshift({
    action: m.invitation?.stage === 'Accepted' ? 'Invitation accepted' : 'Temporary password changed',
    company: c.id,
    login: m.login,
    at: new Date().toISOString(),
  })
  return copy
}
