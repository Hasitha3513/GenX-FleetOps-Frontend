import { type Platform, type Fields, type Company, signIn, check, effective } from './model.ts'

// Stable member IDs are used in existing approval chains and ERP history.
export function username(login: string, c: Company) {
  return login === 'platform'
    ? 'platform'
    : (c.members.find((m) => m.login === login)?.adminLogin?.prefix ?? login.split('@')[0]) +
        '.' +
        c.code.toUpperCase()
}
export function resolveCompany(data: Platform, input: string) {
  const name = input.trim().toLowerCase()

  const index = name.lastIndexOf('.')
  check(
    index > 0 && index < name.length - 1 && !name.includes('@'),
    'Enter Username.CompanyCode, for example owner.ABC.',
  )
  const code = name.slice(index + 1)
  const c = data.companies.find((t) => t.code === code)
  check(
    c &&
      ['Active', 'Trial', 'Grace', 'Read only'].includes(effective(c)) &&
      data.plans.some((p) => p.name === c.plan),
    'Company unavailable. Check the code and subscription with your administrator.',
  )
  return c
}
export function companySession(data: Platform, input: string, pass: string) {
  const name = input.trim().toLowerCase()
  const invalid = 'Check your username, demo password and active company membership.'
  if (name === 'platform') {
    check(pass === 'FLEETOPS', invalid)
    return signIn(data, name)
  }
  const c = resolveCompany(data, input)
  check(pass === c.code.toUpperCase(), invalid)
  const matches = c.members.filter((m) => username(m.login, c).toLowerCase() === name)
  check(matches.length === 1 && !matches[0].adminLogin && matches[0].login !== 'platform', invalid)
  return signIn(data, matches[0].login, c.id)
}
export function updateBusiness(data: Platform, t: Company, v: Fields) {
  const normalize = (s: string) => s.replace(/\s/g, '').toUpperCase()
  if (v.registration)
    check(
      !data.companies.some(
        (x) =>
          x.id !== t.id &&
          x.profile.registration &&
          normalize(x.profile.registration) === normalize(v.registration),
      ),
      'Registration number already in use.',
    )
  if (v.expiry && v.formed)
    check(v.expiry >= v.formed, 'Document expiry must be on or after incorporation.')
  if (v.web) check(/^https?:\/\//i.test(v.web), 'Enter a website starting with https:// or http://.')
  for (const field of ['phone', 'contactPhone'])
    if (v[field])
      check(
        /^\+?[\d ().-]+$/.test(v[field]) && v[field].replace(/\D/g, '').length >= 7,
        'Enter a valid telephone number.',
      )
  check(v.name.trim() && v.sector.trim() && v.country.trim(), 'Complete the required business fields.')
  t.name = v.name
  t.sector = v.sector
  Object.assign(t.profile, v)
}
export function principal(c: Company) {
  const owner = c.members.find((m) => m.role === 'Administrator')
  return owner ? username(owner.login, c) : 'Pending'
}
