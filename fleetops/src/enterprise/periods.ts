import { day, stats, round, type Db } from '../domain.ts'
import { records, entry, ensure, type Entry } from './access.ts'
export const isClosed = (db: Db, month: string, project: string) =>
  records(db, 'period').some((x) => x.project === project && x.month === month && x.state === 'Closed')
const ledgers = new Set([
  'timecard',
  'special',
  'statement',
  'payment',
  'voucher',
  'card',
  'garage',
  'invoice',
  'releaseRetention',
  'collection',
  'credit',
  'siteSpend',
  'allocation',
  'asset',
  'overhead',
  'disposal',
  'warranty',
  'warrantyCredit',
  'labour',
  'amend',
  'disposition',
  'receiptNote',
  'match',
  'vendorReturn',
  'batch',
  'count',
  'blindCount',
  'shipment',
  'return',
  'reservation',
  'order',
  'cert',
  'budget',
])
function ownerSites(d: Db, owner: string) {
  return new Set(
    [...d.runs, ...d.fuel, ...d.vehicles]
      .filter((x) => x.owner === owner)
      .map((x) => x.project)
      .filter(Boolean),
  )
}
export function openForEntry(d: Db, e: Entry) {
  if (!ledgers.has(e.kind)) return
  const period = records(d, 'period').filter((p) => p.state === 'Closed')
  if (!period.length) return
  const run = e.run && d.runs.find((x) => x.id === e.run)
  const original = e.issue && d.moves.find((m) => m.id === e.issue)
  const job = d.jobs.find((x) => x.id === e.job)
  const project =
    e.project ||
    job?.project ||
    (run && run.project) ||
    (original && original.project) ||
    entry(d, e.grn)?.project ||
    d.stores.find((s) => s.id === e.store)?.project
  const month =
    e.month || (run && ['timecard', 'cert'].includes(e.kind) ? day(run.start) : e.date).slice(0, 7)
  const sites = ['payment', 'statement'].includes(e.kind) ? ownerSites(d, e.owner) : new Set([project])
  // Owner statements span sites. An earlier payment would also change the next opening balance.
  ensure(
    !period.some(
      (p) =>
        (sites.has(p.project) || (!project && sites.size === 0)) &&
        (p.month === month || (['payment', 'special'].includes(e.kind) && p.month > month)),
    ),
    'Period closed. Reopen the affected project month before changing this ledger.',
  )
}

export function protectPostings(old: Db, d: Db) {
  if (!records(old, 'period').some((p) => p.state === 'Closed')) return
  // Compare both the old and new posting keys. Changing a date cannot move an expense out of a locked period.
  function compare<T extends { id: string }>(before: T[], after: T[], check: (x: T) => void) {
    const prev = new Map(before.map((x) => [x.id, x]))
    for (const row of after) {
      const original = prev.get(row.id)
      prev.delete(row.id)
      if (original && JSON.stringify(original) === JSON.stringify(row)) continue
      if (original) check(original)
      check(row)
    }
    for (const row of prev.values()) check(row)
  }
  function open(date: string, project: string) {
    if (date)
      ensure(
        !isClosed(old, date.slice(0, 7), project),
        'Period closed. Reopen before posting this cost.',
      )
  }
  compare(old.moves, d.moves, (m) => {
    open(m.day, m.project)
    for (const s of d.stores)
      if (s.project && (m.store === s.id || m.target === s.id)) open(m.day, s.project)
  })
  compare(old.fuel, d.fuel, (f) => open(f.day, f.project))
  compare(old.jobs, d.jobs, (j) => open(j.done || '', j.project))
  compare(old.office?.entries || [], d.office?.entries || [], (e) => openForEntry(old, e))
}

export function periodTotals(d: Db, project: string, month: string) {
  const base = stats(d, { project, from: month + '-01', until: month + '-31' })
  const sum = (kind: string, key: string) =>
    round(
      records(d, kind)
        .filter(
          (x) =>
            x.project === project &&
            (x.month || x.date.slice(0, 7)) === month &&
            (kind !== 'special' || x.state === 'Approved'),
        )
        .reduce((a, x) => a + Number(x[key]), 0),
    )
  return {
    ...base,
    hireAdjustments: sum('special', 'amount'),
    siteExpenses: sum('siteSpend', 'expenses'),
    shared: sum('allocation', 'amount'),
    invoiced: sum('invoice', 'amount'),
    credits: sum('credit', 'amount'),
    received: sum('collection', 'amount'),
  }
}
