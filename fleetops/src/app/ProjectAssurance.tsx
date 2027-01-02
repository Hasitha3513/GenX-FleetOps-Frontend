import { useState } from 'react'
import { assuranceApi, type CaseRow, type Route } from './projects'
import type { Identity } from './membership'

export function ProjectAssurance({
  projectId,
  base,
  identity,
}: {
  projectId: string
  base: string
  identity: Identity
}) {
  const [month, setMonth] = useState(new Date().toLocaleDateString('sv-SE').slice(0, 7))
  const [records, setRecords] = useState<CaseRow[]>()
  const [routes, setRoutes] = useState<Route[]>()
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [retry, setRetry] = useState<{ body: Record<string, unknown>; key: string }>()
  const api = assuranceApi(base, identity, projectId)
  async function load() {
    setBusy(true)
    setRecords(undefined)
    setRoutes(undefined)
    setMessage('')
    try {
      const result = await api.reports(month)
      setRecords(result.cases)
      setRoutes(result.routes)
    } catch {
      setMessage('Could not load project reports. Check access and retry.')
    } finally {
      setBusy(false)
    }
  }
  async function save(body: Record<string, unknown>) {
    const key = retry?.key ?? crypto.randomUUID()
    setBusy(true)
    try {
      await api.submit(body, key)
      setRetry(undefined)
      setRecords(undefined)
      setRoutes(undefined)
      setMessage('Saved. Load the reporting month to verify.')
    } catch {
      setRetry({ body, key })
      setMessage('Save unconfirmed. Retry the same submission or check the register before editing.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <details>
      <summary>Routes and assurance</summary>
      <fieldset disabled={busy}>
        <label>
          Reporting month
          <input
            type="month"
            value={month}
            onChange={(e) => {
              setMonth(e.target.value)
              setRecords(undefined)
              setRoutes(undefined)
              setMessage('')
            }}
          />
        </label>
        <button type="button" disabled={!month} onClick={load}>
          Load project reports
        </button>
        {routes && (
          <>
            <h4>Route stops ({routes.length})</h4>
            <ul>
              {routes.map((r, i) => (
                <li key={i}>
                  {r.reference} · {r.state} · {r.position}. {r.destination}
                </li>
              ))}
            </ul>
          </>
        )}
        {records && (
          <>
            <h4>Cases opened this month ({records.length})</h4>
            {records.map((r) => (
              <article key={r.id}>
                <strong>
                  {r.category} · {r.reference}
                </strong>
                <p>
                  {r.reason} · {r.control} · Due {r.due}
                </p>
                {r.closed ? (
                  <p>
                    Closed {r.closed} · {r.outcome} · {r.evidence}
                  </p>
                ) : (
                  <details>
                    <summary>Independent review</summary>
                    <CaseForm parent={r.id} save={save} locked={!!retry} />
                  </details>
                )}
              </article>
            ))}
          </>
        )}
        <details>
          <summary>Register case</summary>
          <CaseForm save={save} locked={!!retry} />
        </details>
        {retry && (
          <>
            <button type="button" onClick={() => save(retry.body)}>
              Retry submission
            </button>
            <button
              type="button"
              onClick={() => {
                setRetry(undefined)
                setMessage('Check existing records before submitting again.')
              }}
            >
              Enable editing
            </button>
          </>
        )}
      </fieldset>
      <p role="status">{busy ? 'Working…' : message}</p>
    </details>
  )
}

function CaseForm({
  parent,
  save,
  locked,
}: {
  parent?: string
  save: (body: Record<string, unknown>) => void
  locked: boolean
}) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const data = Object.fromEntries(new FormData(e.currentTarget))
        void save(
          parent
            ? { ...data, parent, action: 'CLOSE_CASE' }
            : { ...data, days: Number(data.days), action: 'CASE' },
        )
      }}
    >
      <fieldset disabled={locked}>
        <legend>{parent ? 'Reviewer decision' : 'New case'}</legend>
        <p>Use internal references only. Keep personal details out of the register.</p>
        <label>
          Event date
          <input name="date" required type="date" />
        </label>
        {parent ? (
          <label>
            Evidence reference
            <input name="receipt" required maxLength={140} />
          </label>
        ) : (
          <>
            <label>
              Category
              <select name="code">
                {['RISK', 'POLICY', 'INCIDENT', 'FINDING', 'PRIVACY', 'RECOVERY'].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              Case reference
              <input required name="reference" maxLength={100} />
            </label>
            <label>
              Control or follow-up
              <input required name="followUp" maxLength={300} />
            </label>
            <label>
              Review in days
              <input name="days" type="number" min={1} max={3650} required />
            </label>
          </>
        )}
        <label>
          {parent ? 'Outcome' : 'Reason'}
          <textarea name="reason" required maxLength={300} />
        </label>
        <button type="submit">{parent ? 'Close case' : 'Record case'}</button>
      </fieldset>
    </form>
  )
}
