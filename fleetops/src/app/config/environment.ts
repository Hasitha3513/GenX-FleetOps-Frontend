import { apiClient } from '../../services/api/client'
export function environment(env: Record<string, string | undefined>) {
  const mode = env.VITE_FLEETOPS_MODE ?? 'preview'
  if (mode === 'preview') {
    if (env.VITE_FLEETOPS_API_URL) throw Error('FleetOps API URL requires explicit live mode')
    return { mode } as const
  }
  if (mode !== 'live') throw Error('Invalid FleetOps mode')
  const base = env.VITE_FLEETOPS_API_URL || ''
  apiClient({ base })
  return { mode, base } as const
}
