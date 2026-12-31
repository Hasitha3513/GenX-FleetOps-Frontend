import { postedTransfers, sourceFields } from './sources.ts'
import { spec, check, money, fmt, today, noCycle, type F, type State } from './core.ts'
import { checkClearance } from '../../../enterprise/clearance.ts'
import { free } from '../../../enterprise/supply.ts'
import { status, type Db } from '../../../domain.ts'
const item = 'part:part store:store '
const plant = 'plant:plant '
const same = (x: F, v: F) => x.part === v.part && x.store === v.store
function quantity(rows: F[], key: string) {
  return rows.reduce((n, x) => n + Number(x[key]), 0)
}
function holds(s: State, includeShutdown = true) {
  const ids = new Set<string>()
  for (const code of ['M24.09', 'M25.03', 'M25.05', 'M31.03']) {
    if (!includeShutdown && code === 'M25.05') continue
    const rows = s.rows(code)
    for (const r of rows)
      if (r.action === 'Block' && !rows.some((x) => x.release === r.ref && x.action === 'Release'))
        ids.add(r.plant)
  }
  return [...ids]
}
function reserved(s: State) {
  const list = s.rows('M22.03')
  return list.filter((x) => x.action === 'Reserve' && !list.some((y) => y.release === x.ref))
}
export function attach(s: State, db: Db) {
  db.controlState = {
    holds: holds(s),
    serviceBlocks: holds(s, false),
    reserved: reserved(s).map((x) => ({ part: x.part, store: x.store, qty: +x.qty })),
    meters: s.rows('M25.01').map((x) => ({
      plant: x.plant,
      serial: x.serial,
      reading: +x.reading,
      old: +x.previous,
      ref: x.ref,
    })),
  }
}
function available(v: F, s: State) {
  const stock = free(s.db!, v.part, v.store)
  return (
    stock -
    (s.db?.controlState
      ? 0
      : quantity(
          reserved(s).filter((x) => same(x, v)),
          'qty',
        ))
  )
}
export function safety(code: string, extra: string) {
  return spec(
    plant + 'action:Block|Release release?:' + code + ' inspection:Failed|Passed evidence ' + extra,
    (v, s) => {
      if (v.action === 'Release') {
        const old = s.one(code, v.release)
        check(
          old.action === 'Block' &&
            old.plant === v.plant &&
            v.inspection === 'Passed' &&
            !s.rows(code).some((x) => x.release === old.ref),
          'Open restriction and passed inspection required.',
        )
        if (code === 'M25.05') {
          check(old.shutdown === v.shutdown, 'Use the shutdown named in the original block.')
          const until = old.windowEnd && old.windowEnd > today() ? old.windowEnd : today()
          const open = s.db!.jobs.filter(
            (j) =>
              j.vehicle === old.plant &&
              j.status !== 'Completed' &&
              (j.status === 'In progress' || !j.due || j.due <= until),
          )
          check(
            !open.length && v.remainingJobs === '0',
            'Other shutdown jobs remain. ' + open.map((j) => j.title || j.id).join(', '),
          )
        }
      } else check(!v.release, 'Do not specify a release when blocking.')
      if (code === 'M25.03') {
        check(+v.toHour > +v.fromHour && +v.toHour <= 24, 'Use an outage interval within 0–24.')
        const hours = new Set<number>()
        for (const x of [
          ...s
            .rows(code)
            .filter((x) => x.plant === v.plant && x.outageDate === v.outageDate && x.action === 'Block'),
          ...(v.action === 'Block' ? [v] : []),
        ])
          for (let i = +x.fromHour; i < +x.toHour; i++) hours.add(i)
        return v.action + ' · merged downtime ' + hours.size + ' h'
      }
      return v.action + ' · ' + v.plant
    },
  )
}
function ready(v: F, s: State) {
  const db = s.db!,
    p = db.vehicles.find((x) => x.id === v.plant)!
  check(
    !holds(s).includes(v.plant) && status(db, p) === 'Available',
    'Plant unavailable or under restriction.',
  )
  checkClearance(db, p, v.driver, v.start + 'T00:00', v.end + 'T23:59')
}
const trip = plant + 'driver:driver start:date end:date '
export const operations = {
  'M22.01': spec(item + 'serial made:date expiry:date action:Register|Recall', (v, s) => {
    const prev = s.rows('M22.01').find((x) => x.serial === v.serial && x.part === v.part)
    check(
      v.expiry >= v.made && (v.action === 'Register' ? !prev : prev?.action === 'Register'),
      'Invalid date or serial history.',
    )
    return v.action + ' · ' + v.serial
  }),
  'M22.02': spec(item + 'lot?:M22.01 qty:int sourceMovement', (v, s) => {
    if (v.lot) {
      const x = s.one('M22.01', v.lot)
      check(
        same(x, v) &&
          x.action === 'Register' &&
          +v.qty === 1 &&
          x.expiry >= today() &&
          !s
            .rows('M22.01')
            .some((y) => y.part === x.part && y.serial === x.serial && y.action === 'Recall'),
        'Unavailable serial or incorrect quantity.',
      )
    }
    check(
      +v.qty > 0 &&
        available(v, s) >= +v.qty &&
        !s.rows('M22.02').some((x) => x.sourceMovement === v.sourceMovement),
      'Duplicate movement or insufficient stock.',
    )
    return 'Issue check · available after issue ' + (available(v, s) - Number(v.qty))
  }),
  'M22.03': spec(item + 'action:Reserve|Release qty:int release?:M22.03 purpose', (v, s) => {
    if (v.action === 'Release')
      check(
        reserved(s).some((x) => x.ref === v.release && same(v, x) && +v.qty === +x.qty),
        'Choose the matching open reservation.',
      )
    else check(!v.release && +v.qty > 0 && available(v, s) >= +v.qty, 'Insufficient free stock.')
    return v.action + ' · ' + v.qty + ' units'
  }),
  'M22.04': spec(
    'transfer:stockTransfer ' + item + 'destination:store sent:amount received:amount reciprocal?',
    (v, s) => {
      const t = postedTransfers(s.db).find((t) => t.id === v.transfer)
      check(
        t &&
          t.from !== t.to &&
          t.qty > 0 &&
          t.received >= 0 &&
          t.received <= t.qty &&
          (t.state === 'Received') === (t.received === t.qty),
        'Choose a dispatched stock transfer.',
      )
      check(
        Object.entries(sourceFields('transfer', v.transfer, s.db)).every(([k, value]) => v[k] === value),
        'Transfer changed. Select it again.',
      )
      const moves = s.db!.moves.filter((m) => m.transfer === t.id)
      const dispatched = moves.filter((m) => m.store === t.from && m.qty < 0)
      const receipts = moves.filter((m) => m.store === t.to && m.qty > 0)
      check(
        moves.every((m) => m.part === t.part) &&
          dispatched.length === 1 &&
          dispatched[0].qty === -t.qty &&
          moves.length === 1 + receipts.length &&
          Math.abs(receipts.reduce((n, m) => n + m.qty, 0) - t.received) < 0.000001,
        'Transfer does not match posted stock movements.',
      )
      const old = s.rows('M22.04').find((x) => x.transfer === v.transfer || x.transfer === t.ref)
      check(
        !old ||
          (same(v, old) &&
            old.destination === v.destination &&
            +old.sent === +v.sent &&
            +v.received > +old.received),
        'Use cumulative receipts for the same transfer.',
      )
      return (
        Math.round((+v.sent - +v.received) * 100) / 100 + ' in transit · reconcile with Store transfers'
      )
    },
  ),
  'M22.05': spec(item + 'layer units:int consumed:int landedCost:amount basis', (v, s) => {
    check(
      +v.units > 0 &&
        +v.consumed <= +v.units &&
        !s.rows('M22.05').some((x) => x.layer === v.layer && same(x, v)),
      'Invalid or duplicate layer.',
    )
    const used = Math.round(money(v.landedCost) * (+v.consumed / +v.units))
    return 'Consumed ' + fmt(used) + ' · remaining inventory ' + fmt(money(v.landedCost) - used)
  }),
  'M22.06': spec(item + 'counted:int countSheet', (v, s) => {
    check(
      !s.rows('M22.06').some((x) => same(v, x) && x.countSheet === v.countSheet),
      'Count already recorded.',
    )
    return 'Blind count submitted · ' + v.counted
  }),
  'M22.07': spec(item + 'target:int inbound:int orderReference', (v, s) => {
    const qty = Math.max(0, +v.target - available(v, s) - Number(v.inbound))
    check(
      qty > 0 && !s.rows('M22.07').some((x) => same(x, v) && x.orderReference === v.orderReference),
      'No shortage or already suggested.',
    )
    return 'Reorder ' + qty
  }),
  'M22.08': spec(
    item +
      'supplier agreement qty:int event:Possession|Consumption|Sale settlementTrigger:Consumption|Sale',
    (v) => {
      check(+v.qty > 0, 'Enter quantity.')
      return v.event === v.settlementTrigger ? 'Settlement due' : 'Supplier owned · no settlement'
    },
  ),
  'M22.09': spec('kit:part component:part qty:int method:Kit|Components', (v, s) => {
    const rows = s.rows('M22.09')
    noCycle(rows, 'kit', 'component', v.kit, v.component)
    check(
      +v.qty > 0 &&
        !rows.some((x) => x.kit === v.kit && (x.method !== v.method || x.component === v.component)),
      'Duplicate component or mixed deduction.',
    )
    return 'Deduct ' + v.method
  }),
  'M24.01': spec(trip + 'documentExpiry:date', (v, s) => {
    ready(v, s)
    check(v.documentExpiry >= v.end, 'Document expires before the trip ends.')
    return 'Cleared through ' + v.end
  }),
  'M24.02': spec(trip + 'requiredClass licenceClass validUntil:date', (v, s) => {
    ready(v, s)
    check(
      v.requiredClass === v.licenceClass &&
        v.validUntil >= v.end &&
        !s.rows('M24.02').some((x) => x.driver === v.driver && x.start <= v.end && x.end >= v.start),
      'Class, dates or assignment conflict.',
    )
    return 'Qualified · ' + v.driver + ' · ' + v.start + ' – ' + v.end
  }),
  'M24.03': spec('route sequence:int stop windowStart:int windowEnd:int arrival:int', (v, s) => {
    check(
      +v.sequence > 0 &&
        +v.windowStart <= +v.windowEnd &&
        Math.max(+v.arrival, +v.windowEnd) < 1440 &&
        !s.rows('M24.03').some((x) => x.route === v.route && +x.sequence === +v.sequence),
      'Use a unique sequence and minutes from midnight.',
    )
    return +v.arrival < +v.windowStart || +v.arrival > +v.windowEnd
      ? 'Outside customer window'
      : 'On time'
  }),
  'M24.04': spec(
    trip + 'packageId units:int weight:amount volume:amount maxWeight:amount maxVolume:amount',
    (v, s) => {
      ready(v, s)
      check(
        +v.units > 0 &&
          +v.weight > 0 &&
          +v.volume > 0 &&
          +v.weight <= +v.maxWeight &&
          +v.volume <= +v.maxVolume,
        'Check manifest and capacity.',
      )
      check(
        !s
          .rows('M24.04')
          .some(
            (x) =>
              x.start <= v.end &&
              v.start <= x.end &&
              (x.packageId === v.packageId || x.plant === v.plant || x.driver === v.driver),
          ),
        'Package or crew already assigned.',
      )
      return 'Checked · ' + v.packageId + ' · ' + v.units + ' units'
    },
  ),
  'M24.05': spec(
    'manifest:M24.04 accepted:int refused:int damaged:int recipient receipt quarantineBin?',
    (v, s) => {
      const trip = s.one('M24.04', v.manifest)
      check(
        !s.rows('M24.05').some((x) => x.manifest === v.manifest) &&
          +v.accepted + +v.refused + +v.damaged === +trip.units &&
          (!+v.damaged || v.quarantineBin),
        'Reconcile every unit once and assign damaged stock to quarantine.',
      )
      return 'Accepted ' + v.accepted + ' · return ' + v.refused + ' · quarantine ' + v.damaged
    },
  ),
  'M24.06': spec(
    plant + 'opening:amount closing:amount fuelCost:amount otherCost:amount voucher?',
    (v) => {
      check(+v.closing >= +v.opening, 'Decreasing meter.')
      const distance = +v.closing - +v.opening
      return (
        (!v.voucher ? 'Missing fuel evidence · ' : '') +
        (distance
          ? 'Cost per unit ' + fmt(Math.round((money(v.fuelCost) + money(v.otherCost)) / distance))
          : 'Excluded · no usage')
      )
    },
  ),
  'M24.07': spec(
    'manifest:M24.04 cash:amount card:amount cashRefunds:amount verifiedCash:amount handover',
    (v, s) => {
      check(
        !s.rows('M24.07').some((x) => x.manifest === v.manifest) &&
          money(v.cash) - money(v.cashRefunds) === money(v.verifiedCash),
        'Duplicate or cash variance. Exclude card receipts.',
      )
      return 'Verified cash ' + v.verifiedCash + ' · card ' + v.card
    },
  ),
  'M24.08': spec(
    'carrier invoice agreedKm:amount billedKm:amount toleranceKm:amount freight:amount companyCost:amount',
    (v, s) => {
      check(
        !s.rows('M24.08').some((x) => x.carrier === v.carrier && x.invoice === v.invoice),
        'Duplicate freight invoice.',
      )
      return (
        (money(v.billedKm) > money(v.agreedKm) + money(v.toleranceKm) ? 'Review distance · ' : '') +
        'Carrier ' +
        v.freight +
        ' · company ' +
        v.companyCost
      )
    },
  ),
  'M24.09': safety('M24.09', 'claim claimStatus:Open|Closed'),
  'M24.10': spec(
    'route sequence:int opening:int delivered:int collected:int returned:int capacity:int',
    (v, s) => {
      const prev = s.rows('M24.10').find((x) => x.route === v.route)
      check(
        +v.sequence === (prev ? +prev.sequence + 1 : 1) &&
          (!prev ||
            (+v.opening === +prev.opening - +prev.delivered + +prev.collected + +prev.returned &&
              +prev.capacity === +v.capacity)),
        'Continue from the prior stop balance.',
      )
      const next = +v.opening - +v.delivered + +v.collected + +v.returned
      check(
        +v.opening <= +v.capacity && +v.delivered <= +v.opening && next <= +v.capacity,
        'Stop exceeds capacity or available load.',
      )
      return 'On board ' + next + ' / ' + v.capacity
    },
  ),
  'M25.01': spec(plant + 'serial previous:amount reading:amount reason', (v, s) => {
    check(
      s.db!.vehicles.find((x) => x.id === v.plant)?.meter === +v.previous &&
        !s.rows('M25.01').some((x) => x.plant === v.plant && x.serial === v.serial),
      'Stale reading or reused serial.',
    )
    return 'Replacement approval · ' + v.previous + ' → ' + v.reading
  }),
  'M25.02': spec(plant + 'service window due:date used:amount threshold:amount', (v, s) => {
    check(
      (v.due <= today() || +v.used >= +v.threshold) &&
        !s
          .rows('M25.02')
          .some((x) => x.plant === v.plant && x.service === v.service && x.window === v.window),
      'Not due or service window already scheduled.',
    )
    return 'One job · ' + v.service + ' · ' + v.window
  }),
  'M25.03': safety('M25.03', 'outageDate:date fromHour:int toHour:int'),
  'M25.04': spec(
    plant + 'workOrder part:part issued:int used:int reversal? inspection:Passed|Failed warranty:amount',
    (v, s) => {
      check(
        +v.used <= +v.issued &&
          (+v.used === +v.issued || v.reversal) &&
          v.inspection === 'Passed' &&
          !s.rows('M25.04').some((x) => x.workOrder === v.workOrder && x.part === v.part),
        'Pass inspection and link unused parts to a reversal exactly once.',
      )
      return 'Return ' + (+v.issued - +v.used) + ' · warranty ' + v.warranty
    },
  ),
  'M25.05': safety('M25.05', 'shutdown remainingJobs:int windowEnd?:date'),
}
