import type { Db, Vehicle } from '../domain.ts'
import { available, migrateCatalog, setBranch } from './catalog.ts'
import { prepareMakes, resolveModel } from './makes.ts'
export type PlantType = {
  family?: string
  id: string
  name: string
  group: 'Vehicle' | 'Equipment' | 'Tool'
  prefix: string
  digits: number
  next: number
  img: number
  enabled: boolean
}
export const defaults = () =>
  [
    'Pickup',
    'Track Excavator',
    'Dump Truck',
    'Mixer',
    'Roller',
    'Van',
    'Wheel Loader',
    'Bowser',
    'Lorry',
    'Other',
    'Power Tool',
  ].map(
    (name, i): PlantType => ({
      id: 'type' + i,
      name,
      group: i === 10 ? 'Tool' : [1, 3, 4, 6].includes(i) ? 'Equipment' : 'Vehicle',
      prefix: ['PU', 'TE', 'DT', 'MX', 'RL', 'VN', 'WL', 'BW', 'LY', 'OT', 'PT'][i],
      digits: 3,
      next: 1,
      img: Math.min(i, 9),
      enabled: true,
    }),
  )
const norm = (s: string) => s.trim().toUpperCase().replace(/[\s-]/g, '')
const numberKey = (s: string) => norm(s).replace(/^([A-Z]+)0+(?=\d+$)/, '$1')
export function nextPlant(d: Db, t: PlantType, plate = '') {
  const used = new Set([numberKey(plate)])
  for (const v of d.vehicles) {
    if (v.plantNo) used.add(numberKey(v.plantNo))
    used.add(numberKey(v.plate || ''))
  }
  for (let sequence = t.next; sequence <= 999999999; sequence++) {
    const number = t.prefix + ' ' + String(sequence).padStart(t.digits, '0')
    if (!used.has(numberKey(number))) return { number, sequence }
  }
  return null
}
export const numberFor = (d: Db, t: PlantType, plate = '') =>
  nextPlant(d, t, plate)?.number || 'Sequence exhausted'
export function configure(d: Db, t: PlantType) {
  if (!d.categories?.some((x) => x.parent && x.id === t.family && x.group === t.group))
    throw Error('Choose a matching category and family.')
  const list = d.plantTypes!
  const old = list.find((x) => x.id === t.id)
  const name = t.name.trim(),
    prefix = t.prefix.trim().toUpperCase()
  if (
    !name ||
    !['Vehicle', 'Equipment', 'Tool'].includes(t.group) ||
    !Number.isInteger(t.img) ||
    t.img < 0 ||
    t.img > 9 ||
    !/^[A-Z]{1,8}$/.test(prefix) ||
    !Number.isInteger(t.digits) ||
    t.digits < 1 ||
    t.digits > 8 ||
    !Number.isSafeInteger(t.next) ||
    t.next < 1 ||
    t.next > 1000000000
  )
    throw Error('Check type, letter prefix, digits (1–8) and next sequence.')
  if (list.some((x) => x.id !== t.id && (norm(x.name) === norm(name) || x.prefix === prefix)))
    throw Error('Type and prefix must be unique.')
  if (old && t.next < old.next) throw Error('Sequence cannot move backwards.')
  if (old && d.vehicles.some((x) => x.typeId === t.id) && (old.group !== t.group || old.img !== t.img))
    throw Error('Create a new type to change the category or inspection class of a registered asset.')
  const value = { ...t, name, prefix }
  if (old) Object.assign(old, value)
  else list.push(value)
}
function assign(d: Db, v: Vehicle, t: PlantType) {
  const candidate = nextPlant(d, t, v.plate)
  if (!candidate) throw Error('Sequence exhausted. Configure a new prefix.')
  v.typeId = t.id
  v.plantNo = candidate.number
  v.img = t.img
  t.next = candidate.sequence + 1
  v.assetLabel = v.plantNo + ' · ' + v.plate
}
export function registered(d: Db, v: Vehicle | undefined) {
  if (
    !v ||
    !v.plantNo ||
    !d.plantTypes?.some((t) => t.id === v.typeId && v.img === t.img) ||
    !/^([A-Z]{1,8}) [0-9]+$/.test(v.plantNo)
  )
    throw Error('Register this asset in Master Plant first.')
  return v
}
export function prepare(d: Db) {
  if (!d.plantTypes) {
    delete d.categories
    d.plantTypes = defaults()
    for (const v of d.vehicles) assign(d, v, d.plantTypes[v.img] || d.plantTypes[9])
  }
  if (!d.categories) {
    delete d.makes
    delete d.levels
  }
  migrateCatalog(d)
  const branches = d.categories!
  d.categories = []
  for (const b of branches) {
    if (d.categories.some((x) => x.id === b.id)) throw Error('Duplicate category ID')
    setBranch(d, b)
  }
  const numbers = new Set<string>()
  const ids = new Set<string>()
  const types = d.plantTypes
  d.plantTypes = []
  for (const t of types) {
    if (!t.id || d.plantTypes.some((x) => x.id === t.id)) throw Error('Duplicate type ID')
    configure(d, t)
  }
  for (const v of d.vehicles) {
    registered(d, v)
    const code = numberKey(v.plantNo!)
    if (numbers.has(code)) throw Error('Duplicate plant number.')
    numbers.add(code)
    for (const key of [v.plantNo!, v.plate]) {
      if (!key || ids.has(norm(key))) throw Error('Duplicate plant number or registration.')
      ids.add(norm(key))
    }
    v.assetLabel = v.plantNo + ' · ' + v.plate
  }
  prepareMakes(d)
  return d
}
export function register(d: Db, type: string, asset: Omit<Vehicle, 'img' | 'project' | 'id'>) {
  const t = d.plantTypes?.find((x) => x.id === type && available(d, x))
  if (!t) throw Error('Choose an active plant type and category.')
  if (asset.owner && !d.owners.some((o) => o.id === asset.owner && !o.disabled))
    throw Error('Choose an active hire supplier.')
  const model = resolveModel(d, type, asset.brandId, asset.modelId)
  const plate = asset.plate.trim().toUpperCase()
  if (
    !plate ||
    !['HR', 'KM'].includes(asset.unit) ||
    ![asset.charge, asset.hire, asset.meter].every((x) => Number.isFinite(x) && x >= 0)
  )
    throw Error('Check serial, model and readings.')
  if (t.group === 'Tool' && asset.unit !== 'HR') throw Error('Use hours for tools.')
  if (
    d.vehicles.some((v) => norm(v.plate) === norm(plate) || numberKey(v.plantNo!) === numberKey(plate))
  )
    throw Error('Duplicate registration, serial or plant number. Check sequence settings.')
  const v: Vehicle = { ...asset, ...model, plate, id: crypto.randomUUID(), project: '', img: t.img }
  assign(d, v, t)
  d.vehicles.push(v)
  return v
}
