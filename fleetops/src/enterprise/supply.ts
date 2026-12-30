import { checkLot, lotFields } from './lots.ts'
import { day, get, round, stock, shift, uid, type Db } from '../domain.ts'
import { entry, records, ensure, type Entry } from './access.ts'
import { feature, unique, sheet, total } from './workflow.ts'
export function free(d: Db, p: string, s: string) {
  return round(
    stock(d, p, s) -
      (d.controlState?.reserved
        .filter((x) => x.part === p && x.store === s)
        .reduce((n, x) => n + x.qty, 0) || 0) -
      total(
        records(d, 'reservation').filter((x) => x.store === s && x.part === p && x.state === 'Reserved'),
        'qty',
      ),
  )
}
export function checkFree(d: Db) {
  for (const x of records(d, 'reservation'))
    ensure(free(d, x.part, x.store) >= 0, 'Insufficient free stock after reservations')
}
export function adjust(
  d: Db,
  e: Entry,
  qty: number,
  store = e.store,
  vehicle = '',
  price = 0,
  job = '',
) {
  ensure(Number.isFinite(qty) && qty !== 0, 'Quantity is required')
  ensure(qty > 0 || free(d, e.part, store) >= -qty, 'Insufficient available stock')
  const lot = e.kind === 'batch' ? e.id : e.lot || ''
  const permission =
    qty < 0 && checkLot(d, e.part, store, lot, -qty, vehicle, day(), e.kind === 'vendorReturn')
  d.moves.unshift({
    ...lotFields(d, lot),
    id: uid(),
    part: e.part,
    store,
    qty: vehicle ? -qty : qty,
    day: day(),
    action: vehicle ? 'Issue' : 'Adjustment',
    vehicle,
    price: price || get(d.parts, e.part).price,
    project: vehicle ? get(d.vehicles, vehicle).project : get(d.stores, store)?.project || e.project,
    target: '',
    job,
  })
  if (permission) permission.issue = d.moves[0].id
}
function received(d: Db, order: string) {
  return records(d, 'receiptNote').filter((x) => x.order === order)
}
function orderLine(d: Db, e: Entry) {
  const o = entry(d, e.order)!
  ensure(o.state === 'Approved', 'Approve the purchase order first')
  e.part = o.part
  e.store = o.store
  e.supplier = o.supplier
  return o
}
function compare(d: Db) {
  return [
    sheet(
      'Quote comparison',
      'Request|Supplier|Price|Lead days|Warranty months|Landed cost',
      records(d, 'quote')
        .sort((a, b) => +a.cost - +b.cost)
        .map((x) => [
          entry(d, x.request)?.ref || '',
          x.supplier,
          +x.price,
          +x.days,
          +x.warranty,
          +x.cost,
        ]),
    ),
    sheet(
      'Supplier performance',
      'Supplier|Orders|Received|Defects|Late receipts|Spend',
      Array.from(new Set(records(d, 'quote').map((x) => x.supplier))).map((s) => {
        const r = records(d, 'receiptNote').filter((x) => x.supplier === s)
        return [
          s,
          records(d, 'order').filter((x) => x.supplier === s).length,
          total(r, 'accepted'),
          total(r, 'rejected'),
          r.filter((x) => x.date > entry(d, x.order)!.due).length,
          total(r, 'amount'),
        ]
      }),
    ),
  ]
}
export const supplyFeatures = [
  feature(
    'supply',
    'batch',
    'Packs, bins & batches',
    'Post a direct delivery in base units. Batch and serial references must be unique.',
    'part:part store:store ref bin serial expiry:date unit:Unit|Litre|Metre packs:positive packSize:positive price:positive',
    (d, e) => {
      unique(records(d, e.kind), e)
      unique(records(d, e.kind), e, 'serial')
      e.base = String(round(+e.packs * +e.packSize))
      adjust(d, e, +e.base, e.store, '', +e.price)
    },
  ),
  feature(
    'supply',
    'fit',
    'Parts compatibility',
    'Find approved equivalents by model or original part number.',
    'part:part vehicle:vehicle original alternative',
    (d, e) => {
      e.model = get(d.vehicles, e.vehicle).model
    },
    '',
    undefined,
    (d) => [
      sheet(
        'Cross references',
        'Model|Item|OEM|Equivalent',
        records(d, 'fit').map((x) => [x.model, get(d.parts, x.part).name, x.original, x.alternative]),
      ),
    ],
  ),
  feature(
    'supply',
    'reservation',
    'Job reservations',
    'Lock stock for an active work order. Issue once to transfer its cost to the vehicle.',
    'job:job part:part store:store qty:positive lot?:@batch',
    (d, e) => {
      const job = get(d.jobs, e.job)
      ensure(!job.done, 'Job already closed')
      e.vehicle = job.vehicle
      e.project = job.project
      checkFree(d)
    },
    'Reserved>Issued',
    (d, e) => {
      ensure(!get(d.jobs, e.job).done, 'Job closed')
      adjust(d, e, -e.qty, e.store, e.vehicle, 0, e.job)
    },
    (d) => [
      sheet(
        'Stock planning · last 30 days',
        'Store|Part|Book|Free|Use|Order · 14d|Activity',
        d.stores.flatMap((s) =>
          d.parts.map((p) => {
            const qty = free(d, p.id, s.id),
              use = (d.stockLedger ?? d.moves)
                .filter(
                  (m) =>
                    m.action === 'Issue' &&
                    m.day >= shift(day(), -29) &&
                    m.part === p.id &&
                    m.store === s.id,
                )
                .reduce((n, x) => n + x.qty, 0)
            return [
              s.name,
              p.name,
              stock(d, p.id, s.id),
              qty,
              use,
              Math.max(0, Math.ceil(p.min + (14 * use) / 30 - qty)),
              use > 0 ? 'Moving' : 'Slow',
            ]
          }),
        ),
      ),
    ],
  ),
  feature(
    'supply',
    'return',
    'Returns & quarantine',
    'Unused parts restore stock at their issue price. Damaged units remain outside available stock.',
    'issue:issue qty:positive condition:Unused|Damaged reason',
    (d, e) => {
      const m = get(d.moves, e.issue)
      ensure(
        m.qty > 0 &&
          total(
            records(d, e.kind).filter((x) => x.issue === e.issue),
            'qty',
          ) <= m.qty,
        'Exceeds original issue',
      )
      e.part = m.part
      e.vehicle = m.vehicle
      e.project = m.project
      e.store = m.store
      e.lot = m.lot || ''
      if (e.condition === 'Unused') adjust(d, e, +e.qty, e.store, m.vehicle, m.price, m.job)
      else {
        e.state = 'Quarantined'
        e.custodian = get(d.stores, m.store).keeper
      }
    },
  ),
  feature(
    'supply',
    'count',
    'Stock count',
    'A separate reviewer posts the variance. Recount if stock moves before approval.',
    'part:part store:store counted:num reason',
    (d, e) => {
      e.book = String(stock(d, e.part, e.store))
      e.variance = String(round(+e.counted - +e.book))
    },
    'Counted>Approved',
    (d, e) => {
      ensure(stock(d, e.part, e.store) === +e.book, 'Stock changed. Recount.')
      if (+e.variance) adjust(d, e, +e.variance)
    },
  ),
  feature(
    'supply',
    'shipment',
    'Transfers in transit',
    'For two stores within the same project. Use Project transfers for cross-project approval.',
    'part:part store:store target:store qty:positive ref lot?:@batch',
    (d, e) => {
      unique(records(d, e.kind), e)
      ensure(e.store !== e.target, 'Check destination and quantities')
      const source = get(d.stores, e.store),
        target = get(d.stores, e.target)
      ensure(
        source?.project && source.project === target?.project,
        'Use Project transfers for cross-project movements. Assign both stores first.',
      )
      adjust(d, e, -e.qty)
    },
    'Dispatched>Received',
    (d, e) => {
      if (+e.received) adjust(d, e, +e.received, e.target)
    },
  ),
  feature(
    'supply',
    'pr',
    'Purchase requests',
    'Obtain independent approval before collecting quotations.',
    'project:project ref part:part store:store qty:positive budget:positive reason',
    (d, e) => unique(records(d, e.kind), e),
    'Requested>Approved',
  ),
  feature(
    'supply',
    'quote',
    'Supplier quotations',
    'Compare landed cost including delivery, lead time and warranty.',
    'request:@pr vendor:@supplier ref price:positive delivery:num days:int warranty:int',
    (d, e) => {
      unique(records(d, e.kind), e)
      const supplier = entry(d, e.vendor)!
      ensure(
        supplier.state !== 'Superseded' && supplier.paused !== 'yes',
        'Use the current supplier revision',
      )
      e.supplier = supplier.name
      e.supplierCode = supplier.ref
      e.supplierAddress = supplier.address
      const pr = entry(d, e.request)!
      ensure(pr.state === 'Approved', 'Request not yet approved')
      e.part = pr.part
      e.store = pr.store
      e.cost = String(round(+pr.qty * +e.price + +e.delivery))
    },
    '',
    undefined,
    compare,
  ),
  feature(
    'supply',
    'limit',
    'Approval limits',
    'Set the financial limit for a storekeeper to approve orders for a site. Above-limit orders go to the administrator.',
    'project:project amount:positive',
    (_, e, a) => ensure(a.role === 'Administrator', 'Administrator only'),
  ),
  feature(
    'supply',
    'order',
    'Purchase orders',
    'Record the selection reason. Orders above budget or approval limit require administrator review.',
    'quote:@quote ref:text:Line_reference due:date reason group?:@order:Existing_PO_first_line',
    (d, e) => {
      unique(records(d, e.kind), e)
      const q = entry(d, e.quote)!,
        pr = entry(d, q.request)!
      ensure(!records(d, 'order').some((x) => x.request === q.request), 'Request already ordered')
      const header = entry(d, e.group)
      if (header)
        ensure(
          header.project === e.project && header.supplierCode === q.supplierCode,
          'PO lines must use the same project and supplier',
        )
      e.po = header?.po || header?.ref || e.ref
      e.supplierCode = q.supplierCode
      const limit = records(d, 'limit').find((x) => x.project === e.project)
      Object.assign(e, {
        supplier: q.supplier,
        request: q.request,
        part: q.part,
        store: q.store,
        qty: pr.qty,
        amount: q.cost,
        price: q.price,
        approval:
          +q.cost > Math.min(+pr.budget, Number(limit?.amount || 0)) ? 'Administrator' : 'Storekeeper',
      })
    },
    'Pending>Approved',
    (_, e, a) =>
      ensure(e.approval === a.role || a.role === 'Administrator', 'Exceeds your approval limit'),
    (d) => [
      sheet(
        'Open quantities',
        'PO|Line|Supplier|Ordered|Received|Remaining|Approver',
        records(d, 'order').map((o) => {
          const r = total(received(d, o.id), 'accepted')
          return [
            o.po || o.ref,
            o.ref,
            o.supplier,
            +o.qty,
            r,
            round(+o.qty - r - Number(o.cancelled || 0)),
            o.state,
          ]
        }),
      ),
    ],
  ),
  feature(
    'supply',
    'receiptNote',
    'Goods received',
    'Post a full or partial GRN. Only accepted units enter usable inventory.',
    'order:@order ref accepted:num rejected:num date:date',
    (d, e) => {
      unique(records(d, e.kind), e)
      const o = orderLine(d, e)
      ensure(
        +e.accepted + +e.rejected > 0 &&
          total(received(d, e.order), 'accepted') <= +o.qty - Number(o.cancelled || 0),
        'Empty or excessive delivery',
      )
      e.price = o.price
      e.amount = String(round(+e.accepted * +o.price))
      if (+e.accepted) adjust(d, e, +e.accepted, e.store, '', +o.price)
    },
  ),
  feature(
    'supply',
    'match',
    'Three-way matching',
    'Match only uninvoiced receipts. Include delivery on the first matched invoice only.',
    'order:@order ref amount:positive qty:positive',
    (d, e) => {
      unique(records(d, e.kind), e)
      const o = orderLine(d, e),
        list = received(d, e.order)
      const returns = records(d, 'vendorReturn').filter((x) => x.order === o.id)
      const invoiced = records(d, 'match').filter(
        (x) => x.order === o.id && x.state === 'Matched' && x.id !== e.id,
      )
      const balance = round(total(list, 'accepted') - total(returns, 'qty') - total(invoiced, 'qty'))
      e.remainingBefore = String(balance)
      e.quantityGap = String(Math.max(0, round(+e.qty - balance)))
      const delivery = invoiced.length ? 0 : +entry(d, o.quote)!.delivery
      let skip = total(invoiced, 'qty'),
        needed = +e.qty,
        cost = delivery
      for (const r of [...list].reverse()) {
        const available =
          +r.accepted -
          total(
            returns.filter((x) => x.grn === r.id),
            'qty',
          )
        const take = Math.min(needed, Math.max(0, available - skip))
        skip = Math.max(0, skip - available)
        needed -= take
        cost += take * Number(r.price || o.price)
      }
      e.priceGap = String(round(+e.amount - cost))
      e.state = +e.quantityGap || +e.priceGap ? 'Investigate' : 'Matched'
    },
  ),
  feature(
    'supply',
    'vendorReturn',
    'Supplier credits',
    'Return defective units from a GRN and calculate credit at the PO price.',
    'grn:@receiptNote qty:positive reason',
    (d, e) => {
      const r = entry(d, e.grn)!
      e.order = r.order
      const o = orderLine(d, e)
      ensure(
        total(
          records(d, e.kind).filter((x) => x.grn === r.id),
          'qty',
        ) <= +r.accepted,
        'Over return',
      )
      adjust(d, e, -e.qty)
      e.credit = String(round(Number(r.price || o.price) * +e.qty))
    },
    'Returned>Credited',
  ),
]
