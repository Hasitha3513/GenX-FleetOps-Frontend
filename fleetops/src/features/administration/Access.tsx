import { administrator, roleName } from '../../enterprise/admin'
import { useState } from 'react'
import {
  permissions,
  resources,
  setup,
  can,
  canAct,
  actions,
  roleActions,
  type Action,
  ensure,
  type Actor,
} from '../../enterprise/access'
import { Heading, useApp, Table, Select, Options, Input, Field } from '../../components/ui'
export function Access({ change, list }: { list: Actor[]; change: (id: string) => void }) {
  const { db, actor, save } = useApp(),
    o = setup(db)
  const [role, setRole] = useState('Supervisor'),
    [probe, setProbe] = useState('Supervisor'),
    [test, resource] = useState('approvals'),
    [intent, setIntent] = useState<Action | 'view'>('view'),
    [site, setSite] = useState(db.projects[0]?.id || '')
  const p = list.find((x) => x.id === probe) || actor
  const admin = actor.role === 'Administrator'
  const full = administrator(list)
  return (
    <>
      <Heading
        title="Access & identity"
        sub="Frontend preview · Switch accounts to test role and record boundaries."
      />
      <div className="card block">
        <h2>Active profile</h2>
        <p className="muted">
          Local demonstration only. Permissions are evaluated in this browser. Use fictional data.
        </p>
        <Select label="Active profile" value={actor.id} onChange={(e) => change(e.target.value)}>
          {list.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name} · {roleName(x)}
            </option>
          ))}
        </Select>
        {list
          .filter((x) => x.role === 'HR Manager' && !x.project)
          .slice(0, 1)
          .map((x) => (
            <button
              key={x.id}
              className="outline"
              style={{ display: 'flex', marginTop: 14 }}
              onClick={() => change(x.id)}
            >
              Open HR Manager preview
            </button>
          ))}
        {full && (
          <button
            className="primary"
            style={{ display: 'flex', marginTop: 14 }}
            onClick={() => change(full.id)}
          >
            Open Super Admin preview
          </button>
        )}
      </div>
      {admin && (
        <>
          <div className="card block">
            <h2>Role permissions</h2>
            <p className="muted">
              Project transfers also requires a named assignment under Company projects → Transfers.
              Choose which workspaces this role can operate. Owner and driver profiles have fixed
              personal access.
            </p>
            <Select label="Edit role" value={role} onChange={(e) => setRole(e.target.value)}>
              {Object.keys(permissions)
                .filter((k) => !['Administrator', 'Driver', 'Owner'].includes(k))
                .map((k) => (
                  <option key={k}>{k}</option>
                ))}
            </Select>
            <h3>Actions across selected workspaces</h3>
            <p className="muted">
              Clear all three actions for read-only access. Export also controls print and QR downloads.
            </p>
            <div className="checks">
              {actions.map((k) => (
                <label key={k}>
                  <input
                    type="checkbox"
                    checked={roleActions(db, role).includes(k)}
                    onChange={(e) =>
                      save((d) => {
                        const current = roleActions(d, role)
                        const rights = (setup(d).actions ??= {})
                        rights[role] = e.target.checked
                          ? [...current, k]
                          : current.filter((i) => i !== k)
                      }, 'Action permissions updated')
                    }
                  />
                  {
                    { post: 'Post or edit', approve: 'Approve or advance', export: 'Export and print' }[
                      k
                    ]
                  }
                </label>
              ))}
            </div>
            <h3>Visible workspaces</h3>
            <div className="checks">
              {resources
                .filter((k) => k !== 'portal')
                .map((k) => (
                  <label key={k}>
                    <input
                      type="checkbox"
                      checked={(o.grants[role] || permissions[role]).includes(k)}
                      onChange={(e) =>
                        save((d) => {
                          const g = setup(d).grants,
                            r = g[role] || permissions[role]
                          g[role] = e.target.checked ? [...r, k] : r.filter((v) => v !== k)
                        }, 'Role permissions updated')
                      }
                    />
                    {k}
                  </label>
                ))}
            </div>
          </div>
          <form
            className="card block"
            onSubmit={async (e) => {
              e.preventDefault()
              const f = e.currentTarget,
                v = Object.fromEntries(new FormData(f)) as Record<string, string>
              if (
                await save((d) => {
                  ensure(v.name.trim(), 'Name required')
                  ensure(v.role !== 'HR Manager' || !v.project, 'HR Manager requires all projects.')
                  setup(d).accounts.push({
                    ...v,
                    name: v.name.trim(),
                    person: '',
                    id: crypto.randomUUID(),
                    company: 'FleetOps',
                  } as Actor)
                }, 'Account added')
              )
                f.reset()
            }}
          >
            <h2>Assign a team member</h2>
            <p className="muted">
              Site attributes limit the records a role can access. Each driver and hire supplier already
              has a personal profile.
            </p>
            <div className="checks">
              <Input name="name" label="Full name" />
              <Field label="Role">
                <Select label="Account role" name="role">
                  {Object.keys(permissions)
                    .filter((k) => !['Administrator', 'Driver', 'Owner'].includes(k))
                    .map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                </Select>
              </Field>
              <Field label="Project">
                <Select label="Account site" name="project">
                  <option value="">All projects</option>
                  <Options rows={db.projects} />
                </Select>
              </Field>
            </div>
            <button className="primary">Create profile</button>
          </form>
          <div className="card block">
            <h2>Policy simulator</h2>
            <div className="checks">
              <Select label="Test account" value={p.id} onChange={(e) => setProbe(e.target.value)}>
                <Options rows={list} />
              </Select>
              <Select label="Test resource" value={test} onChange={(e) => resource(e.target.value)}>
                {resources.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </Select>
              <Select
                label="Test action"
                value={intent}
                onChange={(e) => setIntent(e.target.value as typeof intent)}
              >
                {['view', ...actions].map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </Select>
              <Select label="Test project" value={site} onChange={(e) => setSite(e.target.value)}>
                <Options rows={db.projects} />
              </Select>
            </div>
            <p className="info">
              {!can(p, db, test)
                ? 'Denied by role'
                : intent !== 'view' && !canAct(p, db, intent)
                  ? 'Denied by action policy'
                  : p.project && p.project !== site
                    ? 'Denied by project'
                    : p.person
                      ? 'Personal records only'
                      : 'Allowed for this role and project'}{' '}
              · {roleName(p)} · {p.company}
            </p>
          </div>
          <div className="card">
            <h2 className="block">Change history</h2>
            <Table
              heads={['When', 'Actor', 'Change', 'Evidence']}
              list={o.log}
              row={(l) => (
                <tr key={l.id}>
                  <td>{new Date(l.at).toLocaleString()}</td>
                  <td>{list.find((x) => x.id === l.by)?.name || l.by}</td>
                  <td>{l.action}</td>
                  <td>
                    <details>
                      <summary>{l.resource.split('/')[0]}</summary>
                      <pre>
                        {l.before}
                        {'\n→ '}
                        {l.after}
                      </pre>
                    </details>
                  </td>
                </tr>
              )}
            />
          </div>
        </>
      )}
    </>
  )
}
