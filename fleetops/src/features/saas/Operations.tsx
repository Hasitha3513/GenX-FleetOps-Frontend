import { PortableBackup } from './PortableBackup'
import { ownerMember } from './adminLogin'
import { useState } from 'react'
import { type Panel, Grid } from './common'
import { snapshot, databaseName, discardSnapshot } from '../../services/storage/tenants'
import { validate } from '../../enterprise/restore'
import { check, effective, uid } from './model'
import { loadTenant } from './tenant'
export default {
  title: 'Data & recovery',
  section: 'Operations',
  view: function Operations({ c, platform, save, fail, data, member }) {
    const [size, set] = useState('—')
    const [busy, setBusy] = useState(false)
    const last = c.items.find((i) => i.kind === 'Snapshot')
    async function act(task: string) {
      setBusy(true)
      try {
        const live = await loadTenant(c)
        if (task === 'Inspect') {
          set((JSON.stringify(live.db).length / 1024).toFixed(1) + ' KiB approx.')
          return
        }
        check(!platform && effective(c) !== 'Read only', 'A writable company is required.')
        const restoring = task === 'Restore snapshot'
        const backupKey = last?.key || 'backup'
        let next = live
        if (restoring) {
          const backup = await snapshot(c.id, undefined, backupKey)
          check(
            backup && last && String(backup.revision) === last.revision,
            'Snapshot unavailable or changed',
          )
          const db = validate(backup.db)
          check(
            window.confirm('Replace current ERP data for ' + c.name + ' with this snapshot?'),
            'Restore cancelled',
          )
          next = { revision: live.revision + 1, db }
        }
        const key = (restoring ? 'live-' : 'backup-') + uid()
        await snapshot(
          c.id,
          (old) => {
            check(!old, 'Snapshot destination already exists')
            return next
          },
          key,
        )
        // Publish the pointer, audit event and membership changes in one directory write.
        let published = false
        try {
          const current = await snapshot(c.id, undefined, c.liveKey)
          check(current?.revision === live.revision, 'Workspace changed. Reload before continuing.')
          save(
            restoring ? 'Snapshot restored' : 'Local snapshot saved',
            (t) => {
              if (restoring) {
                t.liveKey = key
                t.size = next.db.vehicles.length
                t.members.forEach((m) => m.epoch++)
              } else {
                t.items.unshift({
                  kind: 'Snapshot',
                  key,
                  at: new Date().toISOString(),
                  revision: String(live.revision),
                })
              }
            },
            () => {
              published = true
            },
          )
        } finally {
          const previous = restoring ? c.liveKey || 'live' : backupKey
          await discardSnapshot(c.id, published ? previous : key).catch(() => {
            // Cleanup failure must never trigger another restore.
          })
        }
      } catch (e) {
        fail((e as Error).message)
      } finally {
        setBusy(false)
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
              disabled={busy || (task === 'Restore snapshot' && !last)}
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
