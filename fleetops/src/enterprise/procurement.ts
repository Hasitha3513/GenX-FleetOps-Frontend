import { day, get, round, stock, type Db } from '../domain.ts'
import { entry, ensure, records } from './access.ts'
import { feature, sheet, total } from './workflow.ts'
import { adjust } from './supply.ts'
import { lotQuantity } from './lots.ts'
export function lotReport(d: Db) {
  return d.stores.flatMap((s) =>
    d.parts.flatMap((p) => {
      const ledger = d.stockLedger ?? d.moves
      const lots = new Set([
        '',
        ...ledger
          .filter((m) => m.part === p.id && (m.store === s.id || m.target === s.id) && m.lot)
          .map((m) => m.lot!),
      ])
      return [...lots].map((id) => {
        const x = id ? ledger.find((m) => m.lot === id) : undefined
        const expiry = x?.expiry || ''
        return [
          s.name,
          p.name,
          x?.lotRef || 'Unbatched',
          x?.bin || 'General',
          lotQuantity(d, p.id, s.id, id),
          stock(d, p.id, s.id),
          expiry || '—',
          expiry && expiry < day() ? 'Expired · blocked' : 'Available',
        ]
      })
    }),
  )
}
export const procurement = [
  feature(
    'supply',
    'shortage',
    'Transfer shortages',
    'Open a shortage to record the independent resolution. Physical receipt remains unchanged.',
    '',
    undefined,
    'Open>Resolved',
  ),
  feature(
    'supply',
    'lotReport',
    'Lot and bin balances',
    'Expired lots stay on the books but cannot be issued. The total includes all lots at that location.',
    '',
    undefined,
    '',
    undefined,
    (d) => [
      sheet('Stock by location', 'Store|Part|Lot|Bin|Units|Store total|Expiry|Status', lotReport(d)),
    ],
  ),
  feature(
    'supply',
    'substitute',
    'Substitute approvals',
    'One authorization applies to one issue for the specified vehicle, part, store and quantity.',
    'vehicle:vehicle store:store part:part qty:positive substitute reason',
    undefined,
    'Pending>Approved',
  ),
  feature(
    'supply',
    'disposition',
    'Quarantine decisions',
    'Discharge one damaged return. Repair restores units. A supplier credit or write-off records the recovery or loss against the original charge.',
    'item:@return action:Repair|Supplier_credit|Write_off ref reason',
    (d, e, a) => {
      const item = entry(d, e.item)!
      ensure(item.state === 'Quarantined', 'Choose an unresolved damaged return')
      const m = get(d.moves, item.issue)
      Object.assign(e, {
        part: item.part,
        lot: item.lot || '',
        store: item.store,
        custodian: item.custodian,
        qty: item.qty,
      })
      if (e.action === 'Repair') adjust(d, e, +item.qty, item.store, m.vehicle, m.price, m.job)
      else e[e.action === 'Write_off' ? 'loss' : 'credit'] = String(round(+item.qty * m.price))
      item.state = e.action
      item.disposition = e.id
      item.closedBy = a.name
    },
    '',
    undefined,
    (d) => [
      sheet(
        'Awaiting a decision',
        'Part|Quantity|Custodian|Reason',
        records(d, 'return')
          .filter((x) => x.state === 'Quarantined')
          .map((x) => [get(d.parts, x.part).name, x.qty, x.custodian || 'Unassigned', x.reason]),
      ),
    ],
  ),
  feature(
    'supply',
    'supplier',
    'Supplier register',
    'Keep a unique supplier code. Select the current version to update contact details without changing past quotations.',
    'ref:text:Supplier_code name address previous?:@supplier',
    (d, e, a) => {
      e.ref = e.ref.toUpperCase()
      const prior = records(d, e.kind).find(
        (x) => x.id !== e.id && x.ref === e.ref && x.state !== 'Superseded',
      )
      ensure(prior ? prior.id === e.previous : !e.previous, 'Duplicate code or mismatched supplier')
      if (prior) {
        ensure(!prior.ownerId || a.role === 'Administrator', 'Edit hire suppliers in Suppliers.')
        for (const k of [
          'ownerId',
          'types',
          'entity',
          'phone',
          'email',
          'contact',
          'registration',
          'tax',
          'terms',
          'region',
          'rating',
          'notes',
          'paused',
        ])
          if (prior[k]) e[k] = prior[k]
        prior.state = 'Superseded'
      }
    },
  ),
  feature(
    'supply',
    'amend',
    'Purchase line revisions',
    'Choose a line. Revise total units and future unit price or cancel its outstanding balance. A different Super Admin must authorize the change.',
    'order:@order action:Revise|Cancel qty?:positive price?:positive reason',
    (d, e) => {
      const o = entry(d, e.order)!
      ensure(o.state === 'Approved' && !o.cancelled, 'Select an approved open line')
      const received = total(
        records(d, 'receiptNote').filter((x) => x.order === o.id),
        'accepted',
      )
      ensure(
        received < +o.qty && (e.action === 'Cancel' || (e.qty && e.price && +e.qty >= received)),
        'Enter a price and total quantity covering prior deliveries',
      )
      e.oldQty = o.qty
      e.oldPrice = o.price
      e.accepted = String(received)
      o.state = 'Revision pending'
    },
    'Pending>Approved',
    (d, e, a) => {
      const o = entry(d, e.order)!
      ensure(
        a.role === 'Administrator' && o.state === 'Revision pending',
        'Administrator review required',
      )
      if (e.action === 'Cancel') o.cancelled = String(round(+o.qty - Number(e.accepted)))
      else {
        o.qty = e.qty
        o.price = e.price
      }
      const delivered = total(
        records(d, 'receiptNote').filter((x) => x.order === o.id),
        'amount',
      )
      o.amount = String(
        round(
          delivered +
            (+o.qty - Number(e.accepted) - Number(o.cancelled || 0)) * +o.price +
            Number(entry(d, o.quote)?.delivery || 0),
        ),
      )
      o.state = 'Approved'
    },
  ),
]
