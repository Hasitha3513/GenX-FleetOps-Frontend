import {
  check,
  today,
  future,
  capacity,
  effective,
  type Company,
  type Member,
  type Platform,
} from './model.ts'

export function reserve(data: Platform, c: Company, m: Member) {
  check(
    data.companies.includes(c) && m.employee && m.adminLogin?.temporary,
    'Use an HR-linked invitation with a temporary password.',
  )
  check(
    !c.members.some((row) => row.login === m.login || row.employee === m.employee),
    'Member already registered.',
  )
  m.invitation = { stage: 'Invited', holdUntil: future(7) }
  const plan = data.plans.find((p) => p.name === c.plan)
  check(plan, 'Unknown plan.')
  capacity({ ...c, members: [...c.members, m] }, plan)
  c.members.push(m)
}
export function activate(data: Platform, c: Company, login: string) {
  const m = c.members.find((row) => row.login === login)
  check(
    data.companies.includes(c) &&
      m?.active &&
      m.invitation?.stage === 'Accepted' &&
      !m.adminLogin?.temporary &&
      (!m.until || m.until >= today()),
    'An accepted, active member is required.',
  )
  check(['Trial', 'Active', 'Grace'].includes(effective(c)), 'Subscription does not permit activation.')
  const plan = data.plans.find((p) => p.name === c.plan)
  check(plan, 'Unknown plan.')
  const next = { ...m, invitation: { ...m.invitation, stage: 'Activated' as const, activated: today() } }
  capacity({ ...c, members: c.members.map((row) => (row === m ? next : row)) }, plan)
  m.invitation = next.invitation
  m.epoch++
}
