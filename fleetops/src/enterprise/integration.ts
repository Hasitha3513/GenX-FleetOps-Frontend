import { day, round, stats, get, amount, eligible, active, type Db } from '../domain.ts'
import { actors, can, scoped } from './access.ts'
import { validate } from './restore.ts'
import { features } from './registry.ts'
import { specs } from './workflow.ts'
import { directory } from './directory.ts'
export function contractChecks(d: Db) {
  const b = structuredClone(d)
  const check = (label: string, test: () => boolean) => {
    try {
      return [label, test() ? 'Pass' : 'Review']
    } catch {
      return [label, 'Review']
    }
  }
  return [
    check('References and backup format', () => !!validate(b)),
    check('Unique active driver and vehicle', () => {
      const list = b.runs.filter((x) => x.state === 'Running')
      return (
        list.every((r) => active(b, r.vehicle)?.id === r.id) &&
        new Set(list.map((x) => x.driver)).size === list.length
      )
    }),
    check('Approval eligibility', () =>
      b.runs
        .filter((r) => eligible(r))
        .every((r) => !!r.end && day(r.end) < day() && r.state === 'Pending'),
    ),
    check('Hire settlement identity', () => {
      const sum = stats(b)
      return Math.abs(sum.gross - sum.deduction - sum.payable) < 0.01
    }),
    check('Project and owner scope', () =>
      actors(b)
        .filter((a) => a.role === 'Owner')
        .every(
          (a) => !can(a, b, 'approvals') && scoped(b, a).vehicles.every((v) => v.owner === a.person),
        ),
    ),
    check(
      'Feature references',
      () =>
        directory.length === 128 &&
        features.every((f) =>
          specs(f).every(
            (s) => !s.kind.startsWith('@') || features.some((x) => x.key === s.kind.slice(1)),
          ),
        ),
    ),
    check('External API calls', () => false).map((s, i) => (i ? 'Deferred' : s)),
  ]
}
export function trace(d: Db, month: string, project: string, vehicle: string) {
  const inPeriod = (p: string, v: string, date: string) =>
    (!project || p === project) && (!vehicle || vehicle === v) && date.startsWith(month)
  const rows: {
    date: string
    id: string
    vehicle: string
    line: string
    income: number
    cost: number
  }[] = []
  for (const r of d.runs) {
    if (r.state !== 'Approved' || !inPeriod(r.project, r.vehicle, day(r.start))) continue
    rows.push({
      date: day(r.start),
      id: r.id,
      vehicle: r.vehicle,
      line: 'Approved run',
      income: round(amount(r) * r.charge),
      cost: round(amount(r) * r.hire),
    })
  }
  for (const f of d.fuel) {
    if (f.void || f.source === 'Refill' || !inPeriod(f.project, f.vehicle, f.day)) continue
    const sum = f.source === 'Owner' ? 0 : round(f.qty * f.price)
    rows.push({
      date: f.day,
      id: f.id,
      vehicle: f.vehicle,
      line: 'Fuel · ' + f.source,
      income: 0,
      cost: sum,
    })
    if (f.owner && !f.included && sum)
      rows.push({
        date: f.day,
        id: f.id,
        vehicle: f.vehicle,
        line: 'Hire deduction',
        income: 0,
        cost: -sum,
      })
  }
  for (const j of d.jobs)
    if (j.done && inPeriod(j.project, j.vehicle, j.done))
      rows.push({ date: j.done, id: j.id, vehicle: j.vehicle, line: j.title, income: 0, cost: j.cost })
  for (const m of d.moves)
    if (m.action === 'Issue' && inPeriod(m.project, m.vehicle, m.day))
      rows.push({
        date: m.day,
        id: m.id,
        vehicle: m.vehicle,
        line: get(d.parts, m.part)?.name || 'Parts',
        income: 0,
        cost: round(m.qty * m.price),
      })
  return rows.sort((a, b) => b.date.localeCompare(a.date))
}
