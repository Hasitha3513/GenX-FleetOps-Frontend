import { day, round } from '../domain/values.ts'
import type { Db, Movement } from '../domain.ts'
export function lotQuantity(d: Db, part: string, store: string, lot = '') {
  return round(
    (d.stockLedger ?? d.moves).reduce(
      (n, m) =>
        m.part !== part || (m.lot || '') !== lot
          ? n
          : n +
            (m.store === store
              ? m.action === 'Issue' || m.action === 'Transfer'
                ? -m.qty
                : m.qty
              : m.target === store
                ? m.qty
                : 0),
      0,
    ),
  )
}
export function checkLot(
  d: Db,
  part: string,
  store: string,
  lot: string,
  qty: number,
  vehicle = '',
  date = day(),
  allowExpired = false,
) {
  const batch = d.office?.entries.find((e) => e.kind === 'batch' && e.id === lot)
  if (lot && (!batch || batch.part !== part)) throw Error('Choose the matching batch')
  const expiry = batch?.expiry || (lot && d.moves.find((m) => m.lot === lot)?.expiry)
  if (expiry && expiry < date && !allowExpired)
    throw Error('Expired batch. Quarantine the remaining units.')
  if (lotQuantity(d, part, store, lot) < qty) throw Error('Insufficient stock in this lot or bin')
  if (vehicle) {
    const model = d.vehicles.find((v) => v.id === vehicle)?.model
    const rules = d.office?.entries.filter((x) => x.kind === 'fit' && x.part === part) ?? []
    if (rules.length && !rules.some((x) => x.model === model)) {
      const sub = d.office?.entries.find(
        (x) =>
          x.kind === 'substitute' &&
          x.vehicle === vehicle &&
          x.part === part &&
          x.store === store &&
          x.state === 'Approved' &&
          !x.issue &&
          +x.qty === qty,
      )
      if (!sub) throw Error('Incompatible part held. Request an approved substitute for this quantity.')
      return sub
    }
  }
}
export function lotFields(d: Db, lot = ''): Pick<Movement, 'lot' | 'bin' | 'expiry' | 'lotRef'> {
  const b = d.office?.entries.find((x) => x.id === lot)
  return { lot, bin: b?.bin, expiry: b?.expiry, lotRef: b?.ref }
}
