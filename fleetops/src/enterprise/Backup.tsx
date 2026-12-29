import { useState } from 'react'
import { useApp, Table } from '../ui'
import { importRows, mergeRows, validate } from './restore'
import { stats, type Db } from '../domain'
import { setup } from './access'
export function Backup() {
  const { db, save } = useApp(),
    [source, set] = useState(''),
    [draft, stage] = useState<Db>(),
    [problem, error] = useState(''),
    [confirm, key] = useState('')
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
          localStorage.setItem('fleetops-mode', setup(db).mode === 'Sandbox' ? 'field' : 'demo')
          sessionStorage.removeItem('fleetops-actor')
          location.reload()
        }}
      >
        Switch to {setup(db).mode === 'Sandbox' ? 'field preview' : 'sandbox'}
      </button>
      <h3>Review CSV or rehearse recovery</h3>
      <p className="muted">
        CSV columns for company vehicles or drivers. Use plain comma-delimited values without embedded
        commas. Set rates after import.
      </p>
      <code>plate,model,unit,meter,project</code>
      <br />
      <code>name,phone,reference</code>
      <p>
        <input
          aria-label="CSV or backup"
          type="file"
          accept=".csv,.json"
          onChange={async (e) => {
            const file = e.target.files?.[0]
            stage(undefined)
            set('')
            error('')
            key('')
            if (!file) return
            try {
              const t = await file.text()
              if (file.name.toLowerCase().endsWith('.json')) stage(validate(JSON.parse(t)))
              else {
                importRows(db, t)
                set(t)
              }
            } catch (ex) {
              error((ex as Error).message)
            }
          }}
        />
      </p>
      {problem && <p role="alert">{problem}</p>}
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
            onClick={() => {
              if (save((d) => mergeRows(d, source), 'Imported')) set('')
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
            onClick={() => {
              if (save((d) => Object.assign(d, structuredClone(draft)), 'Backup restored')) {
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
