import { z } from 'zod'
import { apiClient } from '../services/api/client'
import type { Identity, Membership } from './membership'

const id = z.string().uuid()
const user = z.object({
  user_id: id,
  company_id: id,
  username: z.string(),
  email: z.string().nullable(),
  is_active: z.boolean().nullable(),
  is_locked: z.boolean().nullable(),
  is_company_admin: z.boolean().nullable(),
  is_super_admin: z.boolean().nullable(),
})
const permission = z.object({
  permission_id: id,
  permission_code: z.string(),
  is_active: z.boolean().nullable(),
})
const assignment = z.object({
  user_permission_id: id,
  user_id: id,
  permission_id: id,
  permission_code: z.string(),
  grant_type: z.enum(['GRANT', 'DENY']),
})

export function directoryApi(base: string, identity: Identity, member: Membership) {
  const api = apiClient({ base, tokenHeader: 'X-Session-Token', token: () => identity.sessionToken })
  return {
    invite(employeeId: string, username: string) {
      return api.post(
        'fleetops/invitations',
        z.object({ employeeId: id, username: z.string().trim().min(1) }),
        { employeeId, username },
        z.object({ userId: id, login: z.string(), temporaryPassword: z.string() }),
      )
    },
    reissue(userId: string) {
      return api.post(
        'fleetops/invitations/' + id.parse(userId) + '/reissue',
        z.object({}),
        {},
        z.object({ userId: id, login: z.string(), temporaryPassword: z.string() }),
      )
    },
    activate(userId: string) {
      return api.post(
        'fleetops/invitations/' + id.parse(userId) + '/activate',
        z.object({}),
        {},
        z.void(),
      )
    },
    async load() {
      const [users, permissions, assignments, employees, invitations] = await Promise.all([
        api.get('access/app-users', z.array(user)),
        api.get('access/permissions', z.array(permission)),
        api.get('access/user-permissions', z.array(assignment)),
        api.get(
          'fleetops/invitations/employees',
          z.array(z.object({ employeeId: id, code: z.string(), name: z.string() })),
        ),
        api.get(
          'fleetops/invitations',
          z.array(z.object({ userId: id, state: z.enum(['INVITED', 'ACCEPTED', 'EXPIRED']) })),
        ),
      ])
      return {
        users: users
          .filter((u) => u.company_id === member.companyId && !u.is_super_admin)
          .sort((a, b) => a.username.localeCompare(b.username)),
        permissions: permissions
          .filter((p) => p.is_active)
          .sort((a, b) => a.permission_code.localeCompare(b.permission_code)),
        assignments,
        employees,
        invitations,
      }
    },
    create(username: string, email: string, password: string) {
      const body = {
        company_id: member.companyId,
        company_code: member.companyCode,
        username,
        email,
        password_hash: password,
        is_active: true,
        is_locked: false,
        is_super_admin: false,
        is_company_admin: false,
        failed_login_attempts: 0,
        email_verified: false,
      } as const
      return api.post(
        'access/app-users',
        z.object({
          company_id: id,
          company_code: z.string(),
          username: z.string().trim().min(1),
          email: z.string().email(),
          password_hash: z.string().min(8),
          is_active: z.literal(true),
          is_locked: z.literal(false),
          is_super_admin: z.literal(false),
          is_company_admin: z.literal(false),
          failed_login_attempts: z.literal(0),
          email_verified: z.literal(false),
        }),
        body,
        user,
      )
    },
    assign(userId: string, permissionId: string, grant: 'GRANT' | 'DENY') {
      return api.post(
        'access/user-permissions',
        z.object({ user_id: id, permission_id: id, grant_type: z.enum(['GRANT', 'DENY']) }),
        { user_id: userId, permission_id: permissionId, grant_type: grant },
        assignment,
      )
    },
    revoke(assignmentId: string) {
      return api.remove('access/user-permissions/' + id.parse(assignmentId))
    },
  }
}
