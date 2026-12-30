import { check, today, uid, type Company, type Fields, type Platform } from './model.ts'

import { period, applyPaid, dateOK } from './coverage.ts'

// One LKR billing group per company. Keep legacy gross values readable.
export function minor(value: string) {
  check(/^\d+(?:\.\d{1,2})?$/.test(value), 'Use an LKR amount with at most two decimal places.')
  const [whole, fraction = ''] = value.split('.')
  const n = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  check(Number.isSafeInteger(n), 'Amount exceeds the supported range.')
  return n
}
export function issue(c: Company, price: number, v: Fields) {
  check(
    ['Monthly', 'Annual'].includes(v.cycle) &&
      /^\d{4}-\d{2}-\d{2}$/.test(v.due) &&
      v.due >= today() &&
      Number.isFinite(Date.parse(v.due)) &&
      new Date(v.due).toISOString().slice(0, 10) === v.due,
    'Choose a current or future due date and valid cycle.',
  )
  const interval = v.start ? period(v.start, v.cycle === 'Annual' ? 12 : 1) : null
  const bps = minor(v.discount)
  check(bps <= 10000, 'Discount must be between 0 and 100%.')
  const amount = minor(String(price)) * (v.cycle === 'Annual' ? 12 : 1) * (10000 - bps)
  check(Number.isSafeInteger(amount), 'Invalid invoice amount.')
  post(c, v, Math.round(amount / 10000), interval || {})
}
function post(c: Company, v: Fields, gross: number, terms: Fields) {
  const bills = c.items.filter((i) => i.kind === 'Invoice')
  check(
    !bills.some(
      (i) =>
        i.status !== 'Void' &&
        (terms.start && i.start && i.end
          ? i.start <= terms.end && i.end >= terms.start
          : i.due === v.due),
    ),
    terms.start
      ? 'This period overlaps an invoice or shares a legacy due date.'
      : 'Duplicate billing date.',
  )
  c.items.unshift({
    ...terms,
    companyName: c.name,
    registration: c.profile.registration || '',
    contact: c.profile.contactEmail || '',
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
    if (bill.start) applyPaid(c)
  }
}

export function monthly(v: Fields, limit: number) {
  const { start, end } = period(v.month + '-01', 1)
  const days = Number(end.slice(-2))
  const count = (s: string) => {
    check(/^\d+$/.test(s) && Number.isSafeInteger(+s), 'Use non-negative whole seat counts and days.')
    return +s
  }
  const full = count(v.full),
    extra = count(v.extra),
    active = count(v.active)
  check(full + extra <= limit, 'Plan seat limit exceeded.')
  check(
    extra ? active >= 1 && active <= days : active === 0,
    'Check active days against the month and added seats.',
  )
  const rate = minor(v.rate),
    addon = minor(v.addon)
  const numerator = BigInt(rate) * BigInt(extra) * BigInt(active)
  const partial = Number((numerator + BigInt(Math.floor(days / 2))) / BigInt(days))
  const forecast = rate * (full + extra) + addon,
    gross = full * rate + partial + addon
  check(
    Number.isSafeInteger(forecast) && forecast <= 999999999999,
    'Monthly total exceeds the preview limit.',
  )
  return {
    gross,
    terms: {
      start,
      end,
      full: v.full,
      extra: v.extra,
      active: v.active,
      rate: v.rate,
      addon: v.addon,
      days: String(days),
      partial: String(partial),
      forecast: String(forecast),
    },
  }
}
export function issueSeats(data: Platform, c: Company, v: Fields) {
  const plan = data.plans.find((x) => x.name === c.plan)
  check(plan && data.companies.includes(c), 'Select a registered company and plan.')
  check(dateOK(v.due) && v.due >= today(), 'Choose a current or future due date.')
  const { gross, terms } = monthly(v, plan.users)
  post(c, { cycle: 'Monthly seats', discount: '0', due: v.due }, gross, terms)
}
