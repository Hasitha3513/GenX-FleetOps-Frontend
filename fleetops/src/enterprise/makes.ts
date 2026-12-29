import type { Db, Vehicle } from '../domain.ts'
import { modelSeeds } from './modelSeeds.ts'
import { catalog } from './catalog.ts'
type RecordName = { id: string; name: string; enabled: boolean }
export type Make = RecordName & { type: string; models: RecordName[] }
export type Level = { label: string; values: Record<string, string> }
export const key = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase()
const valid = (name: string) => {
  if (!name.trim() || name.length > 90 || /[\r\n]/.test(name))
    throw Error('Enter a name of 1–90 characters.')
}
export function saveLevels(d: Db, family: string, levels: Level[]) {
  const types = d.plantTypes!.filter((t) => t.family === family)
  if (!d.categories?.some((n) => n.id === family && n.parent) || !types.length)
    throw Error('Add a type to this family first.')
  const labels = new Set<string>()
  for (const l of levels) {
    valid(l.label)
    if (labels.has(key(l.label))) throw Error('Choose different level names.')
    labels.add(key(l.label))
    for (const t of types) valid(l.values[t.id] || '')
  }
  d.levels![family] = levels
}
export function changeName(d: Db, type: string, brand: string, item: RecordName) {
  const parent = d.makes!.find((x) => x.type === type && x.id === brand)
  if (!d.plantTypes!.some((t) => t.id === type) || (brand && !parent))
    throw Error('Choose a valid type and brand.')
  const list = parent ? parent.models : d.makes!.filter((x) => x.type === type)
  const old = list.find((x) => x.id === item.id)
  valid(item.name)
  if (
    !item.id ||
    typeof item.enabled !== 'boolean' ||
    list.some((x) => x.id !== item.id && key(x.name) === key(item.name))
  )
    throw Error('Duplicate or invalid name in this list.')
  const value = { id: item.id, name: item.name.trim(), enabled: item.enabled }
  if (old) Object.assign(old, value)
  else if (parent) parent.models.push(value)
  else d.makes!.push({ ...value, type, models: [] })
}
export function resolveModel(
  d: Db,
  type: string,
  brandId?: string,
  modelId?: string,
  includePaused = false,
) {
  const b = d.makes?.find((x) => x.type === type && x.id === brandId)
  const m = b?.models.find((x) => x.id === modelId)
  if (!b || !m || (!includePaused && (!b.enabled || !m.enabled)))
    throw Error('Choose an active brand and model for this plant type.')
  return { brandId: b.id, modelId: m.id, model: b.name + ' ' + m.name }
}
export function makeInfo(d: Db, v: Vehicle) {
  const b = d.makes?.find((x) => x.id === v.brandId && x.type === v.typeId)
  return [b?.name || 'Unlinked', b?.models.find((x) => x.id === v.modelId)?.name || v.model]
}
export function prepareMakes(d: Db) {
  d.levels ??= {}
  const init = !d.makes
  if (!d.makes) {
    d.makes = []
    const defaults = ['PU', 'TE', 'DT', 'MX', 'RL', 'VN', 'WL', 'BW', 'LY', 'OT', 'PT']
    const standard = catalog().types
    for (const row of modelSeeds) {
      const [prefix, ...brands] = row.split('|')
      const id = defaults.includes(prefix)
        ? 'type' + defaults.indexOf(prefix)
        : standard.find((t) => t.prefix === prefix)?.id
      if (!id || !d.plantTypes!.some((x) => x.id === id)) continue
      brands.forEach((cell, i) => {
        const [name, models] = cell.split(':')
        const bid = id + '-make' + i
        d.makes!.push({
          id: bid,
          type: id,
          name,
          enabled: true,
          models: models.split(',').map((name, j) => ({ id: bid + '-' + j, name, enabled: true })),
        })
      })
    }
  }
  const ids = new Set<string>(),
    names = new Set<string>(),
    types = new Set(d.plantTypes!.map((t) => t.id))
  const check = (x: RecordName, parent: string) => {
    valid(x.name)
    const name = JSON.stringify([parent, key(x.name)])
    if (!x.id || ids.has(x.id) || names.has(name) || typeof x.enabled !== 'boolean')
      throw Error('Invalid or duplicate catalog entry.')
    ids.add(x.id)
    names.add(name)
  }
  for (const b of d.makes) {
    if (!types.has(b.type)) throw Error('Unknown plant type in brands.')
    check(b, b.type)
    for (const m of b.models) check(m, b.id)
  }
  for (const v of d.vehicles) {
    if (init && !v.brandId && !v.modelId) {
      for (const b of d.makes.filter((b) => b.type === v.typeId)) {
        const m = b.models.find((m) => key(b.name + ' ' + m.name) === key(v.model || ''))
        if (m) {
          v.brandId = b.id
          v.modelId = m.id
          break
        }
      }
    }
    if (v.brandId || v.modelId) Object.assign(v, resolveModel(d, v.typeId!, v.brandId, v.modelId, true))
  }
  for (const [family, levels] of Object.entries(d.levels))
    if (levels.length) saveLevels(d, family, levels)
}
export function importModels(d: Db, raw: string) {
  const rows = raw.trim().split(/\r?\n/),
    draft = { ...d, makes: structuredClone(d.makes!) }
  let count = 0
  const parse = (line: string) => {
    const cells: string[] = []
    let cell = '',
      quoted = false
    for (let i = 0; i < line.length; i++) {
      const c = line[i]
      if (c === '"') {
        if (quoted && line[i + 1] === '"') {
          cell += '"'
          i++
        } else quoted = !quoted
      } else if (!quoted && c === ',') {
        cells.push(cell.trim())
        cell = ''
      } else cell += c
    }
    if (quoted) throw Error('Unclosed CSV field.')
    return [...cells, cell.trim()]
  }
  if (parse(rows.shift()!).join(',').toLowerCase() !== 'prefix,brand,model' || !rows.length)
    throw Error('CSV needs prefix,brand,model and at least one row.')
  rows.forEach((line, i) => {
    try {
      const cells = parse(line),
        [prefix, name, model] = cells
      const t = d.plantTypes!.find((t) => t.prefix === prefix.toUpperCase())
      if (!t || cells.length !== 3) throw Error('Check prefix and three columns.')
      valid(name)
      valid(model)
      let b = draft.makes.find((x) => x.type === t.id && key(x.name) === key(name))
      if (!b) {
        changeName(draft, t.id, '', { id: crypto.randomUUID(), name, enabled: true })
        b = draft.makes.at(-1)!
      }
      if (!b.models.some((m) => key(m.name) === key(model))) {
        changeName(draft, t.id, b.id, { id: crypto.randomUUID(), name: model, enabled: true })
        count++
      }
    } catch (e) {
      throw Error('Row ' + (i + 2) + ' · ' + (e as Error).message)
    }
  })
  d.makes = draft.makes
  return count
}
