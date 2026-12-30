import { prepareAdmin } from './adminLogin'
import { reserve, activate } from './enrollment'
import { grants } from './policy'
import { useState, useEffect } from 'react'
import { username } from './company'
import { permissions } from '../../enterprise/access'
import { capacity, check, makeMember, type Company } from './model'
import { loadTenant } from './tenant'
import { Form, List, type Panel } from './common'
import type { Db } from '../../domain'
export function useDirectory(c: Company, enabled = true) {
  const [db, set] = useState<Db>(),
    [error, fail] = useState('')
  useEffect(() => {
    if (!enabled) return
    loadTenant(c)
      .then((x) => set(x.db))
      .catch((e) => fail(e.message))
  }, [c, enabled])
  return { db, error }
}
export default {
  title: 'User accounts',
  section: 'Identity',
  scope: 'owner',
  view: function Accounts({ c, save, fail }) {
    const { db, error } = useDirectory(c)
    if (!db) return <p>{error || 'Loading HR directory…'}</p>
    const people = db.hr!.people.filter((e) => e.status === 'Active')
    const roles = [
      ...Object.keys(permissions).filter((r) => !['Administrator', 'Owner'].includes(r)),
      ...c.roles.map((r) => r.name),
    ]
    return (
      <article>
        <h2>HR-linked memberships</h2>
        <List
          labels="Username|Employee|Role|Status|Access"
          rows={c.members.map((m) => [
            username(m.login, c),
            people.find((e) => e.id === m.employee)?.name ||
              (m.employee ? 'Inactive' : 'Principal owner'),
            m.role,
            !m.active ? (
              'Disabled'
            ) : m.invitation?.stage === 'Accepted' ? (
              <button
                onClick={() =>
                  save('Member activated · ' + m.login, (t, d) => {
                    check(
                      people.some((p) => p.id === m.employee),
                      'Inactive employee',
                    )
                    activate(d, t, m.login)
                  })
                }
              >
                Activate access
              </button>
            ) : m.invitation?.stage === 'Invited' ? (
              'Invited · seat held through ' + m.invitation.holdUntil
            ) : (
              'Active'
            ),
            m.employee && (
              <button
                onClick={() =>
                  save('Membership updated', (t, d) => {
                    const a = t.members.find((x) => x.login === m.login)!
                    a.active = !a.active
                    if (a.active) capacity(t, d.plans.find((p) => p.name === t.plan)!)
                    a.epoch++
                  })
                }
              >
                {m.active ? 'Disable' : 'Enable'}
              </button>
            ),
          ])}
        />
        <Form
          label="Invite employee"
          fields={{
            'employee|Employee': people
              .filter((e) => !c.members.some((m) => m.employee === e.id))
              .map((e) => e.id + '|' + e.name),
            'name|Username prefix': 'text',
            'role|Role': roles,
          }}
          submit={async (v) => {
            try {
              const credential = await prepareAdmin({ ...v, adminUsername: v.name }, c.code)
              save('Invitation created · share the temporary password privately', (t, d) => {
                const login = v.name.toLowerCase() + '@' + c.code
                check(
                  /^[a-z0-9._-]+$/.test(v.name.toLowerCase()) &&
                    !t.members.some(
                      (m) =>
                        m.login === login ||
                        username(m.login, t).toLowerCase() ===
                          v.name.toLowerCase() + '.' + t.code.toLowerCase() ||
                        m.employee === v.employee,
                    ),
                  'Use a unique username and employee.',
                )
                check(
                  roles.includes(v.role) && credential.prefix.toLowerCase() === v.name.toLowerCase(),
                  'Select a valid role and username prefix',
                )
                const emp = people.find((e) => e.id === v.employee)
                check(
                  emp && (v.role !== 'Driver' || emp.driver),
                  'Select a licensed operator for Driver access.',
                )
                const account = makeMember(login, v.role, v.employee)
                check(
                  grants(d, t, account).pages.length,
                  'This role has no enabled ERP pages. Check Module access or choose a different role.',
                )
                account.adminLogin = credential
                reserve(d, t, account)
              })
            } catch (error) {
              fail((error as Error).message)
            }
          }}
        >
          <p>
            A seat is held for seven days. The invitee must change their password, then an administrator
            activates access. No invitation is sent outside this browser.
          </p>
          <div className="saFields">
            <label>
              Temporary password
              <input
                type="password"
                name="temporaryPassword"
                required
                minLength={10}
                maxLength={128}
                autoComplete="new-password"
              />
            </label>
            <label>
              Confirm password
              <input
                type="password"
                name="confirmPassword"
                required
                minLength={10}
                maxLength={128}
                autoComplete="new-password"
              />
            </label>
          </div>
        </Form>
      </article>
    )
  },
} satisfies Panel
