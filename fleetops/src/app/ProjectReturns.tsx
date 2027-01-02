import { useEffect, useState } from 'react'
import type { Identity, Membership } from './membership'
import { projectApi, type VehicleReturn } from './projects'

const money = new Intl.NumberFormat('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function ProjectReturns({
  base,
  identity,
  member,
  projectId,
}: {
  base: string
  identity: Identity
  member: Membership
  projectId: string
}) {
  const [to, setTo] = useState(new Date().toLocaleDateString('sv-SE'))
  const [request, setRequest] = useState<{ to: string }>()
  const [rows, setRows] = useState<VehicleReturn[]>()
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!request) return
    const controller = new AbortController()
    const { signal } = controller
    projectApi(base, identity, member)
      .returns(projectId, request.to, signal)
      .then((data) => {
        if (!signal.aborted) setRows(data)
      })
      .catch(() => {
        if (!signal.aborted) setFailed(true)
      })
    return () => controller.abort()
  }, [base, identity, member, projectId, request])

  const loading = !!request && !rows && !failed
  return (
    <section aria-label="Vehicle returns" aria-busy={loading}>
      <h3>Vehicle returns</h3>
      <label>
        Through date
        <input
          type="date"
          min="1900-01-01"
          max="9999-12-31"
          value={to}
          onChange={(e) => {
            setRequest(undefined)
            setRows(undefined)
            setFailed(false)
            setTo(e.target.value)
          }}
        />
      </label>
      <button
        type="button"
        disabled={loading || !to || to.length !== 10}
        onClick={() => {
          setRows(undefined)
          setFailed(false)
          setRequest({ to })
        }}
      >
        {loading ? 'Loading returns…' : 'Load vehicle returns'}
      </button>
      {failed && <p role="alert">Could not load vehicle returns. Check project access and try again.</p>}
      {rows?.length === 0 && <p>No vehicle postings through {to}.</p>}
      {rows && rows.length > 0 && (
        <div style={{ overflowX: 'auto' }}>
          <table>
            <caption>Approved project postings through {to}</caption>
            <thead>
              <tr>
                {[
                  'Vehicle',
                  'Sales',
                  'Cost',
                  'External profit',
                  'Internal recovery',
                  'Disposal gain',
                  'Net return',
                  'Return on capital',
                ].map((label) => (
                  <th scope="col" key={label}>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.vehicle}>
                  <th scope="row">{row.registration || row.vehicle}</th>
                  {[
                    row.sales,
                    row.cost,
                    row.external_profit,
                    row.internal_recovery,
                    row.disposal_gain,
                    row.net_return,
                  ].map((value, index) => (
                    <td key={index}>{money.format(value)}</td>
                  ))}
                  <td>{row.return_percent == null ? '—' : money.format(row.return_percent) + '%'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
