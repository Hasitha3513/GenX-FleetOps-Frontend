import { day, amount, round, eligible, first, stats, stock, status, shift, type Db } from '../domain.ts'
import { records, type Actor } from './access.ts'
import { asset, budget, due } from './finance.ts'
import { readings } from './observations.ts'
import { ownerAccount } from './sites.ts'
import { free } from './supply.ts'
import { total } from './workflow.ts'
export const names = [
  'CEO',
  'Fleet',
  'Vehicle',
  'Project',
  'Fuel',
  'Maintenance',
  'Inventory',
  'Hire',
  'Financial',
  'Driver',
  'Live tracking',
  'Supervisor',
] as const
export type Name = (typeof names)[number]
export function boardsFor(a: Actor): readonly Name[] {
  const map: Record<string, Name[]> = {
    Supervisor: ['Supervisor', 'Fleet', 'Project', 'Driver', 'Fuel'],
    Technician: ['Maintenance', 'Vehicle'],
    Storekeeper: ['Inventory', 'Fuel'],
    Dispatcher: ['Fleet', 'Project', 'Driver', 'Live tracking'],
    Accountant: ['Financial', 'Hire', 'Project'],
  }
  return map[a.role] || names
}
type Cell = number | string
export interface Board {
  title: string
  columns: string[]
  rows: Cell[][]
  metrics: [string, Cell][]
  series: number[]
  link: string
  rank?: boolean
}
const fmt = (n: number) => 'Rs. ' + round(n).toLocaleString('en-US')
const pc = (a: number, b: number) => (b ? round((a * 100) / b) + '%' : '—')
export function model(db: Db, name: Name, project: string, month: string, vehicle: string): Board {
  const from = month + '-01',
    until = shift(first(from, 1), -1)
  const s = { from, until, project },
    all = stats(db, s)
  const fleet = db.vehicles.filter((v) => !project || v.project === project)
  const sites = db.projects.filter((x) => !project || x.id === project)
  const runs = db.runs.filter(
    (r) => (!project || project === r.project) && day(r.start).startsWith(month),
  )
  const jobs = db.jobs.filter(
    (j) => (!project || project === j.project) && ((j.done || j.due).startsWith(month) || !j.done),
  )
  const daily = Array.from({ length: Number(until.slice(-2)) }, (_, i) => shift(from, i))
  const months = Array.from({ length: 6 }, (_, i) => first(from, i - 5))
  const trend = months.map((t) => ({
    t,
    x: stats(db, { project, from: t, until: shift(first(t, 1), -1) }),
  }))
  const use = (k: string) => fleet.filter((v) => status(db, v) === k).length
  const scopedRuns = runs.filter((x) => x.state === 'Approved')
  const money: [string, Cell][] = [
    ['Project charges', fmt(all.revenue)],
    ['Operating cost', fmt(all.cost)],
    ['Operating profit', fmt(all.profit)],
    ['Return on cost', pc(all.profit, all.cost)],
  ]
  switch (name) {
    case 'CEO': {
      const assets = fleet
        .filter((x) => !x.owner)
        .map((v) => asset(db, v))
        .filter((x) => x.capital)
      const capital = assets.reduce((n, x) => n + x.capital, 0)
      return {
        title: 'Operating performance · six months',
        link: 'finance/asset',
        metrics: [
          ['Invested capital', fmt(capital)],
          [
            'Asset return · lifetime',
            pc(
              assets.reduce((n, x) => n + x.net, 0),
              capital,
            ),
          ],
          money[2],
          ['Operating margin', pc(all.profit, all.revenue)],
        ],
        columns: ['Month', 'Charges', 'Cost', 'Profit', 'Return on cost'],
        rows: trend.map(({ t, x }) => [
          t.slice(0, 7),
          x.revenue,
          x.cost,
          x.profit,
          pc(x.profit, x.cost),
        ]),
        series: [1, 2],
      }
    }
    case 'Fleet': {
      const hours = new Set(scopedRuns.map((x) => x.vehicle))
      return {
        title: 'Current fleet by site',
        link: 'vehicles',
        metrics: [
          ['Vehicles', fleet.length],
          ['Running now', use('Running')],
          ['Available incl. running', pc(use('Available') + use('Running'), fleet.length)],
          ['Used this month', pc(fleet.filter((v) => hours.has(v.id)).length, fleet.length)],
        ],
        columns: ['Site', 'Running', 'Available', 'Maintenance', 'Unassigned'],
        rows: [...sites, ...(!project ? [{ id: '', name: 'Unassigned' }] : [])].map((p) => [
          p.name,
          ...['Running', 'Available', 'Maintenance', 'Unassigned'].map(
            (k) => fleet.filter((v) => v.project === p.id && status(db, v) === k).length,
          ),
        ]),
        series: [1, 2, 3, 4],
      }
    }
    case 'Vehicle': {
      const v = fleet.find((x) => x.id === vehicle) || fleet[0],
        x = v ? stats(db, { ...s, vehicle: v.id }) : null
      return {
        title: (v?.assetLabel! || 'Vehicle') + ' · six months',
        link: v ? 'vehicles/' + v.id : 'vehicles',
        metrics: [
          ['Approved usage', v && x ? (v.unit === 'KM' ? x.km : x.hr) + ' ' + v.unit : '—'],
          ['Fuel issued', (x?.litres || 0) + ' L'],
          ['Maintenance', fmt((x?.service || 0) + (x?.parts || 0))],
          ['Operating profit', fmt(x?.profit || 0)],
        ],
        columns: ['Month', 'Charges', 'Cost', 'Net', 'KM', 'HR', 'Fuel L'],
        rows: !v
          ? []
          : months.map((t) => {
              const a = stats(db, { vehicle: v.id, project, from: t, until: shift(first(t, 1), -1) })
              return [t.slice(0, 7), a.revenue, a.cost, a.profit, a.km, a.hr, a.litres]
            }),
        series: [1, 2],
      }
    }
    case 'Project':
      return {
        title: 'Operating results by site',
        link: 'reports/project',
        metrics: money,
        columns: ['Site', 'Charges', 'Cost', 'Profit', 'Loads', 'Budget left · life'],
        rows: sites.map((p) => {
          const x = stats(db, { ...s, project: p.id })
          return [
            p.name,
            x.revenue,
            x.cost,
            x.profit,
            records(db, 'load').filter((x) => x.project === p.id && x.date.startsWith(month)).length,
            budget(db, p.id).available,
          ]
        }),
        series: [1, 2],
      }
    case 'Fuel': {
      const tanks = [
        ...sites.map((p) => ({ name: p.name, cap: p.cap, level: p.level })),
        ...records(db, 'tank')
          .filter((x) => !project || x.project === project)
          .map((x) => ({ name: x.name, cap: +x.capacity, level: +x.level })),
      ]
      return {
        title: 'Tank levels now · litres',
        link: 'energy/dip',
        metrics: [
          ['Issued · all sources', all.litres + ' L'],
          ['Company fuel', fmt(all.fuel)],
          ['Deducted from hire', fmt(all.deduction)],
          ['Tanks below 20%', tanks.filter((x) => x.level < x.cap * 0.2).length],
        ],
        columns: ['Tank', 'In stock', 'Free space', 'Fill'],
        rows: tanks.map((x) => [x.name, x.level, round(x.cap - x.level), pc(x.level, x.cap)]),
        series: [1, 2],
      }
    }
    case 'Maintenance':
      return {
        title: 'Completed work · six months',
        link: 'maintenance',
        metrics: [
          ['Open jobs', jobs.filter((x) => !x.done).length],
          ['Past due', jobs.filter((x) => !x.done && x.due < day()).length],
          ['Service', fmt(all.service)],
          ['Parts', fmt(all.parts)],
        ],
        columns: ['Month', 'Service', 'Parts', 'Completed', 'Downtime h'],
        rows: trend.map(({ t, x }) => [
          t.slice(0, 7),
          x.service,
          x.parts,
          db.jobs.filter((j) => (!project || project === j.project) && j.done?.startsWith(t.slice(0, 7)))
            .length,
          total(
            records(db, 'rescue').filter(
              (j) => (!project || j.project === project) && j.start.startsWith(t.slice(0, 7)),
            ),
            'lost',
          ),
        ]),
        series: [1, 2],
      }
    case 'Inventory': {
      const stores = db.stores.filter((s) => !project || s.project === project)
      const rows = stores.flatMap((s) =>
        db.parts.map((p) => {
          const n = stock(db, p.id, s.id)
          return { s, p, n, value: round(n * p.price), available: free(db, p.id, s.id) }
        }),
      )
      return {
        title: 'Stock value now · visible stores',
        link: 'inventory',
        metrics: [
          ['Stores', stores.length],
          ['Stock value', fmt(rows.reduce((n, x) => n + x.value, 0))],
          ['Low lines', rows.filter((x) => x.available <= x.p.min).length],
          [
            'Outstanding POs',
            records(db, 'order').filter(
              (x) => x.state === 'Pending' && stores.some((s) => s.id === x.store),
            ).length,
          ],
        ],
        columns: ['Store / part', 'Value', 'Free units', 'Reserved', 'Minimum'],
        rows: rows.map((x) => [
          x.s.name + ' / ' + x.p.name,
          x.value,
          x.available,
          round(x.n - x.available),
          x.p.min,
        ]),
        series: [1],
        rank: true,
      }
    }
    case 'Hire':
      return {
        title: 'Owner settlements · all sites',
        link: 'contracts/payment',
        metrics: [
          ['Owners', db.owners.length],
          ['Gross hire', fmt(all.gross)],
          ['Company fuel', fmt(all.deduction)],
          ['Net before extras', fmt(all.payable)],
        ],
        columns: ['Owner', 'Gross hire', 'Fuel', 'Opening', 'Adjustments', 'Paid', 'Balance'],
        rows: db.owners.map((o) => {
          const x = ownerAccount(db, o.id, month)
          return [o.name, x.gross, x.fuel, x.opening, x.adjusted, x.paid, x.balance]
        }),
        series: [1, 2],
      }
    case 'Financial':
      return {
        title: 'Cost composition · six months',
        link: 'finance/invoice',
        metrics: [
          money[0],
          money[1],
          ['Profit', fmt(all.profit)],
          [
            'Open receivables',
            fmt(
              records(db, 'invoice')
                .filter((x) => !project || x.project === project)
                .reduce((n, x) => n + due(db, x), 0),
            ),
          ],
        ],
        columns: ['Month', 'Fuel', 'Net hire', 'Service', 'Parts', 'Profit'],
        rows: trend.map(({ x, t }) => [t.slice(0, 7), x.fuel, x.payable, x.service, x.parts, x.profit]),
        series: [1, 2, 3, 4],
      }
    case 'Driver':
      return {
        title: 'Approved time by driver',
        link: 'runs',
        metrics: [
          ['Active drivers', new Set(runs.map((x) => x.driver)).size],
          ['Approved runs', all.count],
          ['Distance', all.km + ' km'],
          ['Engine use', all.hr + ' h'],
        ],
        columns: ['Driver', 'Elapsed h', 'KM', 'Meter h', 'Runs', 'Incidents'],
        rows: db.drivers.map((x) => {
          const a = scopedRuns.filter((r) => x.id === r.driver)
          return [
            x.name,
            round(a.reduce((n, r) => n + (Date.parse(r.end!) - Date.parse(r.start)) / 36e5, 0)),
            ...['KM', 'HR'].map((u) => round(a.reduce((n, r) => n + (r.unit === u ? amount(r) : 0), 0))),
            a.length,
            records(db, 'incident').filter((i) => i.driver === x.id && i.date.startsWith(month)).length,
          ]
        }),
        series: [1],
        rank: true,
      }
    case 'Live tracking': {
      const last = fleet.map((v) => ({ v, r: readings(db, v.id)[0] }))
      return {
        title: 'Device positions · simulated',
        link: 'signals/position',
        metrics: [
          ['Tracked', last.filter((x) => x.r).length],
          ['No signal', last.filter((x) => !x.r).length],
          ['Outside', last.filter((x) => x.r?.zone === 'Outside').length],
          ['Review', last.filter((x) => x.r?.flags).length],
        ],
        columns: ['Vehicle', 'KM/h', 'Zone', 'Last signal', 'Flags'],
        rows: last.map(({ v, r }) => [
          v.assetLabel!,
          Number(r?.speed || 0),
          r?.zone || '—',
          r?.timestamp || 'No signal',
          r?.flags || '—',
        ]),
        series: [1],
      }
    }
    case 'Supervisor':
      return {
        title: 'Review volume by day',
        link: 'approvals',
        metrics: [
          ['Ready', runs.filter((x) => eligible(x)).length],
          ['Running', runs.filter((r) => r.state === 'Running').length],
          ['Returned', runs.filter((r) => r.state === 'Returned').length],
          ['Approved', all.count],
        ],
        columns: ['Day', 'Approved', 'Pending', 'Returned', 'Running'],
        rows: daily.map((t) => [
          t.slice(-2),
          ...['Approved', 'Pending', 'Returned', 'Running'].map(
            (st) => runs.filter((x) => day(x.start) === t && x.state === st).length,
          ),
        ]),
        series: [1, 2, 3, 4],
      }
  }
}
