import { day, shift, type Db } from '../domain.ts'
import { setup, record } from './access.ts'
import { post } from './workflow.ts'
import { features } from './registry.ts'
export function examples(d: Db) {
  const admin = setup(d).accounts[0]
  const today = day()
  d.projects.forEach((p, i) => {
    const lat = [6.94, 7.44, 7.29, 6.03][i],
      lng = [79.83, 80.35, 80.63, 80.22][i]
    record(d, admin, 'fence', {
      project: p.id,
      lat: String(lat),
      lng: String(lng),
      radius: '1250',
      speed: '55',
    })
    record(d, admin, 'budget', {
      project: p.id,
      budget: String(30e6 + i * 3e6),
      revision: 'Opening budget',
    })
  })
  for (const [i, v] of d.vehicles.entries()) {
    const p = d.projects.findIndex((x) => x.id === v.project)
    if (p < 0) continue
    if (!v.owner)
      record(d, admin, 'asset', {
        vehicle: v.id,
        project: v.project,
        date: shift(today, -750),
        price: String(3600000 + i * 140000),
        setup: '100000',
        residual: '750000',
        months: '96',
        source: 'Cash',
        installments: '0',
        interest: '0',
        principal: '0',
      })
    for (const type of ['Fitness', 'Emission', 'Insurance', 'Licence']) {
      record(d, admin, 'document', {
        vehicle: v.id,
        project: v.project,
        type,
        ref: 'DEMO-' + type + '-' + i,
        expires: shift(today, 7 + i * 9),
        responsible: admin.name,
        reminder: '30',
      })
    }
    if (i > 16) continue
    for (let t = 0; t < 8; t++) {
      const lat =
        [6.94, 7.44, 7.29, 6.03][p] +
        [0, 0.002, 0.003, 0.002, 0.004, 0.004, 0.005, 0.007][t] +
        0.00012 * i
      const lng = [79.83, 80.35, 80.63, 80.22][p] + 0.0013 * t
      const timestamp = new Date(Date.now() + (330 - 7 + t) * 60000).toISOString().slice(0, 16)
      post(
        d,
        features.find((x) => x.key === 'position')!,
        {
          vehicle: v.id,
          timestamp,
          lat: lat.toFixed(5),
          lng: lng.toFixed(5),
          speed: String(17 + ((t * 4 + i * 2) % 44)),
          km: String(v.unit === 'KM' ? v.meter + t : 104),
          hours: String(v.unit === 'HR' ? v.meter : 3000),
          pto: '2',
          litres: String(144 - t),
          braking: 'Normal',
          idle: '5',
        },
        admin,
      )
    }
  }
  return d
}
