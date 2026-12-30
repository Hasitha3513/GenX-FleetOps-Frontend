import { check, today, type Company, effective } from './model.ts'

export function dateOK(s: string) {
  return (
    /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s
  )
}
export function tomorrow(date: string) {
  check(dateOK(date), 'Invalid coverage date.')
  return new Date(Date.parse(date) + 86400000).toISOString().slice(0, 10)
}
export function period(start: string, months: number) {
  check(
    dateOK(start) && start.slice(0, 4) < '9999' && (months === 1 || months === 12),
    'Choose a valid service start.',
  )
  const d = new Date(start)
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months + 1, 0))
  const end = new Date(
    Date.UTC(last.getUTCFullYear(), last.getUTCMonth(), Math.min(d.getUTCDate() - 1, last.getUTCDate())),
  )
  return { start, end: end.toISOString().slice(0, 10) }
}
export function coverage(c: Company, day = today()) {
  let through = c.renew
  const paid = c.items
    .filter(
      (x) =>
        x.kind === 'Invoice' &&
        x.status === 'Paid' &&
        dateOK(x.start) &&
        dateOK(x.end) &&
        x.start <= x.end,
    )
    .sort((a, b) => a.start.localeCompare(b.start))
  for (const x of paid) {
    if (x.end > through && (x.start <= day || Date.parse(x.start) <= Date.parse(through) + 86400000))
      through = x.end
  }
  return through
}
export function applyPaid(c: Company) {
  const end = coverage(c)
  if (end <= c.renew) return
  c.renew = end
  // Identity end dates are independent in FleetOps. Preserve administrative holds.
  if (c.status === 'Grace' && end >= today()) c.status = 'Active'
  c.members.forEach((m) => m.epoch++)
}
export function directory(
  companies: Company[],
  query: string,
  industry: string,
  status: string,
  day = today(),
) {
  const scoped = companies.filter(
    (c) =>
      (!industry || c.sector === industry) &&
      [c.name, c.code, c.plan, c.sector, effective(c, day)]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  )
  const due = (c: Company) =>
    !['Archived', 'Draft'].includes(c.status) &&
    c.renew >= day &&
    Date.parse(c.renew) <= Date.parse(day) + 30 * 86400000
  const match = (c: Company, s: string) => (s === 'Due soon' ? due(c) : !s || effective(c, day) === s)
  return {
    rows: scoped.filter((c) => match(c, status)),
    total: scoped.length,
    count: (s: string) => scoped.filter((c) => match(c, s)).length,
  }
}
