import type { Db } from '../../domain'
import { demo, empty } from '../../seed'
import { examples } from '../../enterprise/samples'
import { setup } from '../../enterprise/access'
import { prepare as preparePlants } from '../../enterprise/plants'
import { preparePeople } from '../../enterprise/people'
const prepare = (d: Db) => preparePeople(preparePlants(d))
export const field = localStorage.getItem('fleetops-mode') === 'field'
export const dbKey = field ? 'fleetops.lk.field.v1' : 'fleetops.lk.v1'
export let version: string | null = null
function unavailable() {
  const db = prepare(empty())
  if (field) setup(db).mode = 'Field preview'
  return db
}
export function load(initialize = true) {
  try {
    version = localStorage.getItem(dbKey)
    if (version !== null) return prepare(JSON.parse(version) as Db)
    if (!initialize) return unavailable()
    const db = prepare(field ? empty() : examples(demo()))
    if (field) setup(db).mode = 'Field preview'
    const s = JSON.stringify(db)
    localStorage.setItem(dbKey, s)
    version = s
    return db
  } catch {
    version = null
    return unavailable()
  }
}
export function persist(d: Db) {
  if (!version) throw Error('Storage unavailable. Restore browser access and reload.')
  prepare(d)
  const data = JSON.stringify(d)
  if (localStorage.getItem(dbKey) !== version)
    throw Error('Data changed in another tab. Reload to continue.')
  localStorage.setItem(dbKey, data)
  version = data
}
