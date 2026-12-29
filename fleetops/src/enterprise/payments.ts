import { day, round, shift, stats, type Db } from '../domain.ts'
import { records, ensure, entry, record, type Actor, type Entry } from './access.ts'
import { total } from './workflow.ts'
export function ownerAccount(d: Db, id: string, month: string) {
  const s = stats(d, { owner: id, from: month + '-01', until: month + '-31' })
  const adjustments = records(d, 'special').filter(
    (x) => x.owner === id && x.month === month && x.state === 'Approved',
  )
  const payable = round(s.payable + total(adjustments, 'amount'))
  const paid = total(
    records(d, 'payment').filter((x) => x.owner === id && x.date.startsWith(month)),
    'amount',
  )
  const before =
    stats(d, { owner: id, until: shift(month + '-01', -1) }).payable +
    total(
      records(d, 'special').filter((x) => x.owner === id && x.month < month && x.state === 'Approved'),
      'amount',
    ) -
    total(
      records(d, 'payment').filter((x) => x.owner === id && x.date.slice(0, 7) < month),
      'amount',
    )
  return {
    opening: round(before),
    gross: s.gross,
    fuel: s.deduction,
    adjusted: round(total(adjustments, 'amount')),
    payable,
    paid: round(paid),
    balance: round(before + payable - paid),
  }
}

export function setAdvanceLimit(db: Db, actor: Actor, owner: string, amount: string) {
  ensure(
    actor.role === 'Administrator' && db.owners.some((o) => o.id === owner),
    'Choose an owner as Super Admin',
  )
  ensure(
    !!amount && Number.isFinite(+amount) && +amount >= 0 && round(+amount) === +amount,
    'Use a nonnegative LKR limit with up to two decimal places',
  )
  record(db, actor, 'advanceLimit', { owner, amount })
}
export function availableAdvance(d: Db, owner: string, month: string, ignore = '') {
  const limit = Number(records(d, 'advanceLimit').find((x) => x.owner === owner)?.amount || 0)
  const used = total(
    records(d, 'payment').filter(
      (x) => x.id !== ignore && x.owner === owner && x.type === 'Advance' && x.date.startsWith(month),
    ),
    'amount',
  )
  return Math.max(0, round(limit - used))
}
export function changedStatement(d: Db, e: Entry) {
  return Object.entries(ownerAccount(d, e.owner, e.month)).some(([key, val]) => Number(e[key]) !== val)
}
export function updateStatement(d: Db, e: Entry) {
  const calc = ownerAccount(d, e.owner, e.month)
  for (const [k, v] of Object.entries(calc)) e[k] = String(v)
  e.difference = String(round(+e.billed - calc.payable))
  e.asOf = new Date().toISOString()
}
export function confirmStatement(d: Db, e: Entry) {
  if (changedStatement(d, e)) {
    e.priorBalance = e.balance
    updateStatement(d, e)
    e.state = 'Submitted'
    e.revision = 'Balance changed. Review this refreshed statement and approve again.'
    delete (e as Record<string, string>).reviewer
    delete (e as Record<string, string>).decision
    return
  }
  ensure(
    !records(d, 'statement').some(
      (x) => x.id !== e.id && x.state === 'Approved' && x.owner === e.owner && x.month === e.month,
    ),
    'A statement is already approved for this owner and month',
  )
  ensure(
    +e.difference === 0 ||
      records(d, 'dispute').some((x) => x.statement === e.id && x.state === 'Resolved'),
    'Resolve the difference first',
  )
  e.revision = ''
  e.authorized = String(round(Math.max(0, Math.min(+e.billed, +e.payable, +e.balance))))
  e.approvedAt = new Date().toISOString()
}

export function availableSettlement(d: Db, s: Entry, ignore = '') {
  if (s.state !== 'Approved') return 0
  const payments = records(d, 'payment').filter((x) => x.owner === s.owner && x.id !== ignore)
  const held = total(
    records(d, 'dispute').filter((x) => x.statement === s.id && x.state === 'Open'),
    'contested',
  )
  const applied = total(
    payments.filter((x) => x.statement === s.id),
    'amount',
  )
  const ceiling = Number(s.authorized ?? Math.min(+s.billed, +s.payable, +s.balance))
  // Always cap by the current total as well as this statement. A pending form entry isn't a prior payment.
  const current = ownerAccount(d, s.owner, day().slice(0, 7)).balance
  const draft = ignore ? entry(d, ignore) : undefined
  const balance = round(current + (draft?.owner === s.owner ? Number(draft.amount) : 0))
  return Math.max(0, round(Math.min(ceiling - applied - held, balance - held)))
}
export function postPayment(d: Db, e: Entry) {
  ensure(
    e.date <= day() && round(+e.amount) === +e.amount,
    'Choose a posting date through today and up to two decimal places',
  )
  if (e.type === 'Advance') {
    ensure(!e.statement, 'An advance does not settle a statement')
    const left = availableAdvance(d, e.owner, e.date.slice(0, 7), e.id)
    ensure(
      +e.amount <= left,
      'Remaining monthly advance limit is LKR ' + left + '. Review owner limits in Settings.',
    )
  } else {
    const s = entry(d, e.statement)
    ensure(
      s?.kind === 'statement' && s.owner === e.owner && s.state === 'Approved',
      'Choose this owner’s approved statement',
    )
    ensure(e.date.slice(0, 7) >= s.month, 'Payment cannot precede the statement period')
    const left = availableSettlement(d, s, e.id)
    ensure(+e.amount <= left, 'Amount exceeds the available statement balance of LKR ' + left)
    ensure(
      e.type !== 'Settlement' || +e.amount === left,
      'Use Partial or settle the full available amount of LKR ' + left,
    )
    e.remaining = String(round(left - +e.amount))
  }
}
