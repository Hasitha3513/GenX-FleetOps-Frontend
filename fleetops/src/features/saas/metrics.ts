import { type Company, type Platform, effective, today } from './model.ts'
import { balance } from './settlement.ts'
export function totals(d: Platform, list: Company[]) {
  let open = 0,
    late = 0,
    paid = 0,
    mrr = 0
  const day = today()
  for (const t of list) {
    if (effective(t) === 'Active') mrr += d.plans.find((p) => p.name === t.plan)?.price || 0
    for (const i of t.items.filter((x) => x.kind === 'Invoice')) {
      const n = balance(t, i)
      open += n.outstanding
      if (i.due < day) late += n.outstanding
      paid += n.applied
    }
  }
  return { mrr, arr: mrr * 12, open: open / 100, late: late / 100, paid: paid / 100 }
}
