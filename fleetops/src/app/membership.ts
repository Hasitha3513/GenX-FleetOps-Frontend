import { z } from 'zod'
import { apiClient, ApiError } from '../services/api/client'
const credentials = z.object({ username: z.string(), password: z.string() })
const session = z.object({
  sessionToken: z.string().min(1),
  userId: z.string().uuid(),
  companyCode: z.string().min(1),
})
const membership = z.object({
  userId: z.string().uuid(),
  username: z.string().min(1),
  companyId: z.string().uuid(),
  companyCode: z.string().min(1),
  companyName: z.string().min(1),
  companyAdmin: z.boolean(),
})

export type Identity = z.infer<typeof session>
export type Membership = z.infer<typeof membership>

export function membershipApi(base: string) {
  function client(token?: string) {
    return apiClient({ base, token: () => token, tokenHeader: 'X-Session-Token' })
  }

  return {
    accept(username: string, temporaryPassword: string, newPassword: string) {
      return client().post(
        'auth/accept-invitation',
        z.object({ username: z.string(), temporaryPassword: z.string(), newPassword: z.string() }),
        { username, temporaryPassword, newPassword },
        z.void(),
      )
    },
    signIn(username: string, password: string) {
      return client().post('auth/login', credentials, { username, password }, session)
    },
    async current(identity: Identity) {
      const record = await client(identity.sessionToken).get('fleetops/me', membership)
      if (record.userId !== identity.userId || record.companyCode !== identity.companyCode)
        throw new ApiError('contract')
      return record
    },
    signOut(identity: Identity) {
      return client(identity.sessionToken).post('auth/logout', z.object({}), {}, z.void())
    },
  }
}

export function denied(error: unknown) {
  return error instanceof ApiError && [401, 403].includes(error.status)
}
