import { preference, session } from '../../services/storage/preferences.ts'
import { useState } from 'react'
import { useApp, Table } from '../../components/ui'
import { importRows, mergeRows, validate } from '../../enterprise/restore'
import { stats, type Db } from '../../domain'
import { setup } from '../../enterprise/access'
export function Backup() {
  const { db, save } = useApp(),
    [source, set] = useState(''),
    [review, stage] = useState<{ workspace: Db; backup: Db }>(),
    [problem, error] = useState(''),
    [confirm, key] = useState('')
  // Consent applies only to the workspace seen when the file was selected.
  const draft = review?.workspace === db ? review.backup : undefined
  const preview = source ? importRows(db, source) : [],
    test = draft && stats(draft)
  return (
    <div className="card block">
      <h2>Data workspace</h2>
      <p>
        Current workspace · {setup(db).mode}. Field preview starts empty with a separate storage key.
        Switching keeps both copies.
      </p>
      <button
        className="outline"
        onClick={() => {
          preference.setItem('fleetops-mode', setup(db).mode === 'Sandbox' ? 'field' : 'demo')
          session.removeItem('fleetops-actor')
          location.reload()
        }}
      >
        Switch to {setup(db).mode === 'Sandbox' ? 'field preview' : 'sandbox'}
      </button>
      <h3>Review CSV or rehearse recovery</h3>
      <p className="muted">
        Import drivers by CSV (up to 1 MB) or restore a JSON backup (up to 16 MB). Register vehicles,
        equipment and tools through Master Plant.
      </p>
      <code>name,phone,reference</code>
      <p>
        <input
          aria-label="CSV or backup"
          type="file"
          accept=".csv,.json"
          onChange={async (e) => {
            const input = e.currentTarget
            const file = input.files?.[0]
            stage(undefined)
            set('')
            error('')
            key('')
            if (!file) return
            try {
              if (!/\.(csv|json)$/i.test(file.name)) throw Error('Choose a CSV or JSON file.')
              const json = file.name.toLowerCase().endsWith('.json')
              if (file.size > (json ? 16000000 : 1000000))
                throw Error(json ? 'Choose a backup up to 16 MB.' : 'Choose a CSV up to 1 MB.')
              const t = await file.text()
              if (input.files?.[0] !== file) return
              if (json) {
                stage({ workspace: db, backup: validate(JSON.parse(t)) })
                input.value = ''
              } else {
                importRows(db, t)
                set(t)
              }
            } catch (ex) {
              if (input.files?.[0] === file) error((ex as Error).message)
            }
          }}
        />
      </p>
      {problem && <p role="alert">{problem}</p>}
      {review && !draft && (
        <p role="alert">Workspace changed. Select the backup again and review it before restoring.</p>
      )}
      {source && (
        <>
          <Table
            heads={['Row', 'Data', 'Review']}
            list={preview}
            row={(r) => (
              <tr key={r.row}>
                <td>{r.row}</td>
                <td>{r.cells.join(' • ')}</td>
                <td>{r.problem || 'Ready'}</td>
              </tr>
            )}
          />
          <button
            className="primary"
            disabled={!preview.length || preview.some((x) => !!x.problem)}
            onClick={async () => {
              if (await save((d) => mergeRows(d, source), 'Imported')) set('')
            }}
          >
            Import {preview.length} rows
          </button>
        </>
      )}
      {draft && test && (
        <>
          <p className="info">
            Isolated preview · {draft.vehicles.length} vehicles · {draft.runs.length} runs ·{' '}
            {draft.projects.reduce((n, p) => n + p.level, 0)} L · Rs. {test.payable} net hire
          </p>
          <p>Export current records before replacing the workspace. Type RESTORE to continue.</p>
          <input aria-label="Confirm restore" value={confirm} onChange={(e) => key(e.target.value)} />
          <button
            className="outline"
            disabled={confirm !== 'RESTORE' || setup(draft).mode !== setup(db).mode}
            onClick={async () => {
              if (await save(draft, 'Backup restored')) {
                stage(undefined)
                key('')
              }
            }}
          >
            Restore matching workspace
          </button>
        </>
      )}
    </div>
  )
}
