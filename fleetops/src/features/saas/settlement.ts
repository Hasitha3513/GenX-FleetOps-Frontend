import { check, today, uid, type Company, type Fields, type Platform } from './model.ts'

// One LKR billing group per company. Keep legacy gross values readable.
export function minor(value: string) {
  check(/^\d+(?:\.\d{1,2})?$/.test(value), 'Use an LKR amount with at most two decimal places.')
  const [whole, fraction = ''] = value.split('.')
  const n = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  check(Number.isSafeInteger(n), 'Amount exceeds the supported range.')
  return n
}
export function issue(c: Company, price: number, v: Fields) {
  const bills = c.items.filter((i) => i.kind === 'Invoice')
  check(
    ['Monthly', 'Annual'].includes(v.cycle) &&
      /^\d{4}-\d{2}-\d{2}$/.test(v.due) &&
      v.due >= today() &&
      Number.isFinite(Date.parse(v.due)) &&
      new Date(v.due).toISOString().slice(0, 10) === v.due,
    'Choose a current or future due date and valid cycle.',
  )
  check(!bills.some((i) => i.due === v.due), 'Duplicate billing date.')
  const bps = minor(v.discount)
  check(bps <= 10000, 'Discount must be between 0 and 100%.')
  const amount = minor(String(price)) * (v.cycle === 'Annual' ? 12 : 1) * (10000 - bps)
  check(Number.isSafeInteger(amount), 'Invalid invoice amount.')
  const gross = Math.round(amount / 10000)
  c.items.unshift({
    cycle: v.cycle,
    due: v.due,
    discount: v.discount,
    plan: c.plan,
    currency: 'LKR',
    kind: 'Invoice',
    id: uid(),
    date: today(),
    number: c.code.toUpperCase() + '-' + (bills.length + 1),
    total: (gross / 100).toFixed(2),
    status: gross ? 'Open' : 'Zero statement',
  })
}
export function balance(c: Company, b: Fields) {
  const gross = minor(b.total)
  const entries = c.items.filter((i) => i.kind === 'Settlement' && i.invoice === b.id)
  const sum = (status: string) =>
    entries.filter((i) => i.status === status).reduce((n, i) => n + minor(i.amount), 0)
  const exposure = sum('Unknown')
  const bank = sum('Bank')
  const provider = sum('Confirmed')
  const legacy = !entries.length && b.status === 'Paid' ? gross : 0
  const cash = bank + provider + legacy
  const applied = Math.min(gross, provider + legacy + (exposure ? 0 : bank))
  const outstanding = gross - applied
  return {
    gross,
    exposure,
    cash,
    applied,
    outstanding,
    held: cash - applied,
    available: exposure ? 0 : outstanding,
  }
}
export function record(data: Platform, c: Company, id: string, v: Fields) {
  const bill = c.items.find((i) => i.kind === 'Invoice' && i.id === id)
  check(data.companies.includes(c) && bill?.status === 'Open', 'Select an open invoice in this company.')
  const ref = v.ref.trim().toUpperCase(),
    account = v.account.trim().toUpperCase()
  check(
    account && ref && ['Bank', 'Unknown'].includes(v.status),
    'Enter the settlement account and reference.',
  )
  check(
    !data.companies.some((t) =>
      t.items.some(
        (i) =>
          (i.kind === 'Settlement' && i.account === account && i.ref === ref) ||
          (i.kind === 'Invoice' && i.receipt?.trim().toUpperCase() === ref),
      ),
    ),
    'This account and reference have already been recorded.',
  )
  const amount = minor(v.amount),
    before = balance(c, bill)
  check(
    amount > 0 && Number.isSafeInteger(before.cash + before.exposure + amount),
    'Enter a positive amount within range.',
  )
  // Unknown is evidence of an already dispatched attempt, never a payment instruction.
  if (v.status === 'Unknown')
    check(amount <= before.outstanding - before.exposure, 'Exposure exceeds the outstanding amount.')
  c.items.unshift({
    kind: 'Settlement',
    id: uid(),
    invoice: id,
    status: v.status,
    account,
    ref,
    amount: v.amount,
    date: today(),
  })
  update(c, bill)
}
export function resolveAttempt(c: Company, id: string, success: boolean) {
  const item = c.items.find((i) => i.kind === 'Settlement' && i.id === id)
  check(item?.status === 'Unknown', 'Attempt is already resolved or missing.')
  const bill = c.items.find((i) => i.kind === 'Invoice' && i.id === item.invoice)
  check(bill?.status === 'Open', 'Invoice is unavailable.')
  item.status = success ? 'Confirmed' : 'Failed'
  item.resolved = today()
  update(c, bill)
}
function update(c: Company, bill: Fields) {
  const b = balance(c, bill)
  if (!b.outstanding && !b.exposure) {
    bill.status = 'Paid'
    bill.paid = today()
  }
}
