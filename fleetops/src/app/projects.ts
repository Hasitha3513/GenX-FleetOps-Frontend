import { z } from 'zod'
import { apiClient } from '../services/api/client'
import type { Identity, Membership } from './membership'

const id = z.string().uuid()
const option = z.object({ id, code: z.string(), name: z.string() })
const project = z.object({
  projectId: id,
  companyId: id,
  projectCode: z.string(),
  projectName: z.string(),
  siteAddress: z.string().nullish(),
  projectManager: z.string().nullish(),
  startDate: z.string().nullish(),
})
export type Project = z.infer<typeof project>
export type ProjectOption = z.infer<typeof option>

const vehicleReturn = z.object({
  vehicle: id,
  registration: z.string().nullish(),
  sales: z.number(),
  cost: z.number(),
  external_profit: z.number(),
  internal_recovery: z.number(),
  disposal_gain: z.number(),
  net_return: z.number(),
  return_percent: z.number().nullable(),
})
export type VehicleReturn = z.infer<typeof vehicleReturn>

export function projectApi(base: string, identity: Identity, member: Membership) {
  const api = apiClient({ base, tokenHeader: 'X-Session-Token', token: () => identity.sessionToken })
  return {
    returns(projectId: string, to: string, signal: AbortSignal) {
      return api.get(
        'vehicles/project-ledger/' +
          id.parse(projectId) +
          '/vehicles/through/' +
          z.string().date().parse(to),
        z.array(vehicleReturn),
        signal,
      )
    },
    async list(signal: AbortSignal) {
      const result = await api.get(
        'organizations/dropdowns/me',
        z.object({ companyId: z.literal(member.companyId), projects: z.array(option) }),
        signal,
      )
      return result.projects
    },
    current(projectId: string, signal: AbortSignal) {
      return api.get(
        'organizations/projects/' + id.parse(projectId),
        project.extend({ companyId: z.literal(member.companyId), projectId: z.literal(projectId) }),
        signal,
      )
    },
  }
}
