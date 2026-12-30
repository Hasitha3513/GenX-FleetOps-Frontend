import { actors } from '../../enterprise/access'
import { administrator } from '../../enterprise/admin'
import type { Db } from '../../domain'
import { session } from '../../services/storage/preferences'
// This launch URL selects a FleetOps simulation profile only. It never changes VMS sessions.
export function launchPreview(raw: Db) {
  const url = new URL(location.href)
  const hr = actors(raw).find((a) => a.role === 'HR Manager' && !a.project)
  if (url.searchParams.get('preview') === 'hr-manager' && hr) {
    url.searchParams.delete('preview')
    url.hash = 'hr'
    history.replaceState(history.state, '', url)
    session.setItem('fleetops-actor', hr.id)
  }
  const admin = administrator(actors(raw))
  if (url.searchParams.get('preview') === 'super-admin' && admin) {
    url.searchParams.delete('preview')
    url.hash = 'overview'
    history.replaceState(history.state, '', url)
    session.setItem('fleetops-actor', admin.id)
    session.removeItem('board-project')
    session.removeItem('board-month')
  }
}
