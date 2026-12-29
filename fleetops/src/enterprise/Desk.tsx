import { BinScan } from './BinScan'
import { PacketImport } from './PacketImport'
import { reportView } from './reporting'
import { changedStatement, ownerAccount } from './payments'
import { liveCard } from './workshop'
import { roleName } from './admin'
import { useState } from 'react'
import { Plus, Printer, ArrowRight, ChevronRight } from 'lucide-react'
import { useApp, Heading, Input, Field, Select, Table, Export, csv, SearchBox, num } from '../ui'
import { day } from '../domain'
import { records, can, canAct, type Entry } from './access'
import { choices, post, advance, specs, type Sheet } from './workflow'
import { features, areas } from './registry'
import { Photo } from './attachment'
export function Sheets({ sheets }: { sheets: Sheet[] }) {
  return (
    <>
      {sheets.map((s) => (
        <section className="card report" key={s.title}>
          <div className="cardhead">
            <h2>{s.title}</h2>
            <Export compact onClick={() => csv(s.title, [s.columns.split('|'), ...s.rows])} />
          </div>
          <Table
            heads={s.columns.split('|')}
            list={s.rows}
            row={(r, i) => (
              <tr key={i}>
                {r.map((c, j) => (
                  <td key={j}>{typeof c === 'number' ? num(c) : c}</td>
                ))}
              </tr>
            )}
          />
        </section>
      ))}
    </>
  )
}
export function Desk({ area, arg }: { area: string; arg: string }) {
  const { db, actor, save, go } = useApp()
  const all = features.filter((f) => f.area === area),
    f = all.find((x) => x.key === arg) || all[0]
  const params = new URLSearchParams(location.search)
  const [project, pick] = useState(params.get('project') || '')
  const [period, periodSet] = useState(params.get('date') || params.get('month') || '')
  const [adding, add] = useState(false),
    [q, search] = useState(''),
    [detail, set] = useState('')
  if (!f) return null
  const fields = f.key === 'queue' ? specs({ ...f, fields: 'run:run operation' }) : specs(f),
    rows = records(db, f.key),
    labels = new Map(fields.map((x) => [x.key, x.label]))
  const options = new Map(fields.map((x) => [x.key, new Map(choices(db, x.kind) || [])]))
  const display = (x: Entry, key: string) =>
    key === 'scan' && x.description ? x.description : options.get(key)?.get(x[key]) || x[key] || '—'
  const selected = rows.find((x) => x.id === detail)
  const priced =
    selected?.kind === 'card' && selected.state !== 'Completed' ? liveCard(db, selected) : null
  const changed =
    priced &&
    (priced.parts !== selected?.parts ||
      priced.external !== selected?.external ||
      priced.labour !== selected?.labour ||
      priced.senior !== selected?.senior ||
      priced.actualHours !== selected?.actualHours)
  const stale =
    selected?.kind === 'statement' && selected.state === 'Submitted' && changedStatement(db, selected)
  const list = rows.filter((x) =>
    [x.date, x.state, x.id, ...fields.map((t) => display(x, t.key))]
      .join(' ')
      .toLowerCase()
      .includes(q.toLowerCase()),
  )
  const next =
    selected && f.steps?.includes(selected.state) && f.steps[f.steps.indexOf(selected.state) + 1]
  return (
    <>
      <Heading
        title={area === 'energy' ? 'Fuel' : areas[area]}
        sub={db.office?.mode + ' · ' + roleName(actor) + ' · Local records'}
      >
        {canAct(actor, db, 'export') && (
          <button className="outline" onClick={() => window.print()}>
            <Printer />
            Print
          </button>
        )}
      </Heading>
      <div className={area === 'energy' ? 'fuelDesk' : 'desk'}>
        {area !== 'energy' && (
          <section className="card menu">
            <SearchMenu area={area} active={f.key} />
          </section>
        )}
        <div className="station">
          <section className="card block">
            <div className="workspaceTitle">
              <h2>{f.title}</h2>
              {f.fields && canAct(actor, db, 'post') && (
                <button
                  className="primary"
                  onClick={() => {
                    if (actor.role === 'Administrator') {
                      if (['tank', 'receipt'].includes(f.key)) return go('fuel', 'storage~~' + f.key)
                    }
                    add(!adding)
                    set('')
                  }}
                >
                  {!adding && <Plus />}
                  {adding ? 'Cancel' : 'New record'}
                </button>
              )}
            </div>
            <p className="muted">{f.help}</p>
            {['shipment', 'tankMove'].includes(f.key) && can(actor, db, 'transfers') && (
              <button className="outline" onClick={() => go('transfers')}>
                Project transfers →
              </button>
            )}
            {f.key === 'blindCount' && !adding && canAct(actor, db, 'export') && <BinScan print />}
            {canAct(actor, db, 'post') &&
              ['telemetry', 'measurement', 'ack', 'attempt'].includes(f.key) && (
                <PacketImport key={f.key} f={f} />
              )}
            {adding && canAct(actor, db, 'post') && (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<
                    string,
                    string
                  >
                  if (f.key === 'invoice')
                    data.additional = new FormData(e.currentTarget).getAll('additional').join(',')
                  if (
                    save((d) => {
                      const row = post(d, f, data, actor)
                      if (row.state === 'Held') set(row.id)
                    }, f.title + ' saved')
                  ) {
                    add(false)
                    search('')
                  }
                }}
              >
                <div className="checks">
                  {fields.map(({ key, kind, label, required }) => {
                    if (kind === 'scan') return <BinScan key={key} />
                    if (kind === 'certificates')
                      return (
                        <Field key={key} full label="Additional certificates (optional)">
                          <div className="checks">
                            {records(db, 'cert')
                              .filter((x) => x.state === 'Certified' && x.billing === 'External')
                              .map((x) => (
                                <label key={x.id}>
                                  <input name={key} type="checkbox" value={x.id} />
                                  {x.client} · {x.run.slice(0, 8)} · {num(+x.amount)}
                                </label>
                              ))}
                          </div>
                        </Field>
                      )
                    const opts = choices(db, kind)
                    if (opts)
                      return (
                        <Field key={key} label={label + (required ? '' : ' (optional)')}>
                          <Select
                            required={required}
                            name={key}
                            label={label + (required ? '' : ' (optional)')}
                          >
                            <option value="">Choose {label.toLowerCase()}</option>
                            {opts.map(([id, n]) => (
                              <option key={id} value={id}>
                                {n}
                              </option>
                            ))}
                          </Select>
                          {!opts.length && (
                            <small className="muted">Add {kind.replace('@', '')} records first</small>
                          )}
                        </Field>
                      )
                    if (kind === 'photo')
                      return <Photo name={key} key={key} required={required} label={label} />
                    const n = ['num', 'positive', 'int', 'decimal'].includes(kind)
                    return (
                      <Input
                        key={key}
                        label={label + (required ? '' : ' (optional)')}
                        name={key}
                        required={required}
                        type={n ? 'number' : kind}
                        min={
                          n ? (kind === 'decimal' ? -1e9 : kind === 'positive' ? 0.001 : 0) : undefined
                        }
                        step={n ? (kind === 'int' ? 1 : 'any') : undefined}
                        defaultValue={
                          kind === 'date' ? day() : kind === 'month' ? day().slice(0, 7) : undefined
                        }
                        maxLength={260}
                      />
                    )
                  })}
                </div>
                <button className="primary">
                  Save record <ArrowRight />
                </button>
              </form>
            )}
            {selected && (
              <>
                {changed && priced && (
                  <p className="info" role="status">
                    Costs changed from Rs. {num(+selected.cost)} to Rs. {num(+priced.cost)}. Refresh the
                    quote before a new approval.
                  </p>
                )}
                {selected.state === 'Held' && (
                  <p className="info">
                    Held for capacity review. No fuel or deduction has posted. Approve with evidence or
                    cancel in Correct fuel.
                  </p>
                )}
                {stale && (
                  <p className="info" role="status">
                    Statement changed. Current balance · Rs.{' '}
                    {num(ownerAccount(db, selected.owner, selected.month).balance)}. Refresh and review
                    before approval.
                  </p>
                )}
                <dl className="previewData">
                  {Object.keys(selected)
                    .filter(
                      (k) =>
                        !['kind', 'id'].includes(k) &&
                        selected[k] &&
                        !(
                          selected.kind === 'blindCount' &&
                          ['book', 'variance'].includes(k) &&
                          (actor.id === selected.by || !canAct(actor, db, 'approve'))
                        ),
                    )
                    .map((k) => (
                      <div key={k}>
                        <dt>{labels.get(k) || k}</dt>
                        <dd>
                          {selected[k].startsWith('data:image/jpeg;base64,') ? (
                            <img src={selected[k]} width="145" alt="Evidence" />
                          ) : (
                            display(selected, k)
                          )}
                        </dd>
                      </div>
                    ))}
                </dl>
                {next &&
                  !(selected.kind === 'blindCount' && actor.id === selected.by) &&
                  canAct(actor, db, 'approve') && (
                    <form
                      className="checks"
                      onSubmit={(e) => {
                        e.preventDefault()
                        const reason = new FormData(e.currentTarget).get('reason') as string
                        if (
                          save(
                            (d) =>
                              advance(
                                d,
                                f,
                                selected.id,
                                actor,
                                reason,
                                Object.fromEntries(new FormData(e.currentTarget)) as Record<
                                  string,
                                  string
                                >,
                              ),
                            f.title +
                              (stale
                                ? ' · Statement refreshed. Review again.'
                                : changed
                                  ? ' · Quote refreshed. Approval required.'
                                  : ' · ' + next),
                            'approve',
                          )
                        )
                          set('')
                      }}
                    >
                      {['shipment', 'tankMove'].includes(f.key) && (
                        <Input
                          name="received"
                          type="number"
                          min="0"
                          step="any"
                          label="Actual received quantity"
                        />
                      )}
                      <Input name="reason" label="Reason or evidence" />
                      <button className="primary">
                        {changed ? 'Refresh quote' : stale ? 'Refresh statement' : next}
                        <ChevronRight />
                      </button>
                    </form>
                  )}
                <button className="outline" onClick={() => set('')}>
                  Close details
                </button>
              </>
            )}
          </section>
          {area === 'reports' && f.analysis && (
            <div className="checks card block">
              <Field label="Report project">
                <Select label="Report project" value={project} onChange={(e) => pick(e.target.value)}>
                  <option value="">All visible projects</option>
                  {project && !db.projects.some((p) => p.id === project) && (
                    <option value={project}>Project unavailable</option>
                  )}
                  {db.projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Input
                type="month"
                label="Report month"
                required={false}
                value={period.slice(0, 7)}
                onChange={(e) => periodSet(e.target.value)}
              />
              <Input
                type="date"
                label="Exact day"
                required={false}
                value={period.length === 10 ? period : ''}
                onChange={(e) => periodSet(e.target.value)}
              />
              <button
                className="outline"
                onClick={() => {
                  pick('')
                  periodSet('')
                }}
              >
                Clear filters
              </button>
            </div>
          )}
          {f.analysis && (
            <Sheets sheets={f.analysis(area === 'reports' ? reportView(db, project, period) : db)} />
          )}
          {(!!fields.length || !!rows.length) && (
            <section className="card">
              <div className="cardhead">
                <SearchBox q={q} set={search} hint="Find records" />
                <Export
                  compact
                  onClick={() =>
                    csv(f.title, [
                      ['ID', 'Date', ...fields.map((x) => x.label), 'Status'],
                      ...list.map((o) => [
                        o.id,
                        o.date,
                        ...fields.map((x) =>
                          x.kind === 'photo' ? (o[x.key] ? 'Attached' : '—') : display(o, x.key),
                        ),
                        o.state,
                      ]),
                    ])
                  }
                />
              </div>
              <Table
                heads={['Record', ...fields.slice(0, 2).map((x) => x.label), 'State', '']}
                list={list}
                row={(x) => (
                  <tr key={x.id}>
                    <td>
                      {x.date}
                      <small>{x.id.slice(0, 5)}</small>
                    </td>
                    {fields.slice(0, 2).map((t) => (
                      <td key={t.key}>{display(x, t.key)}</td>
                    ))}
                    <td>{x.state}</td>
                    <td>
                      <button
                        className="link"
                        onClick={() => {
                          set(x.id)
                          add(false)
                          window.scrollTo(0, 0)
                        }}
                      >
                        Open
                      </button>
                    </td>
                  </tr>
                )}
              />
            </section>
          )}
          <button className="link exitDesk" onClick={() => go('access')}>
            {actor.name} · Switch profile
          </button>
        </div>
      </div>
    </>
  )
}
function SearchMenu({ area, active }: { area: string; active: string }) {
  const { go, actor } = useApp(),
    [q, set] = useState('')
  return (
    <>
      <SearchBox q={q} set={set} hint="Find workflow" />
      {features
        .filter(
          (f) => f.area === area && (f.title + ' ' + f.help).toLowerCase().includes(q.toLowerCase()),
        )
        .map((f) => (
          <button
            className={active === f.key ? 'chosen' : ''}
            key={f.key}
            onClick={() =>
              f.key === 'supplier' && actor.role === 'Administrator' ? go('suppliers') : go(area, f.key)
            }
          >
            {f.title}
            <ChevronRight size={15} />
          </button>
        ))}
    </>
  )
}
