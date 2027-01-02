import { checkFree } from '../enterprise/supply'
import { control, flush } from '../enterprise/running'
import { canAct, setup, track, ensure, type Actor } from '../enterprise/access'
import { uid, type Db } from '../domain'
import { validate } from '../enterprise/restore'
export function applyChange(
  raw: Db,
  actor: Actor,
  authorized: boolean,
  online: boolean,
  fn: ((db: Db) => void) | Db,
  message: string,
  intent: 'post' | 'approve',
) {
  ensure(canAct(actor, raw, intent), 'Action permission denied')
  ensure(authorized, 'Permission denied')
  if (typeof fn !== 'function') {
    ensure(
      actor.role === 'Administrator' && !actor.project,
      'Only an unrestricted administrator can restore',
    )
    const restored = validate(structuredClone(fn))
    const office = setup(restored)
    ensure(office.mode === setup(raw).mode, 'Workspace mode mismatch')
    checkFree(restored)
    office.log.unshift({
      id: uid(),
      at: new Date().toISOString(),
      by: actor.id,
      action: 'Backup restored',
      resource: 'Workspace',
      before: JSON.stringify({ runs: raw.runs.length }),
      after: JSON.stringify({ runs: restored.runs.length }),
    })
    return restored
  }
  const d = structuredClone(raw)
  fn(d)
  checkFree(d)

  control(raw, d, actor, !online)
  if (online && actor.role === 'Administrator') flush(d, actor)
  track(raw, d, actor, message, intent)
  return d
}
