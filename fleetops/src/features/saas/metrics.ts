import { type Company, type Platform, effective, today } from './model.ts'
export function totals(d: Platform, list: Company[]) {
  const bills = list.flatMap((t) => t.items.filter((x) => x.kind === 'Invoice'))
  const sum = (status: string, overdue = false) =>
    bills
      .filter((x) => x.status === status && (!overdue || x.due < today()))
      .reduce((n, x) => n + Number(x.total), 0)
  const mrr = list.reduce(
    (n, t) => n + (effective(t) === 'Active' ? d.plans.find((p) => p.name === t.plan)?.price || 0 : 0),
    0,
  )
  return { mrr, arr: mrr * 12, open: sum('Open'), late: sum('Open', true), paid: sum('Paid') }
}
