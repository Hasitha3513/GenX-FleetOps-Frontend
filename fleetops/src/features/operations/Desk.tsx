import { assetEntries, included, currentPlantView } from '../../enterprise/assetRegister'
import { BinScan } from './BinScan'
import { PacketImport } from './PacketImport'
import { reportView } from '../../enterprise/reporting'
import { changedStatement, ownerAccount } from '../../enterprise/payments'
import { liveCard } from '../../enterprise/workshop'
import { roleName } from '../../enterprise/admin'
import { useState } from 'react'
import { FileBarChart, Plus, Printer, ArrowRight, ChevronRight } from 'lucide-react'
import {
  useApp,
  Heading,
  Input,
  Field,
  Select,
  Table,
  Export,
  csv,
  SearchBox,
  num,
} from '../../components/ui'
import { day } from '../../domain'
import { records, can, canAct, type Entry } from '../../enterprise/access'
import { choices, post, advance, specs, type Sheet } from '../../enterprise/workflow'
import { features, areas } from '../../enterprise/registry'
import { Photo } from '../../components/attachment'
export function Sheets({ sheets }: { sheets: Sheet[] }) {
  return (
    <>
      {sheets.map((s) => (
        <Report key={s.title + s.columns} sheet={s} />
      ))}
    </>
  )
}
function Report({ sheet: s }: { sheet: Sheet }) {
  const columns = s.columns.split('|')
  const [hidden, hide] = useState<number[]>([])
  const [sort, order] = useState(-1)
  const [reverse, flip] = useState(false)
  const visible = columns.map((_, i) => i).filter((i) => !hidden.includes(i))
  const [query, filter] = useState('')
  const term = query.trim().toLowerCase()
  const filtered = term
    ? s.rows.filter((line) =>
        visible.some((j) =>
          String(line[j] ?? '')
            .toLowerCase()
            .includes(term),
        ),
      )
    : s.rows
  const rows =
    sort < 0
      ? filtered
      : [...filtered].sort((a, b) => {
          const x = a[sort],
            y = b[sort]
          const diff =
            typeof x === 'number' && typeof y === 'number'
              ? x - y
              : String(x ?? '').localeCompare(String(y ?? ''), undefined, { numeric: true })
          return reverse ? -diff : diff
        })
  return (
    <section className="card report">
      <div className="cardhead">
        <div className="reportName">
          <FileBarChart size={22} />
          <div>
            <h2>{s.title}</h2>
            <span>
              {num(rows.length)} of {num(s.rows.length)} rows · {visible.length} columns
            </span>
          </div>
        </div>
        <div className="actions">
          <Export label="Export CSV" onClick={() => csv(s.title, [columns, ...s.rows])} />
          {(query || hidden.length > 0 || sort >= 0) && (
            <Export
              label="Export view"
              onClick={() =>
                csv(s.title + ' view', [
                  visible.map((i) => columns[i]),
                  ...rows.map((r) => visible.map((i) => r[i])),
                ])
              }
            />
          )}
        </div>
      </div>
      {s.rows.length > 0 && (
        <div className="reportTools">
          <SearchBox q={query} set={filter} hint="Find in this report" />
          {(query || hidden.length > 0 || sort >= 0) && (
            <button
              className="outline"
              onClick={() => {
                filter('')
                order(-1)
                hide([])
                flip(false)
              }}
            >
              Reset view
            </button>
          )}
        </div>
      )}
      {s.rows.length > 0 && columns.length > 1 && (
        <details className="reportOptions">
          <summary>Sort &amp; columns</summary>
          <div className="actions">
            <label>
              Sort by
              <select value={sort} onChange={(e) => order(+e.target.value)}>
                <option value={-1}>Original order</option>
                {visible.map((i) => (
                  <option key={i} value={i}>
                    {columns[i]}
                  </option>
                ))}
              </select>
            </label>
            <button className="outline" disabled={sort < 0} onClick={() => flip(!reverse)}>
              {reverse ? 'Descending' : 'Ascending'}
            </button>
          </div>
          <div className="actions">
            {columns.map((c, i) => (
              <label key={i}>
                <input
                  type="checkbox"
                  checked={!hidden.includes(i)}
                  disabled={visible.length === 1 && visible[0] === i}
                  onChange={(e) => {
                    if (i === sort) order(-1)
                    hide(e.target.checked ? hidden.filter((n) => n !== i) : [...hidden, i])
                  }}
                />
                {c}
              </label>
            ))}
          </div>
          <p className="muted">
            Export CSV includes every column in its original order. Export view uses the current filters,
            columns and sort order.
          </p>
        </details>
      )}
      <Table
        key={sort + '-' + reverse + '-' + query + '-' + hidden.join(',')}
        heads={visible.map((i) => columns[i])}
        list={rows}
        row={(r, i) => (
          <tr key={i}>
            {visible.map((j) => {
              const c = r[j]
              return (
                <td className={typeof c === 'number' ? 'numberCell' : undefined} key={j}>
                  {typeof c === 'number' ? num(c) : c}
                </td>
              )
            })}
          </tr>
        )}
      />
    </section>
  )
}
export function Desk({ area, arg }: { area: string; arg: string }) {
  const { db, actor, save, go } = useApp()
  const all = features.filter((f) => f.area === area),
    f = all.find((x) => x.key === arg) || all[0]
  const params = new URLSearchParams(location.search)
  const [project, pick] = useState(params.get('project') || '')
  const [plantQuery, findPlant] = useState('')
  const [period, periodSet] = useState(params.get('date') || params.get('month') || '')
  const [adding, add] = useState(false),
    [q, search] = useState(''),
    [detail, set] = useState('')
  if (!f) return null
  const plantReport = f.key === 'plantExceptions' || f.key === 'asset'
  const plantView = plantReport
    ? currentPlantView(db, actor.project, f.key === 'plantExceptions' ? project : '', plantQuery)
    : db
  const fields = f.key === 'queue' ? specs({ ...f, fields: 'run:run operation' }) : specs(f),
    rows = f.key === 'asset' ? assetEntries(plantView) : records(db, f.key),
    labels = new Map(fields.map((x) => [x.key, x.label]))
  const eligibleAssets = ['asset', 'disposal'].includes(f.key)
    ? new Set(
        currentPlantView(db, actor.project)
          .vehicles.filter(included)
          .map((v) => v.id),
      )
    : null
  if (f.key === 'asset') for (const row of assetEntries(db)) eligibleAssets?.delete(row.vehicle)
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
            {plantReport && (
              <SearchBox q={plantQuery} set={findPlant} hint="Find plant number, serial or model" />
            )}
            {f.key === 'asset' && can(actor, db, 'reports') && (
              <button className="outline" onClick={() => go('reports', 'plantExceptions')}>
                Outside Assets
              </button>
            )}
            {['asset', 'plantExceptions'].includes(f.key) && can(actor, db, 'plants') && (
              <button className="outline" onClick={() => go('plants')}>
                Master Plant Register
              </button>
            )}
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
                onSubmit={async (e) => {
                  e.preventDefault()
                  const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<
                    string,
                    string
                  >
                  if (f.key === 'invoice')
                    data.additional = new FormData(e.currentTarget).getAll('additional').join(',')
                  let held = ''
                  if (
                    await save((d) => {
                      const row = post(d, f, data, actor)
                      if (row.state === 'Held') held = row.id
                    }, f.title + ' saved')
                  ) {
                    if (held) set(held)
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
                    const opts = choices(db, kind)?.filter(
                      ([id]) => kind !== 'vehicle' || !eligibleAssets || eligibleAssets.has(id),
                    )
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
                      onSubmit={async (e) => {
                        e.preventDefault()
                        const reason = new FormData(e.currentTarget).get('reason') as string
                        if (
                          await save(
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
                  {f.key === 'plantExceptions' && <option value="__none__">Unassigned</option>}
                  {project && project !== '__none__' && !db.projects.some((p) => p.id === project) && (
                    <option value={project}>Project unavailable</option>
                  )}
                  {db.projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              </Field>
              {f.key !== 'plantExceptions' && (
                <>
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
                </>
              )}
              <button
                className="outline"
                onClick={() => {
                  pick('')
                  findPlant('')
                  periodSet('')
                }}
              >
                Clear filters
              </button>
            </div>
          )}
          {f.analysis && (
            <Sheets
              sheets={f.analysis(
                plantReport ? plantView : area === 'reports' ? reportView(db, project, period) : db,
              )}
            />
          )}
          {(!!fields.length || !!rows.length) && (
            <section className="card">
              <div className="cardhead">
                <SearchBox
                  q={q}
                  set={search}
                  hint={f.key === 'asset' ? 'Find purchase terms' : 'Find records'}
                />
                <Export
                  compact
                  onClick={() =>
                    csv(f.key === 'asset' ? 'Purchase terms' : f.title, [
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
