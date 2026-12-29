import { round, type Db } from '../domain.ts'
import { feature } from './workflow.ts'
import { ensure } from './access.ts'
import { lotQuantity } from './lots.ts'
import { adjust } from './supply.ts'
export function labels(d: Db) {
  const moves = d.stockLedger ?? d.moves
  return d.stores.flatMap((s) =>
    d.parts.flatMap((p) => {
      const lots = new Set([
        '',
        ...moves
          .filter((m) => m.part === p.id && m.lot && (m.store === s.id || m.target === s.id))
          .map((m) => m.lot!),
      ])
      return [...lots].map((lot) => {
        const b = lot && moves.find((x) => x.lot === lot)
        const bin = (b && b.bin) || 'General'
        return {
          store: s.id,
          part: p.id,
          lot,
          bin,
          project: s.project || '',
          code: ['FO1', s.id, p.id, lot || '-'].join(':'),
          description: [s.name, p.sku, p.name, bin, (b && b.lotRef) || 'Unbatched'].join(' · '),
        }
      })
    }),
  )
}
export const mobileStock = [
  feature(
    'supply',
    'blindCount',
    'Blind mobile count',
    'Print a bin label, scan it and count twice without seeing the recorded quantity. A different reviewer confirms the variance.',
    'scan:scan:Part_and_bin_QR counted:num recount:num',
    (d, e) => {
      const match = labels(d).find((x) => x.code === e.scan)
      ensure(match, 'Unknown part or bin')
      ensure(+e.counted === +e.recount, 'Counts differ. Recount before submission.')
      const book = lotQuantity(d, match.part, match.store, match.lot)
      Object.assign(e, match, {
        book: String(book),
        variance: String(round(+e.counted - book)),
        movement:
          d.moves.find(
            (m) => m.part === match.part && (m.store === match.store || m.target === match.store),
          )?.id || '',
      })
    },
    'Counted>Approved',
    (d, e) => {
      ensure(
        (d.moves.find((m) => m.part === e.part && (m.store === e.store || m.target === e.store))?.id ||
          '') === e.movement && lotQuantity(d, e.part, e.store, e.lot) === +e.book,
        'Stock changed. Recount.',
      )
      if (+e.variance) adjust(d, e, +e.variance)
    },
  ),
]
