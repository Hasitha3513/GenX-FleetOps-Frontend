import { useState } from 'react'
import { Checks, Form, type Panel } from './common'
import { makeMember } from './model'
import { configurable, defaults, policy, role } from './policy'
export default {
  title: 'Role permissions',
  section: 'Identity',
  scope: 'owner',
  view: function Roles({ c, save }) {
    const [name, set] = useState('')
    const r = policy(c, makeMember('', name))
    return (
      <article>
        <h2>Company roles</h2>
        <label>
          Role template
          <select value={name} onChange={(e) => set(e.target.value)}>
            <option value="">Create custom role</option>
            {Array.from(new Set([...defaults, ...c.roles.map((x) => x.name)])).map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <Form
          key={name}
          fields={name ? {} : { 'name|Role name': 'text' }}
          submit={(v) =>
            save('Role permissions saved', (t) =>
              role(t, {
                name: name || v.name,
                pages: v.Workspaces.split(',').filter(Boolean),
                actions: v.Actions.split(',').filter(Boolean),
              }),
            )
          }
        >
          <Checks
            name="Workspaces"
            items={Array.from(new Set([...configurable, ...r.pages]))}
            selected={r.pages}
          />
          <Checks name="Actions" items={['post', 'approve', 'export']} selected={r.actions} />
        </Form>
      </article>
    )
  },
} satisfies Panel
