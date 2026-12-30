import { demo, empty } from '../../seed.ts'
import { examples } from '../../enterprise/samples.ts'
import { prepare, register } from '../../enterprise/plants.ts'
import { preparePeople } from '../../enterprise/people.ts'
import { snapshot } from '../../services/storage/tenants.ts'
import { type Company, check } from './model.ts'
export function seed(c: Company) {
  const sample = c.id.startsWith('fo-')
  const d = sample ? demo() : prepare(empty())
  d.manager = c.name
  if (sample) {
    for (const group of [d.projects, d.stores, d.drivers, d.owners])
      for (const row of group) row.name = c.code.toUpperCase() + ' · ' + row.name
    examples(d)
    const target = [150, 85, 65, 120, 200][Number(c.id.slice(-1)) - 1]
    for (let i = d.vehicles.length; i < target; i++) {
      const v = d.vehicles[i % 9]
      const brand = d.makes!.find(
        (x) => x.type === v.typeId && x.enabled && x.models.some((y) => y.enabled),
      )!
      const x = register(d, v.typeId!, {
        plate: c.code + '-EQ-' + (10000 + i),
        brandId: brand.id,
        modelId: brand.models.find((x) => x.enabled)!.id,
        model: v.model,
        meter: i * 5,
        unit: v.unit,
        owner: '',
        charge: v.charge,
        hire: 0,
      })
      x.project = d.projects[i % 4].id
    }
  }
  preparePeople(d)
  if (sample)
    for (const [k, title] of [
      ['hr', 'HR Manager'],
      ['store', 'Storekeeper'],
      ['director', 'Director'],
    ]) {
      d.hr!.people.push({
        id: 'staff-' + k,
        name: c.code.toUpperCase() + ' ' + title,
        code: 'FO-' + k,
        driver: '',
        status: 'Active',
        department: 'Operations',
        title,
        project: '',
        salary: '0',
        allowance: '0',
        rate: '0',
        annual: '14',
      })
    }
  return d
}
export async function loadTenant(c: Company) {
  check(c.status !== 'Draft', 'Finish provisioning first.')
  return ((await snapshot(c.id)) ??
    (await snapshot(c.id, (previous) => previous ?? { revision: 1, db: seed(c) })))!
}
