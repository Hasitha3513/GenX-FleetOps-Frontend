import { loadTenant } from '../tenant'
import { tables, postedTransfers, sourceFields } from './sources'
import { Advice } from './Advice'
import { trial } from './finance'
import { useState } from 'react'
import { useDirectory } from '../Accounts'
import { Grid, List, type Context, type Panel } from '../common'
import { catalog } from './catalog'
import { ledger, fields, state, evaluate, review, submit, canUse, type F } from './core'
import './controls.css'

const label = (key: string) => key.replace(/([A-Z])/g, ' $1').replace(/^./, (x) => x.toUpperCase())
function Controls(ctx: Context) {
  const [workflow, show] = useState('')
  return <Desk key={ctx.data.rev} {...ctx} workflow={workflow} show={show} />
}
function Desk({
  data,
  c,
  login,
  platform,
  save,
  fail,
  workflow,
  show,
}: Context & { workflow: string; show: (id: string) => void }) {
  const { db, error } = useDirectory(c, !platform)
  const allowed = catalog.filter((x) => canUse(data, c, login, x.id))
  const [group, choose] = useState(''),
    [code, pick] = useState(workflow),
    [query, search] = useState(''),
    [values, set] = useState<F>({})
  if (!allowed.length)
    return (
      <>
        <Advice s={state(c, data, login, db)} />
        <article>No company-wide controls assigned to this account.</article>
      </>
    )
  const current =
    allowed.find((x) => x.id === code) || allowed.find((x) => x.group === group) || allowed[0]
  const s = state(c, data, login, db)
  async function commitControl(message: string, action: (ctx: typeof s) => void, refresh = true) {
    try {
      const snapshot =
        refresh && ['M22.04', 'M25.05'].includes(current.id) ? (await loadTenant(c)).db : db
      save(message, (t, d) => action(state(t, d, login, snapshot)))
    } catch (err) {
      fail((err as Error).message)
    }
  }
  const all = ledger(c).filter((x) => allowed.some((d) => d.id === x.code))
  const rows = all.filter(
    (x) =>
      x.code === current.id &&
      [x.ref, x.by, x.result, x.status].join(' ').toLowerCase().includes(query.toLowerCase()),
  )
  const select = (key: string) => {
    set({})
    pick(key)
    show(key)
    search('')
  }
  const choices = (type: string, key: string): string[][] | undefined => {
    if (type === 'taxTable') return tables.map((t) => [t.tableReference, t.tableReference])
    if (type === 'stockTransfer')
      return postedTransfers(db).map((t) => [t.id, t.ref + ' · ' + t.title + ' · ' + t.state])
    if (type.includes('|')) return type.split('|').map((x) => [x, x])
    if (key === 'sourceRef')
      return all
        .filter((x) => x.status === 'Approved' && x.code !== 'M33.06')
        .map((x) => [x.code + '/' + x.ref, x.code + ' · ' + x.ref])
    if (type === 'member') return c.members.filter((x) => x.active).map((x) => [x.login, x.login])
    if (type === 'part') return db?.parts.map((p) => [p.id, p.sku + ' · ' + p.name]) || []
    if (type === 'store') return db?.stores.map((p) => [p.id, p.name]) || []
    if (type === 'plant')
      return db?.vehicles.map((x) => [x.id, (x.plantNo || x.plate) + ' · ' + x.model]) || []
    if (type === 'driver') return db?.drivers.map((x) => [x.id, x.name]) || []
    if (type === 'employee')
      return db?.hr?.people.filter((x) => x.status === 'Active').map((x) => [x.id, x.name]) || []
    if (key === 'branch') return c.units.filter((x) => x.type === 'Branch').map((x) => [x.id, x.name])
    if (key === 'ticket' || key === 'task')
      return c.items
        .filter((x) => x.kind === (key === 'ticket' ? 'Ticket' : 'Request'))
        .map((x) => [x.id, (x.type || x.issue) + ' · ' + x.status])
    if (/^M[0-9]/.test(type)) return s.rows(type).map((x) => [x.ref, x.ref])
  }
  let result = '',
    problem = ''
  try {
    result = evaluate(current, values, s).result
  } catch (e) {
    problem = (e as Error).message
  }
  return (
    <div className="controlDesk">
      <Advice s={s} />
      <Grid
        stats={[
          ['Workflows', allowed.length],
          ['Awaiting review', all.filter((x) => x.status === 'Pending').length],
          ['Approved', all.filter((x) => x.status === 'Approved').length],
          ['Returned', all.filter((x) => x.status === 'Returned').length],
        ]}
      />
      <article>
        <h2>{c.name} · Control register</h2>
        <p>
          Frontend preview · Use fictional data and document references only. No external posting, bank
          transfer or statutory filing.
        </p>
        {error && <p role="alert">{error}</p>}
        <div className="saFields">
          <label>
            Area
            <select
              aria-label="Area"
              value={current.group}
              onChange={(e) => {
                choose(e.target.value)
                select(allowed.find((x) => x.group === e.target.value)?.id || '')
              }}
            >
              {[...new Set(allowed.map((x) => x.group))].map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
          </label>
          <label>
            Workflow
            <select aria-label="Workflow" value={current.id} onChange={(e) => select(e.target.value)}>
              {allowed
                .filter((x) => x.group === current.group)
                .map((x) => (
                  <option value={x.id} key={x.id}>
                    {x.id} · {x.name}
                  </option>
                ))}
            </select>
          </label>
        </div>
        <p>{current.rule}</p>
        {current.id === 'M24.03' && <p>Enter minutes from midnight, from 0 to 1439.</p>}
        {current.id === 'M25.01' && (
          <p>After approval, use Replace meter in the ERP with the same plant, serial and reading.</p>
        )}
        {current.id === 'M02.06' && (
          <p>Supply comma-separated methods such as GET,POST. Never paste credentials.</p>
        )}
        {current.id === 'M16.04' && (
          <p>
            Choose a demo table for the payment year and category. Enter a reviewed calculation. This
            preview does not determine legal rates.
          </p>
        )}
        {current.id === 'M22.04' && (
          <p>
            Select a dispatched Project transfer. Quantities come from posted movements. This review does
            not move stock.
          </p>
        )}
        {current.id === 'M25.05' && (
          <p>
            On block, set Window end to include scheduled jobs through that date. Release requires the
            same shutdown, passed inspection and completion of active jobs and jobs due through the
            window or today, whichever is later.
          </p>
        )}
        {current.id === 'M01.05' && !platform && (
          <p>
            Only the platform operator can initiate releases. A company administrator reviews them here.
          </p>
        )}

        {canUse(data, c, login, current.id, 'post') && (
          <form
            className="saEdit"
            onSubmit={(e) => {
              e.preventDefault()
              void commitControl(current.id + ' submitted · ' + values.ref, (ctx) =>
                submit(current, values, ctx),
              )
            }}
          >
            <div className="saFields">
              {fields('ref ' + current.schema).map(({ key, type, optional }) => {
                if (type === 'lines')
                  return (
                    <label key={key}>
                      CSV · plain text, header and source key first
                      <input
                        type="file"
                        accept=".csv,text/csv"
                        onChange={async (e) => {
                          const f = e.target.files?.[0]
                          if (f) {
                            const body =
                              f.size > 12000 ? 'File too large. Choose up to 12 KB.' : await f.text()
                            set((last) => ({ ...last, [key]: body }))
                          }
                        }}
                      />
                      <textarea
                        aria-label="CSV rows"
                        required
                        value={values[key] || ''}
                        onChange={(e) => set({ ...values, [key]: e.target.value })}
                      />
                    </label>
                  )
                const options = choices(type, key)
                const attrs = {
                  name: key,
                  disabled:
                    (current.id === 'M16.04' && ['category', 'start', 'end'].includes(key)) ||
                    (current.id === 'M22.04' &&
                      ['part', 'store', 'destination', 'sent', 'received'].includes(key)),
                  required: !optional,
                  value: values[key] || '',
                  onChange: (e: { target: { value: string } }) =>
                    set({
                      ...values,
                      ...(type === 'stockTransfer' || type === 'taxTable'
                        ? sourceFields(key, e.target.value, db)
                        : { [key]: e.target.value }),
                    }),
                }
                return (
                  <label key={key}>
                    {key === 'ref' ? 'Record reference' : label(key)}
                    {optional ? ' (optional)' : ''}
                    {options ? (
                      <select {...attrs}>
                        <option value="">
                          {options.length
                            ? 'Select…'
                            : 'No eligible ' + (type.startsWith('M') ? type + ' records' : 'options')}
                        </option>
                        {options.map(([id, name]) => (
                          <option key={id} value={id}>
                            {name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        {...attrs}
                        maxLength={180}
                        type={
                          key === 'month'
                            ? 'month'
                            : type === 'date'
                              ? 'date'
                              : type === 'amount' || type === 'int'
                                ? 'number'
                                : 'text'
                        }
                        min="0"
                        step={type === 'amount' ? '0.01' : '1'}
                      />
                    )}
                  </label>
                )
              })}
            </div>
            <p className="controlResult" aria-live="polite">
              {result || (Object.keys(values).length ? problem : 'Complete the form for a live check.')}
            </p>
            <button className="saPrimary" disabled={!result}>
              Submit for independent review
            </button>
          </form>
        )}
      </article>
      {current.group === 'Accounts' && (
        <article>
          <h2>Trial balance · approved journals</h2>
          <List labels="Reference|Account|Debit|Credit|Net" rows={trial(s)} />
        </article>
      )}
      <article>
        <h2>Review queue</h2>
        <p>
          Select a pending workflow to review its records. An independent authorized account must approve
          or return each submission.
        </p>
        {allowed
          .filter((d) => all.some((x) => x.status === 'Pending' && x.code === d.id))
          .map((d) => (
            <button
              key={d.id}
              onClick={() => {
                choose(d.group)
                select(d.id)
              }}
            >
              {d.id} · {d.name}
            </button>
          ))}
        <h3>
          {current.name} · {rows.length}
        </h3>
        <input
          aria-label="Filter control history"
          placeholder="Filter reference, status or maker"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        {rows.map((x) => (
          <details key={x.id}>
            <summary>
              {x.status} · {x.ref} · v{x.rev} · {x.result}
            </summary>
            <p>
              {x.date} · {x.by}{' '}
              {x.reviewer && ' → ' + x.reviewer + ' · ' + x.reviewed + ' · ' + x.reason}
            </p>
            <dl>
              {Object.entries(JSON.parse(x.payload) as F).map(([k, v]) => (
                <div key={k}>
                  <dt>{label(k)}</dt>
                  <dd>{v || '—'}</dd>
                </div>
              ))}
            </dl>
            {x.status === 'Returned' && x.by === login && rows.find((r) => r.ref === x.ref) === x && (
              <button onClick={() => set({ ...JSON.parse(x.payload), ref: x.ref })}>
                Revise submission
              </button>
            )}
            {x.status === 'Pending' &&
              x.by !== login &&
              canUse(data, c, login, current.id, 'approve') && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    const reason = String(new FormData(e.currentTarget).get('reason'))
                    const approve =
                      (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'yes'
                    void commitControl(
                      current.id + ' ' + x.ref + (approve ? ' approved' : ' returned'),
                      (ctx) => review(current, x.id, approve, reason, ctx),
                      approve,
                    )
                  }}
                >
                  <input aria-label="Review reason" name="reason" required maxLength={200} />
                  <button value="yes">Approve</button>
                  <button value="no">Return</button>
                </form>
              )}
          </details>
        ))}
      </article>
    </div>
  )
}
export default {
  title: 'ERP controls',
  section: 'Workspace',
  scope: 'all',
  view: Controls,
} satisfies Panel
