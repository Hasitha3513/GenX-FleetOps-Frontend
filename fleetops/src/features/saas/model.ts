export type Fields = Record<string, string>
export type Member = {
  invitation?: { stage: 'Invited' | 'Accepted' | 'Activated'; holdUntil: string; activated?: string }
  adminLogin?: import('./adminLogin.ts').AdminLogin
  login: string
  employee: string
  role: string
  active: boolean
  project: string
  limit: number
  until: string
  epoch: number
}
export type Role = { name: string; pages: string[]; actions: string[] }
export type Plan = { name: string; price: number; users: number; fleet: number; modules: string[] }
export type Company = {
  mode?: 'garage' | 'construction'
  pages?: string[]
  id: string
  code: string
  name: string
  sector: string
  size: number
  profile: Fields
  owners: Fields[]
  units: Fields[]
  members: Member[]
  roles: Role[]
  plan: string
  status: string
  renew: string
  disabled: string[]
  items: Fields[]
  color: string
  rules: Fields[]
  days: number
}
export type Platform = { rev: number; companies: Company[]; plans: Plan[]; events: Fields[] }
export const money = (n: number) => 'Rs. ' + n.toLocaleString('en-US')
export const today = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Colombo' }).format(new Date())
export const future = (days: number) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Colombo' }).format(
    new Date(Date.now() + days * 86400000),
  )
