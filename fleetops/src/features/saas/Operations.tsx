import { PortableBackup } from './PortableBackup'
import { ownerMember } from './adminLogin'
import { useState } from 'react'
import { type Panel, Grid } from './common'
import { snapshot, databaseName } from '../../services/storage/tenants'
import { validate } from '../../enterprise/restore'
import { check } from './model'
import { loadTenant } from './tenant'
export default {
  title: 'Data & recovery',
  section: 'Operations',
  view: function Operations({ c, platform, save, fail, data, member }) {
    const [size, set] = useState('—')
    const last = c.items.find((i) => i.kind === 'Snapshot')
    async function act(task: string) {
      try {
        const live = await loadTenant(c)
        if (task === 'Inspect') {
          set((JSON.stringify(live.db).length / 1024).toFixed(1) + ' KiB approx.')
          return
        }
        if (task === 'Save snapshot') {
          await snapshot(c.id, () => live, 'backup')
          save('Local snapshot saved', (t) => {
            t.items.unshift({
              kind: 'Snapshot',
              at: new Date().toISOString(),
              revision: String(live.revision),
            })
          })
        } else {
          const backup = await snapshot(c.id, undefined, 'backup')
          check(backup, 'No snapshot')
          const db = validate(backup.db)
          check(
            window.confirm('Replace current ERP data for ' + c.name + ' with this snapshot?'),
            'Restore cancelled',
          )
          await snapshot(c.id, (old) => {
            check(old?.revision === live.revision, 'Workspace changed')
            return { revision: old.revision + 1, db }
          })
          save('Snapshot restored', (t) => {
            t.size = db.vehicles.length
            t.members.forEach((m) => m.epoch++)
          })
        }
      } catch (e) {
        fail((e as Error).message)
      }
    }
    return (
      <>
        {!platform && member && ownerMember(c) === member && !member.employee && !member.project && (
          <PortableBackup c={c} data={data} />
        )}
        <article>
          <h2>Local snapshot</h2>
          <small>{databaseName(c.id)}</small>
          <Grid
            stats={[
              ['Estimated size', size],
              ['Last snapshot', last ? new Date(last.at).toLocaleDateString() : 'None'],
            ]}
          />
          <p>
            Clearing browser data deletes this local recovery point. A new snapshot replaces the previous
            one. Platform configuration stays separate.
          </p>
          {(platform ? ['Inspect'] : ['Inspect', 'Save snapshot', 'Restore snapshot']).map((task) => (
            <button
              key={task}
              disabled={task === 'Restore snapshot' && !last}
              onClick={() => void act(task)}
            >
              {task}
            </button>
          ))}
        </article>
      </>
    )
  },
} satisfies Panel
