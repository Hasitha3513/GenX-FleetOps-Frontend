import { checkFree } from '../enterprise/supply'
import { control, flush } from '../enterprise/running'
import { canAct, track, ensure, type Actor } from '../enterprise/access'
import type { Db } from '../domain'
export function applyChange(
  raw: Db,
  actor: Actor,
  authorized: boolean,
  online: boolean,
  fn: (db: Db) => void,
  message: string,
  intent: 'post' | 'approve',
) {
  const d = structuredClone(raw)
  ensure(canAct(actor, raw, intent), 'Action permission denied')
  ensure(authorized, 'Permission denied')
  fn(d)
  checkFree(d)
  if (message !== 'Backup restored') {
    control(raw, d, actor, !online)
    if (online && actor.role === 'Administrator') flush(d)
    track(raw, d, actor, message, intent)
  }
  return d
}
