import { username } from './company'
import { useState } from 'react'
import { permissions } from '../../enterprise/access'
import { useDirectory } from './Accounts'
import { Form, type Panel } from './common'
import { authorize, policy } from './policy'
import { check } from './model'
export default {
  title: 'Access policies',
  section: 'Identity',
  scope: 'owner',
  view: function Policies({ c, save }) {
    const { db, error } = useDirectory(c)
    const [id, set] = useState(''),
      [result, test] = useState('')
    const members = c.members.filter((x) => x.employee)
    const m = members.find((x) => x.login === id) || members[0]
    if (!m || !db) return <p>{error || 'Select an HR-linked account after setup.'}</p>
    const projects = db.projects.map((p) => p.id + '|' + p.name)
    const roles = Array.from(
      new Set([...Object.keys(permissions), ...c.roles.map((r) => r.name)]),
    ).filter((r) => !['Administrator', 'Owner'].includes(r))
    return (
      <>
        <article>
          <h2>Member conditions</h2>
          <label>
            Employee username
            <select
              value={m.login}
              onChange={(e) => {
                set(e.target.value)
                test('')
              }}
            >
              {members.map((x) => (
                <option key={x.login}>{username(x.login, c)}</option>
              ))}
            </select>
          </label>
          <p>Role grants · {policy(c, m).pages.join(', ')}</p>
          <Form
            key={m.login}
            values={{ role: m.role, project: m.project, until: m.until, limit: String(m.limit) }}
            fields={{
              'role|Role': roles,
              'project|Project restriction?': projects,
              'limit|Approval ceiling in LKR (0 unlimited)': 'number',
              'until|Expiry date?': 'date',
            }}
            submit={(v) =>
              save('Policy updated. Previous sessions revoked.', (t) => {
                check(
                  v.role !== 'Driver' || db.hr?.people.find((e) => e.id === m.employee)?.driver,
                  'Employee is not a driver',
                )
                Object.assign(t.members.find((x) => x.login === m.login)!, {
                  ...v,
                  limit: +v.limit,
                  epoch: m.epoch + 1,
                })
              })
            }
          />
        </article>
        <article>
          <h2>Test a condition</h2>
          <Form
            fields={{
              'project|Project?': projects,
              'amount|Amount': 'number',
              'action|Action': ['view', 'post', 'approve', 'export'],
            }}
            label="Evaluate"
            submit={(v) => {
              try {
                authorize(c, m, v.project, +v.amount, v.action)
                test('Conditions passed')
              } catch (e) {
                test((e as Error).message)
              }
            }}
          />
          <output>{result}</output>
        </article>
      </>
    )
  },
} satisfies Panel
