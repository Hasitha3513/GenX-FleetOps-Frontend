import { today, uid, type Company } from './model.ts'
import type { Db } from '../../domain.ts'
export function insights(c: Company, d: Db) {
  const low = d.projects.filter(
    (p) => p.cap > 0 && p.level / p.cap <= Number(c.profile.threshold || 20) / 100,
  )
  const jobs = d.jobs.filter((j) => j.status !== 'Completed')
  const runs = d.runs.filter((r) => !r.end)
  const bills = c.items.filter((x) => x.kind === 'Invoice' && x.status === 'Open' && x.due < today())
  return [
    {
      key: 'Fuel',
      count: low.length,
      detail:
        'Tanks at or below ' +
        (c.profile.threshold || 20) +
        '%. ' +
        low.map((p) => p.name + ' (' + p.level + ' L)').join(', '),
      action: 'Review refills in Fuel storage.',
    },
    {
      key: 'Maintenance',
      count: jobs.length,
      detail: 'Scheduled or in progress',
      action: 'Review workshop assignments.',
    },
    {
      key: 'Running charts',
      count: runs.length,
      detail: 'Runs without an end reading',
      action: 'Confirm driver handovers.',
    },
    {
      key: 'Billing',
      count: bills.length,
      detail: 'Unpaid invoices past the due date',
      action: 'Review subscription invoices.',
    },
  ]
}
export function alertOwner(c: Company, d: Db, login: string) {
  for (const r of insights(c, d)) {
    const ref = [today(), r.key, login].join('/')
    if (r.count && !c.items.some((x) => x.ref === ref))
      c.items.unshift({
        kind: 'Notice',
        ref,
        id: uid(),
        by: 'FleetOps',
        target: login,
        seen: '',
        channel: 'In app',
        message: r.key + ' · ' + r.count + ' · ' + r.detail + ' ' + r.action,
      })
  }
}
