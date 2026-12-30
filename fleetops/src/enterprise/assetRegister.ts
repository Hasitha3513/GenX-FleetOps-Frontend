import type { Db, Vehicle } from '../domain.ts'
import { records } from './access.ts'
import { sheet } from './workflow.ts'

// The stable plant ID is the register key. Never fabricate purchase entries.
export function exclusion(v: Vehicle) {
  return v.owner ? 'Hired plant' : v.assetEnabled === false ? 'Disabled in Master Plant' : ''
}
export const included = (v: Vehicle) => !exclusion(v)
export function assetEntries(d: Db) {
  const ids = new Set(d.vehicles.filter(included).map((v) => v.id))
  return records(d, 'asset').filter((e) => ids.has(e.vehicle))
}
export function plantSheet(d: Db, exceptions = false) {
  const valued = new Set(assetEntries(d).map((e) => e.vehicle))
  const projects = new Map(d.projects.map((p) => [p.id, p.name]))
  const types = new Map(d.plantTypes?.map((t) => [t.id, t.name]))
  const rows = d.vehicles
    .filter((v) => included(v) !== exceptions)
    .map((v) => [
      v.plantNo || '—',
      v.plate,
      types.get(v.typeId || '') || '—',
      v.model,
      projects.get(v.project) || 'Unassigned',
      exceptions ? exclusion(v) : valued.has(v.id) ? 'Valued' : 'Pending valuation',
    ])
  return sheet(
    (exceptions ? 'Master Plant outside Assets' : 'Registered assets') + ' · ' + rows.length,
    'Plant no.|Registration / serial|Type|Model|Project|' + (exceptions ? 'Reason' : 'Valuation'),
    rows,
  )
}

// Scoped views keep identity-only rows for past runs. Never treat these as current assignments.
export function currentPlantView(d: Db, scope: string, project = '', query = ''): Db {
  const term = query.trim().toLowerCase()
  return {
    ...d,
    vehicles: d.vehicles.filter(
      (v) =>
        (!scope || v.project === scope) &&
        (!project || (project === '__none__' ? !v.project : v.project === project)) &&
        [v.plantNo, v.plate, v.model].join(' ').toLowerCase().includes(term),
    ),
  }
}
