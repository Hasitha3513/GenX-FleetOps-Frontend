import { phases, grades } from './projectConfig.ts'
import { preparePeople } from './people.ts'
import { prepare } from './plants.ts'
import { ensure, setup } from './access.ts'
import { get, uid, type Db } from '../domain.ts'
export function validate(d: Db) {
  ensure(d && typeof d === 'object' && typeof d.manager === 'string', 'Not a GeneX FleetOps backup')
  for (const k of [
    'vehicles',
    'projects',
    'drivers',
    'owners',
    'parts',
    'stores',
    'jobs',
    'fuel',
    'runs',
    'moves',
  ] as const) {
    const list = d[k]
    ensure(
      Array.isArray(list) &&
        list.every((x) => x && typeof x.id === 'string' && x.id) &&
        new Set(list.map((x) => x.id)).size === list.length,
      'Bad or duplicate ' + k,
    )
  }
  delete d.stockLedger
  for (const s of d.stores) ensure(!s.project || get(d.projects, s.project), 'Invalid store project')
  for (const p of d.projects)
    ensure(
      Number.isFinite(p.cap) &&
        Number.isFinite(p.level) &&
        p.level >= 0 &&
        p.level <= p.cap &&
        (p.cap > 0 || (p.id === 'garage-main' && p.cap === 0 && p.level === 0)),
      'Invalid tank',
    )
  const codes = new Set<string>()
  for (const p of d.projects) {
    const a = p.profile,
      c = p.storage
    if (a) {
      ensure(
        a.code?.trim() &&
          !codes.has(a.code.toUpperCase()) &&
          phases.includes(a.phase) &&
          Number.isInteger(a.maxPlant) &&
          a.maxPlant >= 0 &&
          a.progress >= 0 &&
          a.progress <= 100,
        'Invalid project profile',
      )
      codes.add(a.code.toUpperCase())
    }
    if (c)
      ensure(
        c.name?.trim() && grades.includes(c.grade) && c.low > 0 && c.low < c.target && c.target <= 100,
        'Invalid storage settings',
      )
    if (p.milestones)
      ensure(
        Array.isArray(p.milestones) && p.milestones.every((m) => m.id && m.title && m.due),
        'Invalid milestones',
      )
  }
  for (const t of d.office?.entries ?? [])
    if (t.kind === 'tank')
      ensure(
        get(d.projects, t.project) &&
          Number.isFinite(+t.capacity) &&
          +t.capacity > 0 &&
          +t.level >= 0 &&
          +t.level <= +t.capacity,
        'Invalid additional tank',
      )
  for (const v of d.vehicles)
    ensure(
      (v.assetEnabled === undefined || typeof v.assetEnabled === 'boolean') &&
        v.plate &&
        ['HR', 'KM'].includes(v.unit) &&
        Number.isFinite(v.meter) &&
        (!v.owner || get(d.owners, v.owner)) &&
        (!v.project || get(d.projects, v.project)),
      'Invalid vehicle reference',
    )
  for (const r of d.runs)
    ensure(
      get(d.vehicles, r.vehicle) &&
        get(d.drivers, r.driver) &&
        get(d.projects, r.project) &&
        Number.isFinite(Date.parse(r.start)) &&
        Number.isFinite(r.from) &&
        (!r.end ||
          (Number.isFinite(Date.parse(r.end)) &&
            (r.state === 'Cancelled' ? r.to === r.from : Number(r.to) > r.from))),
      'Invalid running log',
    )
  for (const rights of Object.values(d.office?.actions ?? {}))
    ensure(
      Array.isArray(rights) && rights.every((k) => ['post', 'approve', 'export'].includes(k)),
      'Invalid action permissions',
    )
  for (const m of d.moves)
    ensure(get(d.parts, m.part) && get(d.stores, m.store) && Number.isFinite(m.qty), 'Invalid movement')
  for (const row of [...d.fuel, ...d.jobs])
    ensure(!row.vehicle || get(d.vehicles, row.vehicle), 'Missing vehicle')
  const o = setup(d)
  ensure(
    Array.isArray(o.accounts) &&
      o.accounts.some((x) => x.role === 'Administrator') &&
      Array.isArray(o.log) &&
      Array.isArray(o.entries) &&
      o.grants,
    'Invalid office',
  )
  const transferIds = new Set<string>()
  for (const t of d.transfers ?? []) {
    ensure(
      t.id &&
        !transferIds.has(t.id) &&
        ['Stock', 'Fuel'].includes(t.kind) &&
        t.source !== t.destination &&
        get(d.projects, t.source) &&
        get(d.projects, t.destination) &&
        t.qty > 0 &&
        Number.isFinite(t.qty) &&
        t.received >= 0 &&
        t.received <= t.qty &&
        Array.isArray(t.events) &&
        t.events.length,
      'Invalid transfer',
    )
    transferIds.add(t.id)
    const approvals = t.events.filter((x) => x.action === 'Approve'),
      sends = t.events.filter((x) => x.action === 'Dispatch'),
      receipts = t.events.filter((x) => x.action === 'Receive')
    ensure(
      [
        'Destination review',
        'Source review',
        'Approved',
        'In transit',
        'Received',
        'Rejected',
        'Cancelled',
      ].includes(t.state) &&
        approvals.length <= 2 &&
        !approvals.some((x) => x.actor === t.maker) &&
        new Set(approvals.map((x) => x.actor)).size === approvals.length,
      'Invalid transfer approvals',
    )
    if (['Approved', 'In transit', 'Received'].includes(t.state))
      ensure(approvals.length === 2, 'Missing transfer approvals')
    ensure(
      sends.length === (['In transit', 'Received'].includes(t.state) ? 1 : 0) &&
        (!sends.length || sends[0].amount === t.qty) &&
        Math.round(receipts.reduce((n, e) => n + Number(e.amount), 0) * 100) ===
          Math.round(t.received * 100) &&
        (t.state === 'Received') === (t.received === t.qty),
      'Transfer quantities do not reconcile',
    )
    if (t.kind === 'Stock')
      for (const event of [...sends, ...receipts])
        ensure(
          d.moves.some(
            (m) =>
              m.id === event.movement &&
              m.transfer === t.id &&
              m.part === t.part &&
              m.qty === (event.action === 'Dispatch' ? -1 : 1) * Number(event.amount),
          ),
          'Transfer movement missing',
        )
  }
  return preparePeople(prepare(d))
}
export function importRows(d: Db, text: string) {
  const rows = text
      .replace(/^\uFEFF/, '')
      .trim()
      .split(/\r?\n/),
    h = rows.shift()?.trim()
  ensure(h === 'name,phone,reference', 'Use the exact column headers below')
  const seen = new Set(d.drivers.map((x) => x.details.toLowerCase()))
  return rows.map((r, i) => {
    const cells = r.split(',').map((x) => x.trim()),
      key = cells[2]?.toLowerCase()
    const problem =
      cells.length !== 3 || cells.some((x) => !x)
        ? 'Missing or extra column'
        : seen.has(key)
          ? 'Duplicate identity'
          : ''
    seen.add(key)
    return { cells, problem, driver: true, row: i + 2 }
  })
}
export function mergeRows(d: Db, text: string) {
  const rows = importRows(d, text)
  ensure(rows.length > 0 && !rows.some((x) => x.problem), 'Resolve all input errors first')
  for (const { cells } of rows)
    d.drivers.push({ id: uid(), name: cells[0], phone: cells[1], details: cells[2] })
}
