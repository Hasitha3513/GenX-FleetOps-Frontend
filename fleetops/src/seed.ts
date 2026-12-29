import { prepare } from './enterprise/plants.ts'
import {
  at,
  day,
  shift,
  first,
  round,
  type Db,
  type Vehicle,
  type Person,
  startRun,
  move,
  fuelEntry,
} from './domain.ts'

export function empty(): Db {
  return {
    vehicles: [],
    drivers: [],
    owners: [],
    projects: [],
    fuel: [],
    runs: [],
    jobs: [],
    parts: [],
    stores: [],
    moves: [],
    manager: 'Hasitha W.',
  }
}
export function demo(): Db {
  const db = empty(),
    today = day()
  const names = [
    'Nimal Silva',
    'Tharindu Perera',
    'Kamal Fernando',
    'Ashan Jayasuriya',
    'Ravi Kumar',
    'Kasun de Silva',
    'Dinesh Peiris',
    'Saman Kumara',
    'Nuwan Dias',
    'Indika Perera',
    'Sameera Silva',
    'Sajith Alwis',
    'Malith Bandara',
    'Dilan Rodrigo',
    'Bimal Senanayake',
    'Roshan Lal',
    'Lahiru Fernando',
    'Arun Raj',
    'Mahesh Nuwan',
    'Dasun Perera',
    'Anil Silva',
    'Sunil Perera',
    'Dilshan Dias',
    'Chamara Silva',
  ]
  const person = (name: string, i: number, owner = false): Person => ({
    name,
    id: (owner ? 'o' : 'd') + i,
    phone: '077 000 ' + (1000 + (owner ? 200 : 0) + i),
    details: owner ? ['Negombo', 'Colombo', 'Kandy', 'Galle'][i] : 'Driver ' + (101 + i),
  })
  db.drivers = names.map((n, i) => person(n, i))
  db.owners = ['Suresh Fernando', 'Isuru Motors', 'Kandy Equipment', 'Daya Transport'].map((n, i) =>
    person(n, i, true),
  )
  db.projects = ['Colombo Port City', 'Central Expressway', 'Kandy Bypass', 'Galle Harbour'].map(
    (name, i) => ({
      id: 'p' + i,
      name,
      site: ['Colombo', 'Kurunegala', 'Kandy', 'Galle'][i],
      cap: [15000, 12000, 10000, 8000][i],
      level: 0,
    }),
  )
  const models = [
    'Toyota Hilux',
    'CAT 320 Excavator',
    'Volvo FMX Tipper',
    'Concrete Mixer',
    'Road Roller',
    'Toyota Hiace',
    'Wheel Loader',
    'Water Bowser',
    'Isuzu Lorry',
  ]
  const plates = [
    'WP CAB-4521',
    'SP EX-2048',
    'WP LP-8732',
    'CP LA-3421',
    'WP RD-8201',
    'WP KQ-1843',
    'NC WL-0201',
    'SP LX-2991',
    'NW LY-4601',
  ]
  const ids = [0, 1, 2, 3, 4, 5, 6, 7, 8, 0, 1, 2, 8, 4, 5, 7, 1, 0, 2, 3, 6, 2, 4, 0]
  db.vehicles = ids.map((img, i): Vehicle => {
    const hr = [1, 4, 6].includes(img),
      company = i % 3 !== 1
    return {
      id: 'v' + i,
      plate:
        i < 9
          ? plates[i]
          : ['WP', 'SP', 'NW', 'CP'][i % 4] +
            ' ' +
            plates[img].split(' ')[1].split('-')[0] +
            '-' +
            (1230 + i * 273),
      model: models[img],
      img,
      project: 'p' + [0, 1, 2, 0, 3, 2, 1, 3][i % 8],
      owner: company ? '' : 'o' + (Math.floor(i / 3) % 4),
      meter: hr ? 420 + i * 35 : 12550 + i * 1050,
      unit: hr ? 'HR' : 'KM',
      hire: company ? 0 : hr ? 4100 : 182,
      charge: hr ? 5500 : 235,
    }
  })
  prepare(db)
  db.stores = ['Main Store', 'Site Store', 'Workshop'].map((name, i) => ({
    id: 's' + i,
    project: ['p0', 'p2', 'p3'][i],
    name,
    site: ['Colombo', 'Kandy', 'Galle'][i],
    keeper: names[21 + i],
  }))
  db.parts = [
    'Oil filter',
    'Brake pad set',
    'Engine oil • 5 L',
    'Air filter',
    'Fan belt',
    'Hydraulic hose',
    'Battery • 12 V',
  ].map((name, i) => ({
    id: 'a' + i,
    sku: 'PT-10' + i,
    name,
    price: [2700, 13800, 12100, 3500, 4850, 7900, 38000][i],
    min: 5,
  }))
  for (const [i, p] of db.parts.entries())
    for (const [j, s] of db.stores.entries())
      move(db, p.id, s.id, 'Receive', i === j ? 3 : 18 + i * 4, '', '', first(today, -24))
  let k = 0
  const trend = [
    0.58, 0.62, 0.59, 0.71, 0.8, 0.66, 0.74, 0.78, 0.86, 0.71, 0.85, 0.73, 0.7, 0.84, 0.76, 1.04, 0.95,
    1.19, 1.05, 1.14, 0.99, 1.26, 1.15, 1.4,
  ]
  for (let month = -23; month <= 0; month++) {
    const date = first(today, month),
      last = month === 0 ? +today.slice(-2) : +shift(first(date, 1), -1).slice(-2)
    for (const [i, v] of db.vehicles.entries()) {
      const hr = v.unit === 'HR',
        count = month === 0 ? Math.min(5, Math.max(0, last - 1)) : 5
      for (let n = 0; n < count; n++) {
        const dt = shift(date, Math.floor(((last - 1) * (n + (i % 7) / 8)) / count))
        const units = round(
          (hr ? 5 + ((i + n) % 3) : 108 + ((i * 17 + n * 11) % 55)) * trend[month + 23],
        )
        const { project, unit, owner, charge, hire } = v,
          from = v.meter
        v.meter = round(from + units)
        db.runs.push({
          id: 'r' + k++,
          vehicle: v.id,
          project,
          owner,
          unit,
          charge,
          hire,
          driver: 'd' + i,
          start: at(dt, 6).toISOString(),
          end: at(dt, 17).toISOString(),
          from,
          to: v.meter,
          state: 'Approved',
          review: 'Hasitha W.',
          reviewed: at(shift(dt, 1), 9).toISOString(),
          note: 'Site operations',
        })
      }
      if (!count) continue
      const dt = shift(date, Math.max(0, Math.min(last - 2, 2 + ((i * 13) % 26))))
      const source = v.owner && i % 2 ? 'Owner' : i % 5 ? 'Tank' : 'Station'
      const qty = Math.round((hr ? 255 : 164) * trend[month + 23] * (1 + 0.12 * Math.cos(month * 4)))
      const p = db.projects.find((p) => p.id === v.project)!
      if (source === 'Tank' && p.level < qty) fuelEntry(db, v.project, '', 'Refill', 4000, 300, dt)
      fuelEntry(db, v.project, v.id, source, qty, 300, dt)
      if (i % 3 === 0)
        db.jobs.push({
          id: 'j' + k++,
          vehicle: v.id,
          project: v.project,
          title: 'Periodic service',
          due: dt,
          done: dt,
          status: 'Completed',
          cost: 23500 + (i % 4) * 4900,
        })
    }
  }
  const yesterday = shift(today, -1)
  for (const r of db.runs.filter((r) => day(r.start) === yesterday))
    r.reviewed = at(today, 0).toISOString()
  for (const [i, v] of db.vehicles.slice(0, 5).entries()) {
    const from = v.meter
    v.meter = round(from + (v.unit === 'HR' ? 3.2 + i * 0.25 : 127 + i))
    db.runs.push({
      id: 'r' + k++,
      vehicle: v.id,
      driver: 'd' + i,
      project: v.project,
      owner: v.owner,
      start: at(yesterday, 18).toISOString(),
      end: at(yesterday, 23).toISOString(),
      from,
      to: v.meter,
      charge: v.charge,
      hire: v.hire,
      unit: v.unit,
      state: 'Pending',
      note: 'Evening shift',
    })
  }
  db.runs.sort((a, b) => b.start.localeCompare(a.start))
  db.jobs.sort((a, b) => b.due.localeCompare(a.due))
  db.fuel.sort((a, b) => b.day.localeCompare(a.day))
  for (const [i, v] of db.vehicles.entries()) {
    if ([2, 9, 16].includes(i))
      db.jobs.unshift({
        id: 'w' + i,
        vehicle: v.id,
        project: v.project,
        title: ['Brake inspection', 'Oil & filter change', 'Hydraulic inspection'][
          [2, 9, 16].indexOf(i)
        ],
        due: today,
        status: 'In progress',
        cost: 0,
      })
    else if (i === 23) v.project = ''
    else if (![3, 6, 10, 12, 15, 18, 21].includes(i))
      startRun(
        db,
        v.id,
        'd' + i,
        v.meter,
        'Site operations',
        new Date(Math.max(+at(today, 0), Date.now() - (1 + (i % 5)) * 3600000)),
      )
    if ([3, 6, 10].includes(i))
      db.jobs.unshift({
        id: 'w' + i,
        vehicle: v.id,
        project: v.project,
        title: 'Routine inspection',
        due: shift(today, i),
        status: 'Scheduled',
        cost: 0,
      })
  }
  for (const [i, p] of db.projects.entries())
    fuelEntry(db, p.id, '', 'Refill', [10480, 8530, 6360, 4910][i] - p.level, 300)
  move(db, 'a0', 's1', 'Issue', 2, '', 'v2')
  return db
}
