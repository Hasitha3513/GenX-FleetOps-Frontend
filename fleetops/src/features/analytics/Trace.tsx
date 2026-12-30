import { useState } from 'react'
import { get } from '../../domain'
import { Table, cash, useApp, SearchBox, Export, csv } from '../../components/ui'
import { trace, contractChecks } from '../../enterprise/integration'
export function Trace({ month, project, vehicle }: { month: string; project: string; vehicle: string }) {
  const { db } = useApp(),
    [q, search] = useState('')
  const rows = trace(db, month, project, vehicle)
    .map((x) => [
      x.date,
      x.id,
      get(db.vehicles, x.vehicle)?.assetLabel! || x.vehicle,
      x.line,
      x.income,
      x.cost,
    ])
    .filter((x) => x.join(' ').toLowerCase().includes(q.toLowerCase()))
  const heads = ['Date', 'Reference', 'Vehicle', 'Line', 'Charges', 'Cost']
  return (
    <details className="card block">
      <summary>
        Inspect {month} operating transactions · {rows.length} lines
      </summary>
      <div className="cardhead">
        <SearchBox q={q} set={search} hint="Plate, ID or cost source" />
        <Export onClick={() => csv('Operating ledger ' + month, [heads, ...rows])} />
      </div>
      <Table
        heads={heads}
        list={rows}
        row={(r, i) => (
          <tr key={i}>
            {r.map((x, j) => (
              <td key={j}>{typeof x === 'string' ? x : cash(x)}</td>
            ))}
          </tr>
        )}
      />
    </details>
  )
}
export function Checks() {
  const { db } = useApp(),
    [result, set] = useState<string[][]>([])
  return (
    <section className="card block">
      <h2>Local integration checks</h2>
      <p className="muted">
        Run against a copy of this workspace. Backend compatibility and hardware remain outside these
        checks.
      </p>
      <button className="outline" onClick={() => set(contractChecks(db))}>
        Check workspace
      </button>
      {result.length > 0 && (
        <Table
          heads={['Check', 'Result']}
          list={result}
          row={([k, v]) => (
            <tr key={k}>
              <td>{k}</td>
              <td>{v}</td>
            </tr>
          )}
        />
      )}
    </section>
  )
}
