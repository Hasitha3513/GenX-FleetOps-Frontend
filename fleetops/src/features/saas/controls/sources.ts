import type { Db } from '../../../domain.ts'
import type { F } from './core.ts'

// Versioned synthetic periods for the local preview only. No tax rates.
export const tables = [2025, 2026, 2027].flatMap((year) =>
  ['Regular', 'Lump_sum', 'Final'].map((category) => ({
    tableReference: 'DEMO-' + year + '-' + category.toUpperCase() + '-V1',
    category,
    start: year + '-01-01',
    end: year + '-12-31',
  })),
)
export function postedTransfers(db?: Db) {
  return (db?.transfers ?? []).filter(
    (t) => t.kind === 'Stock' && (t.state === 'In transit' || t.state === 'Received'),
  )
}
export function sourceFields(key: string, value: string, db?: Db): F {
  if (key === 'tableReference') {
    const table = tables.find((t) => t.tableReference === value)
    return table ? { ...table } : { tableReference: '', category: '', start: '', end: '' }
  }
  const t = postedTransfers(db).find((t) => t.id === value)
  return t
    ? {
        transfer: t.id,
        part: t.part,
        store: t.from,
        destination: t.to,
        sent: String(t.qty),
        received: String(t.received),
      }
    : { transfer: '', part: '', store: '', destination: '', sent: '', received: '' }
}
