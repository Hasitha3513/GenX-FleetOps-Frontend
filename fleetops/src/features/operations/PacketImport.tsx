import { useState } from 'react'
import { useApp } from '../../components/ui'
import { post, specs, type Feature } from '../../enterprise/workflow'
import { ensure, records } from '../../enterprise/access'
export function PacketImport({ f }: { f: Feature }) {
  const { db, actor, save } = useApp()
  const [rows, setRows] = useState<Record<string, string>[]>([]),
    [error, fail] = useState('')
  const fields = specs(f)
  return (
    <details className="block">
      <summary>Import local JSON</summary>
      <p className="muted">
        Choose a JSON array of up to 250 rows. Use the paired device ID or exported record IDs.
        Timestamps are local, for example 2026-12-15T09:30. All rows are checked together.
      </p>
      <p style={{ overflowWrap: 'anywhere' }}>
        {fields.map((x) => x.key + (x.required ? '' : ' (optional)')).join(' · ')}
      </p>
      <input
        type="file"
        aria-label="JSON file"
        accept=".json,application/json"
        onChange={async (event) => {
          const file = event.currentTarget.files?.[0]
          setRows([])
          fail('')
          if (!file) return
          try {
            ensure(file.size <= 1000000, 'Use a file under 1 MB')
            const input = JSON.parse(await file.text())
            ensure(
              Array.isArray(input) && input.length && input.length <= 250,
              'Choose 1 to 250 records',
            )
            setRows(
              input.map((row) => {
                ensure(
                  row && typeof row === 'object' && !Array.isArray(row),
                  'Each record must be an object',
                )
                return Object.fromEntries(
                  fields.map((x) => {
                    let v = String(row[x.key] ?? '')
                    if (x.key === 'device') v = records(db, 'pair').find((p) => p.ref === v)?.id || v
                    ensure(v.length <= 260, 'Check field length')
                    return [x.key, v]
                  }),
                )
              }),
            )
          } catch (e) {
            fail((e as Error).message)
          }
        }}
      />
      {error && <p role="alert">{error}</p>}
      {!!rows.length && (
        <button
          className="primary"
          onClick={async () => {
            if (
              await save(
                (d) =>
                  rows.forEach((row, i) => {
                    try {
                      post(d, f, row, actor)
                    } catch (e) {
                      throw Error('Row ' + (i + 1) + ' · ' + (e as Error).message)
                    }
                  }),
                rows.length + ' local records processed',
              )
            )
              setRows([])
          }}
        >
          Import {rows.length} rows
        </button>
      )}
    </details>
  )
}