export const uid = () => crypto.randomUUID()
export function check(ok: unknown, msg: string): asserts ok {
  if (!ok) throw Error(msg)
}
export const modules: Record<string, string[]> = {
  Fleet: [
    'plants',
    'vehicles',
    'projects',
    'runs',
    'approvals',
    'review',
    'field',
    'scan',
    'dispatch',
    'safety',
  ],
  Fuel: ['fuel', 'energy'],
  Maintenance: ['maintenance', 'workshop'],
  Inventory: ['inventory', 'stores', 'supply', 'transfers'],
  People: ['hr', 'drivers'],
  Finance: ['finance', 'contracts', 'portal', 'owners'],
  Analytics: ['dashboard', 'boards', 'reports', 'signals', 'overview'],
}
export const makeMember = (login: string, role: string, employee = ''): Member => ({
  login,
  role,
  employee,
  active: true,
  project: '',
  until: '',
  epoch: 0,
  limit: 0,
})
export function company(code: string, name: string, sector: string, size = 0): Company {
  return {
    id: uid(),
    code,
    name,
    sector,
    size,
    profile: { country: 'Sri Lanka', currency: 'LKR', timezone: 'Asia/Colombo' },
    owners: [
      { name: name + ' Director', email: 'owner@' + code + '.example', title: 'Managing director' },
    ],
    units: [],
    members: [makeMember('owner@' + code, 'Administrator')],
    roles: [],
    plan: 'Enterprise',
    status: 'Active',
    renew: future(30),
    disabled: [],
    items: [],
    rules: [],
    color: '#14665f',
    days: 7,
  }
}
export function initial(): Platform {
  const companies = (
    [
      ['abc', 'ABC Construction', 'Construction', 150],
      ['metro', 'Metro Transport', 'Transport', 85],
      ['xyz', 'XYZ Engineering', 'Engineering', 65],
      ['green', 'Green Earth Holdings', 'Earthmoving', 120],
      ['city', 'City Equipment Rentals', 'Vehicle hiring', 200],
    ] as const
  ).map(([code, name, sector, size], i) => {
    const c = company(code, name, sector, size)
    c.id = 'fo-000' + (i + 1)
    c.members.push(
      makeMember('hr@' + code, 'HR Manager', 'staff-hr'),
      makeMember('driver@' + code, 'Driver', 'staff-d0'),
      makeMember('stores@' + code, 'Storekeeper', 'staff-store'),
    )
    if (i < 2) c.members.push(makeMember('director', 'Executive', 'staff-director'))
    return c
  })
  return {
    companies,
    rev: 0,
    events: [],
    plans: [
      { name: 'Starter', price: 9500, users: 5, fleet: 25, modules: ['Fleet', 'Fuel', 'Maintenance'] },
      {
        name: 'Professional',
        price: 18000,
        users: 25,
        fleet: 100,
        modules: ['Fleet', 'Fuel', 'Maintenance', 'Inventory', 'People'],
      },
      { name: 'Business', price: 30000, users: 100, fleet: 250, modules: Object.keys(modules) },
      { name: 'Enterprise', price: 45000, users: 500, fleet: 500, modules: Object.keys(modules) },
    ],
  }
}
export function memberships(d: Platform, login: string) {
  return d.companies.filter(
    (c) =>
      ['Active', 'Trial', 'Grace', 'Read only'].includes(c.status) &&
      c.members.some((m) => m.login === login && m.active && (!m.until || m.until >= today())),
  )
}
export type Session = { login: string; id: string; epoch: number; started: number }
export function signIn(d: Platform, username: string, id?: string): Session {
  const login = username.trim().toLowerCase()
  if (login === 'platform') return { login, id: '', epoch: 0, started: Date.now() }
  const list = memberships(d, login)
  const c = id ? list.find((x) => x.id === id) : list.length === 1 ? list[0] : undefined
  check(c, 'Choose an active company membership.')
  return { login, id: c.id, epoch: c.members.find((m) => m.login === login)!.epoch, started: Date.now() }
}
export function effective(c: Company, date = today()) {
  if (!['Active', 'Trial', 'Grace'].includes(c.status) || c.renew >= date) return c.status
  return (Date.parse(date) - Date.parse(c.renew)) / 86400000 <= c.days ? 'Grace' : 'Read only'
}
export function provisioned(m: Member) {
  return !m.invitation || m.invitation.stage === 'Activated'
}
export function seats(c: Company, day = today()) {
  return c.members.filter((m) => provisioned(m) || (m.active && m.invitation!.holdUntil >= day)).length
}
export function capacity(c: Company, p: Plan) {
  if (c.mode || c.pages)
    check(
      p.modules.includes('Fleet') &&
        ((c.mode !== 'garage' && !c.pages?.includes('customers')) || p.modules.includes('Maintenance')),
      'Plan must support the selected ERP workspace.',
    )
  check(c.size <= p.fleet && seats(c) <= p.users, 'Plan below current fleet or account usage')
}
export function payment(c: Company, id: string, ref: string) {
  const bill = c.items.find((x) => x.kind === 'Invoice' && x.id === id)
  check(
    bill?.status === 'Open' && ref && !c.items.some((x) => x.receipt === ref),
    'Invalid invoice or duplicate receipt',
  )
  bill.status = 'Paid'
  bill.receipt = ref
  bill.paid = today()
}
export function validSession(c: Company, s: Session) {
  const m = c.members.find((x) => x.login === s.login)
  return (
    c.id === s.id &&
    m?.active &&
    provisioned(m) &&
    !m.adminLogin?.temporary &&
    m.epoch === s.epoch &&
    (!m.until || m.until >= today()) &&
    Date.now() - s.started < Number(c.profile.minutes || 120) * 60000 &&
    ['Active', 'Trial', 'Grace', 'Read only'].includes(c.status)
  )
}

// Add the sample exactly once, leaving existing company codes and memberships untouched.
export function withDemoTenant(data: Platform & { demoRevision?: number }) {
  if (data.demoRevision) return data
  const next = { ...data, companies: [...data.companies], demoRevision: 1, rev: data.rev + 1 }
  if (!data.companies.some((c) => c.code.toLowerCase() === 'hmtp' || c.id === 'fo-0006')) {
    const c = company('hmtp', 'HMTP Heavy Machinery', 'Machinery & transport', 48)
    c.id = 'fo-0006'
    c.members = [makeMember('hasitha3513@hmtp', 'Administrator')]
    c.owners[0].name = 'Hasitha3513'
    next.companies.push(c)
  }
  return next
}

export function validOperator(s: Session | null, now = Date.now()) {
  return (
    !!s &&
    s.login === 'platform' &&
    s.id === '' &&
    s.epoch === 0 &&
    Number.isSafeInteger(s.started) &&
    s.started <= now &&
    now - s.started < 120 * 60000
  )
}
