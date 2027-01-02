import { session } from '../../services/storage/preferences.ts'
import { useState, type ReactNode } from 'react'
import { ArrowUpRight, BriefcaseBusiness, Fuel, MapPin, Plus } from 'lucide-react'
import { day, get, stats, status, stock, type Project } from '../../domain'
import {
  useApp,
  Heading,
  Input,
  Field,
  Select,
  Table,
  SearchBox,
  Metrics,
  cash,
  num,
  pct,
  Export,
  csv,
  hit,
} from '../../components/ui'
import {
  phases,
  phase,
  grades,
  plan,
  storage,
  saveProfile,
  saveStorage,
  addMilestone,
  fuelTrend,
} from '../../enterprise/projectConfig'
import { TransferRules } from '../stores'
import { budget } from '../../enterprise/finance'
import { features } from '../../enterprise/registry'
import { post } from '../../enterprise/workflow'
import { records, actors } from '../../enterprise/access'
import '../../enterprise/company.css'
const litres = (n: number) => num(n) + ' L'
const tabs = [
  'Overview',
  'Project profile',
  'Fuel storage',
  'Plant & stores',
  'Transfers',
  'Team',
  'Budget',
  'Milestones',
  'History',
]
type Fields = Record<string, string>
function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card cpBox">
      <h2>{title}</h2>
      {children}
    </section>
  )
}
function Meter({ level, cap, low = false }: { level: number; cap: number; low?: boolean }) {
  return (
    <div
      className={'cpMeter' + (low ? ' cpLow' : '')}
      role="meter"
      aria-label="Fill"
      aria-valuemin={0}
      aria-valuemax={cap}
      aria-valuenow={level}
    >
      <i style={{ width: Math.min(100, (100 * level) / cap) + '%' }} />
    </div>
  )
}
function Details({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="cpFacts">
      {items.map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value || '—'}</dd>
        </div>
      ))}
    </dl>
  )
}
function Options({
  label,
  name,
  values,
  initial,
}: {
  label: string
  name: string
  values: string[]
  initial?: string
}) {
  return (
    <Field label={label}>
      <Select label={label} name={name} defaultValue={initial}>
        {values.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </Select>
    </Field>
  )
}
function Editor({
  onSave,
  button,
  children,
}: {
  onSave: (v: Fields) => Promise<boolean>
  button: string
  children: ReactNode
}) {
  return (
    <form
      className="cpGrid"
      onSubmit={async (e) => {
        e.preventDefault()
        const el = e.currentTarget,
          s = Object.fromEntries(Array.from(new FormData(el), ([k, v]) => [k, String(v).trim()]))
        if (
          (await onSave(s)) &&
          ['Add milestone', 'Add tank', 'Post receipt', 'Save budget revision'].includes(button)
        )
          el.reset()
      }}
    >
      {children}
      <div className="cpWide">
        <button className="primary">{button}</button>
      </div>
    </form>
  )
}
export function ProjectDirectory() {
  const { db, go, open } = useApp()
  const [q, search] = useState(''),
    [filter, set] = useState(''),
    [low, show] = useState(false)
  const rows = db.projects
    .map((p) => ({ p, ...storage(db, p), count: db.vehicles.filter((v) => v.project === p.id).length }))
    .filter(
      ({ p, tanks }) =>
        (!filter || phase(p) === filter) &&
        (!low || tanks.some((t) => t.low)) &&
        hit(
          q,
          p.name,
          p.site,
          p.profile?.code || '',
          p.profile?.manager || '',
          p.profile?.client || '',
          p.profile?.kind || '',
        ),
    )
  return (
    <div className="company">
      <button className="link back" onClick={() => go('settings')}>
        ← Settings
      </button>
      <Heading
        title="Company projects"
        sub="Choose a site to manage its profile, fuel, resources and delivery schedule."
      >
        <Export
          onClick={() =>
            csv('Company projects', [
              [
                'Code',
                'Project',
                'Site',
                'Client',
                'Manager',
                'Phase',
                'Progress %',
                'Plant',
                'Tanks',
                'Stock L',
                'Capacity L',
                'Free L',
              ],
              ...rows.map(({ p, count, tanks, level, cap, free }) => [
                p.profile?.code,
                p.name,
                p.site,
                p.profile?.client,
                p.profile?.manager,
                phase(p),
                p.profile?.progress,
                count,
                tanks.length,
                level,
                cap,
                free,
              ]),
            ])
          }
        />
        <button className="primary" onClick={() => open('project')}>
          <Plus />
          New project
        </button>
      </Heading>
      <Metrics
        items={[
          ['Projects shown', rows.length],
          ['Allocated assets', rows.reduce((n, r) => n + r.count, 0)],
          ['Fuel stored', litres(rows.reduce((n, r) => n + r.level, 0))],
          ['Total capacity', litres(rows.reduce((n, r) => n + r.cap, 0))],
        ]}
      />
      <div className="cpActions">
        <SearchBox hint="Project, code, client, site or manager" q={q} set={search} />
        <Select label="Project phase filter" value={filter} onChange={(e) => set(e.target.value)}>
          <option value="">All phases</option>
          {phases.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </Select>
        <label>
          <input type="checkbox" checked={low} onChange={(e) => show(e.target.checked)} /> Low fuel only
        </label>
      </div>
      <div className="cpCards">
        {rows.map(({ p, count, tanks, level, cap, free }) => {
          const warnings = tanks.filter((t) => t.low).length
          return (
            <button className="card cpCard" key={p.id} onClick={() => go('settings', 'project~' + p.id)}>
              <span className="cpLine">
                <span className="cpCode">{p.profile?.code || p.profile?.kind || 'Company project'}</span>
                <span className="cpStage">{phase(p)}</span>
              </span>
              <strong>{p.name}</strong>
              <span>
                <MapPin size={15} /> {p.site}
              </span>
              <span>
                {p.profile?.manager || 'Manager unassigned'} · {count} assets
              </span>
              <span className="cpLine">
                <b>
                  <Fuel size={16} /> {litres(level)} / {litres(cap)}
                </b>
                <b>{Math.round((100 * level) / cap)}%</b>
              </span>
              <Meter level={level} cap={cap} low={!!warnings} />
              <span>
                {tanks.length} tank{tanks.length === 1 ? '' : 's'} · {litres(free)} free{' '}
                {warnings > 0 && <em> · {warnings} low</em>}
              </span>
              <span className="cpLine">
                <span>{p.profile ? p.profile.progress + '% complete' : 'Set up profile'}</span>
                <ArrowUpRight size={19} />
              </span>
            </button>
          )
        })}
      </div>
      {!rows.length && <p>No matching projects. Clear the filters or create a project.</p>}
    </div>
  )
}
function Profile({ p, done }: { p: Project; done: () => void }) {
  const { save } = useApp(),
    a = p.profile
  const fields = [
    ['client', 'Client'],
    ['contract', 'Contract reference'],
    ['costCenter', 'Cost centre'],
    ['manager', 'Project manager'],
    ['supervisor', 'Site supervisor'],
    ['contact', 'Contact phone', 'tel'],
    ['email', 'Contact email', 'email'],
    ['address', 'Site address'],
    ['emergency', 'Emergency contact'],
    ['lat', 'Latitude'],
    ['lng', 'Longitude'],
    ['start', 'Start date', 'date'],
    ['finish', 'Planned finish', 'date'],
    ['shiftStart', 'Shift starts', 'time'],
    ['shiftEnd', 'Shift ends', 'time'],
  ]
  return (
    <Panel title="Identity, schedule and operating rules">
      <p className="muted">
        Only active sites can start runs. Planning allows allocation. On hold and completed sites stop
        new allocations. Existing runs can still end. Dates and shifts are planning information.
      </p>
      <Editor
        button="Save project profile"
        onSave={async (s) => {
          const ok = await save((d) => saveProfile(d, p.id, s), 'Project profile saved')
          if (ok) done()
          return ok
        }}
      >
        <Input name="code" label="Project code" maxLength={32} defaultValue={a?.code} />
        <Input name="name" label="Project name" defaultValue={p.name} />
        <Input name="site" label="Location" defaultValue={p.site} />
        <Options
          name="kind"
          label="Project type"
          initial={a?.kind || 'Other'}
          values={[
            'Road construction',
            'Building',
            'Bridge',
            'Earthworks',
            'Quarry',
            'Asphalt plant',
            'Concrete plant',
            'Workshop',
            'Logistics',
            'Infrastructure',
            'Other',
          ]}
        />
        <Options name="phase" label="Phase" initial={phase(p)} values={phases} />
        <Options
          name="priority"
          label="Priority"
          initial={a?.priority || 'Normal'}
          values={['Low', 'Normal', 'High', 'Critical']}
        />
        {fields.map(([name, label, type]) => (
          <Input
            key={name}
            required={false}
            name={name}
            label={label}
            type={type || 'text'}
            defaultValue={String(a?.[name as keyof typeof a] ?? '')}
          />
        ))}
        <Input
          name="progress"
          type="number"
          label="Progress (%)"
          max={100}
          defaultValue={a?.progress || 0}
        />
        <Input
          name="value"
          type="number"
          label="Contract value (LKR)"
          max={1e13}
          defaultValue={a?.value || 0}
        />
        <Input
          name="maxPlant"
          type="number"
          step={1}
          label="Asset limit (0 for unlimited)"
          defaultValue={a?.maxPlant || 0}
        />
        <label>
          <input type="checkbox" name="hire" defaultChecked={a?.hire ?? true} /> Allow new hired plant
          allocations
        </label>
        <label className="cpWide">
          Scope & site instructions
          <textarea name="scope" rows={3} maxLength={1200} defaultValue={a?.scope} />
        </label>
      </Editor>
    </Panel>
  )
}
export function StorageWorkspace({ id, task }: { id: string; task: string }) {
  const { db, go } = useApp()
  const p = db.projects.find((x) => x.id === id)
  const choose = (site: string) => go('fuel', 'storage~' + site + (task ? '~' + task : ''))

  return (
    <div className="company">
      <Heading
        title="Fuel storage"
        sub={
          task === 'tank'
            ? 'Select a project and add a tank under Additional fuel storage.'
            : task === 'receipt'
              ? 'Select a project, then receive a delivery under the destination tank.'
              : 'Select a project to manage its main tank, additional tanks and deliveries.'
        }
      >
        {p && (
          <button className="outline" onClick={() => go('settings', 'project~' + p.id)}>
            Back to project
          </button>
        )}
      </Heading>
      <section className="card block">
        <Field label="Storage project">
          <Select label="Storage project" value={p?.id || ''} onChange={(e) => choose(e.target.value)}>
            <option value="">Select project</option>
            {db.projects.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </Select>
        </Field>
      </section>
      {p ? (
        <FuelStorage key={p.id} p={p} task={task} />
      ) : (
        <div className="cpCards">
          {db.projects.map((x) => {
            const s = storage(db, x)
            return (
              <button className="card cpCard" key={x.id} onClick={() => choose(x.id)}>
                <strong>{x.name}</strong>
                <span>
                  {s.tanks.length} tanks · {litres(s.level)} / {litres(s.cap)}
                </span>
                <Meter level={s.level} cap={s.cap} />
              </button>
            )
          })}
          {!db.projects.length && (
            <button className="outline" onClick={() => go('projects')}>
              Create a project first
            </button>
          )}
        </div>
      )}
    </div>
  )
}
function FuelStorage({ p, task }: { p: Project; task: string }) {
  const { db, save, open, actor } = useApp(),
    cfg = plan(p),
    s = storage(db, p),
    trend = fuelTrend(db, p)
  const postEntry = (kind: string, v: Fields) =>
    save(
      (d) => {
        post(d, features.find((x) => x.key === kind)!, { ...v, project: p.id }, actor)
      },
      kind === 'tank' ? 'Tank added' : 'Receipt posted',
    )
  return (
    <>
      <Metrics
        items={[
          ['Stored · all grades', litres(s.level)],
          ['Capacity', litres(s.cap)],
          ['Free space', litres(s.free)],
          ['Low tanks', s.tanks.filter((t) => t.low).length],
        ]}
      />
      <div className="cpCards">
        {s.tanks.map((t) => (
          <section className="card cpBox" key={t.id}>
            <span className="cpLine">
              <b>{t.name}</b>
              <span>{t.grade}</span>
            </span>
            <h2>
              {litres(t.level)} / {litres(t.cap)}
            </h2>
            <Meter level={t.level} cap={t.cap} low={t.low} />
            <p>
              {litres(t.free)} free · {Math.round((100 * t.level) / t.cap)}% full
            </p>
            <p>
              {t.low && <em>Low stock · </em>}
              {litres(t.order)} to {cfg.target}% target
            </p>
            {!t.id ? (
              <>
                <p>
                  Main tank · {litres(trend.rate)}/day over 30 days ·{' '}
                  {trend.days === null ? 'No issue history' : trend.days + ' days left'}
                </p>
                <div className="cpActions">
                  <button className="primary" onClick={() => open('refill', p.id)}>
                    Refill tank
                  </button>
                  <button className="outline" onClick={() => open('issueFuel', p.id)}>
                    Record fuel
                  </button>
                </div>
              </>
            ) : (
              <>
                <details>
                  <summary>Manage tank</summary>
                  <Editor
                    button="Save tank"
                    onSave={(v) =>
                      save((d) => {
                        const x = get(records(d, 'tank'), t.id)
                        if (+v.capacity < +x.level || +v.capacity <= 0)
                          throw Error('Capacity is below stock.')
                        if (
                          !v.name ||
                          v.name.toLowerCase() === cfg.name.toLowerCase() ||
                          records(d, 'tank').some(
                            (y) =>
                              y.project === p.id &&
                              y.id !== x.id &&
                              y.name.toLowerCase() === v.name.toLowerCase(),
                          )
                        )
                          throw Error('Choose a unique name.')
                        x.name = v.name
                        x.capacity = v.capacity
                      }, 'Tank updated')
                    }
                  >
                    <Input name="name" label="Tank name" defaultValue={t.name} />
                    <Input
                      name="capacity"
                      type="number"
                      min={t.level || 0.01}
                      label="Tank capacity (L)"
                      defaultValue={t.cap}
                    />
                  </Editor>
                </details>
                <details open={task === 'receipt' && s.tanks.length === 2}>
                  <summary>Receive delivery</summary>
                  <Editor
                    button="Post receipt"
                    onSave={(v) => postEntry('receipt', { ...v, tank: t.id })}
                  >
                    <Input name="ref" label="Waybill reference" />
                    <Input name="expected" type="number" min=".01" label="Expected litres" />
                    <Input name="actual" type="number" min=".01" max={t.free} label="Received litres" />
                    <Input name="price" type="number" min=".01" label="LKR per litre" />
                    <Input name="receivedBy" label="Received by" />
                  </Editor>
                </details>
              </>
            )}
          </section>
        ))}
      </div>
      <Panel title="Main tank & site refill policy">
        <p className="muted">
          Thresholds apply to each tank separately. Use deliveries and issues to change stock. Grade
          changes require an empty tank once specified.
        </p>
        <Editor
          button="Save storage settings"
          onSave={(v) => save((d) => saveStorage(d, p.id, v), 'Storage settings saved')}
        >
          <Input name="name" label="Main tank name" defaultValue={cfg.name} />
          <Options name="grade" label="Main fuel grade" values={grades} initial={cfg.grade} />
          <Input
            name="cap"
            type="number"
            label="Main capacity (L)"
            min={p.level || 0.01}
            defaultValue={p.cap}
          />
          <Input
            name="low"
            type="number"
            min=".01"
            max="99.99"
            label="Low stock below (%)"
            defaultValue={cfg.low}
          />
          <Input
            name="target"
            type="number"
            min=".01"
            max="100"
            label="Refill target (%)"
            defaultValue={cfg.target}
          />
          <Input name="keeper" required={false} label="Fuel custodian" defaultValue={cfg.keeper} />
          <Input name="supplier" required={false} label="Fuel supplier" defaultValue={cfg.supplier} />
          <Input
            name="inspection"
            required={false}
            type="date"
            label="Next inspection"
            defaultValue={cfg.inspection}
          />
        </Editor>
      </Panel>
      <Panel title="Additional fuel storage">
        <details open={task === 'tank'}>
          <summary>Add another tank</summary>
          <Editor button="Add tank" onSave={(v) => postEntry('tank', v)}>
            <Input name="name" label="Additional tank name" />
            <Options name="grade" label="Grade" values={grades.slice(1)} />
            <Input type="number" name="capacity" min=".01" label="Capacity (L)" />
            <Input type="number" name="level" label="Opening stock (L)" defaultValue="0" />
            <Input type="number" name="price" min=".01" label="Opening LKR per litre" />
          </Editor>
        </details>
      </Panel>
      <Panel title="Recent fuel activity">
        <Table
          heads={['Date', 'Movement', 'Asset', 'Litres', 'LKR/L']}
          list={db.fuel.filter((f) => f.project === p.id && !f.void).slice(0, 20)}
          row={(f) => (
            <tr key={f.id}>
              <td>{f.day}</td>
              <td>{f.voucher ? 'Voucher' : f.source}</td>
              <td>{get(db.vehicles, f.vehicle)?.assetLabel || '—'}</td>
              <td>{num(f.qty)}</td>
              <td>{num(f.price)}</td>
            </tr>
          )}
        />
      </Panel>
    </>
  )
}
export function ProjectSettings({ id }: { id: string }) {
  const { db, go, open, actor, save } = useApp()
  const [tab, set] = useState('Overview')
  const p = get(db.projects, id)
  if (!p) return <ProjectDirectory />
  const a = p.profile,
    s = storage(db, p),
    cfg = plan(p),
    money = budget(db, id),
    k = stats(db, { project: id }),
    assets = db.vehicles.filter((v) => v.project === id),
    stores = db.stores.filter((x) => x.project === id),
    tasks = p.milestones || [],
    runs = db.runs.filter((r) => r.project === id),
    team = actors(db),
    history = db.office?.log.filter((x) => x.resource === 'projects/' + id) || []
  const due = tasks.filter((m) => !m.done && m.due < day())
  const openJobs = db.jobs.filter((j) => j.project === id && !j.done)
  const warn = s.tanks.filter((t) => t.low)
  const board = () => {
    session.setItem('board-project', id)
    go('boards', 'Project')
  }
  return (
    <div className="company">
      <button className="link back" onClick={() => go('settings', 'projects')}>
        ← Company projects
      </button>
      <Heading title={p.name} sub={[a?.code, p.site, phase(p), a?.kind].filter(Boolean).join(' · ')}>
        <button className="outline" onClick={board}>
          Project dashboard ↗
        </button>
        <button className="primary" onClick={() => set('Project profile')}>
          Edit profile
        </button>
      </Heading>
      <nav className="cpTabs" aria-label="Project options">
        {tabs.map((t) => (
          <button
            key={t}
            aria-pressed={tab === t}
            onClick={() => (t === 'Fuel storage' ? go('fuel', 'storage~' + id) : set(t))}
          >
            {t}
          </button>
        ))}
      </nav>
      {tab === 'Overview' && (
        <>
          <Metrics
            items={[
              ['Allocated assets', assets.length],
              ['Net profit', cash(k.profit)],
              ['Project ROI', pct(k.roi)],
              ['Fuel in storage', litres(s.level)],
              ['Tank capacity', litres(s.cap)],
              ['Budget left', money.allocated ? cash(money.available) : 'Not set'],
            ]}
          />
          <div className="cpSplit">
            <Panel title="Project summary">
              <Details
                items={[
                  ['Client', a?.client],
                  ['Project manager', a?.manager],
                  ['Supervisor', a?.supervisor],
                  ['Contract', a?.contract],
                  ['Priority', a?.priority],
                  ['Location', a?.address || p.site],
                  ['Start', a?.start],
                  ['Planned finish', a?.finish],
                ]}
              />
              <b>{a ? a.progress + '% complete' : 'Progress not recorded'}</b>
              <Meter level={a?.progress || 0} cap={100} />
              <p>{a?.scope || 'Edit the profile to add project scope and site instructions.'}</p>
              {a?.finish && a.finish < day() && phase(p) !== 'Completed' && (
                <em>Planned finish has passed</em>
              )}
            </Panel>
            <Panel title="Fuel storage">
              {s.tanks.map((t) => (
                <div className="cpTank" key={t.id}>
                  <span className="cpLine">
                    <b>
                      {t.name} · {t.grade}
                    </b>
                    <span>
                      {litres(t.level)} / {litres(t.cap)}
                    </span>
                  </span>
                  <Meter level={t.level} cap={t.cap} low={t.low} />
                </div>
              ))}
              <p>
                {litres(s.free)} free · {litres(fuelTrend(db, p).issued)} issued from all sources in 30
                days
              </p>
              {warn.length > 0 && (
                <p>
                  <em>
                    {warn.length} below {cfg.low}% · {litres(warn.reduce((a, t) => a + t.order, 0))} to
                    refill low tanks to target
                  </em>
                </p>
              )}
              {cfg.inspection && (
                <p>
                  Inspection {cfg.inspection <= day() ? 'due' : 'scheduled'} · {cfg.inspection}
                </p>
              )}
              <button className="link" onClick={() => go('fuel', 'storage~' + id)}>
                Manage storage →
              </button>
            </Panel>
          </div>
          <Panel title="Operations · all time">
            <Details
              items={[
                ['Running now', String(runs.filter((x) => x.state === 'Running').length)],
                ['Pending approvals', String(runs.filter((x) => x.state === 'Pending').length)],
                ['Approved distance', num(k.km) + ' km'],
                ['Approved hours', num(k.hr) + ' hr'],
                ['Open repairs', String(openJobs.length)],
                ['Stores', String(stores.length)],
                ['Overdue milestones', String(due.length)],
                ['Operating ROI', pct(k.roi)],
              ]}
            />
          </Panel>
        </>
      )}
      {tab === 'Project profile' && <Profile p={p} done={() => set('Overview')} />}

      {tab === 'Plant & stores' && (
        <>
          <Panel title="Allocated plant">
            <div className="cpActions">
              <button className="primary" onClick={() => open('assign', '', id)}>
                Allocate plant
              </button>
              <button className="outline" onClick={() => go('plants')}>
                Master Plant Register
              </button>
            </div>
            <Table
              heads={['Plant', 'Model', 'Ownership', 'Status', 'Reading', '']}
              list={assets}
              row={(v) => (
                <tr key={v.id}>
                  <td>
                    <button className="link" onClick={() => go('vehicles', v.id)}>
                      {v.assetLabel}
                    </button>
                  </td>
                  <td>{v.model}</td>
                  <td>{get(db.owners, v.owner)?.name || 'Company'}</td>
                  <td>{status(db, v)}</td>
                  <td>
                    {num(v.meter)} {v.unit}
                  </td>
                  <td>
                    <button className="link" onClick={() => open('assign', v.id)}>
                      Reassign
                    </button>
                  </td>
                </tr>
              )}
            />
          </Panel>
          <Panel title="Site stores">
            <button className="outline" onClick={() => open('store', '', id)}>
              Add store
            </button>
            <Table
              heads={['Store', 'Location', 'Keeper', 'At or below minimum', '']}
              list={stores}
              row={(x) => (
                <tr key={x.id}>
                  <td>{x.name}</td>
                  <td>{x.site}</td>
                  <td>{x.keeper}</td>
                  <td>{db.parts.filter((y) => stock(db, y.id, x.id) <= y.min).length}</td>
                  <td>
                    <button className="link" onClick={() => open('store', x.id)}>
                      Edit store
                    </button>
                  </td>
                </tr>
              )}
            />
          </Panel>
          <Panel title="Open maintenance">
            <Table
              heads={['Plant', 'Work', 'Due', 'Status']}
              list={openJobs}
              row={(j) => (
                <tr key={j.id}>
                  <td>{get(db.vehicles, j.vehicle)?.assetLabel}</td>
                  <td>{j.title}</td>
                  <td>{j.due}</td>
                  <td>{j.status}</td>
                </tr>
              )}
            />
          </Panel>
        </>
      )}
      {tab === 'Transfers' && <TransferRules p={p} />}
      {tab === 'Team' && (
        <>
          <Panel title="Site contacts">
            <Details
              items={[
                ['Manager', a?.manager],
                ['Supervisor', a?.supervisor],
                ['Contact', a?.contact],
                ['Email', a?.email],
                ['Emergency', a?.emergency],
                ['Fuel custodian', cfg.keeper],
                ['Shift', a?.shiftStart && a.shiftStart + ' – ' + a.shiftEnd],
                ['Coordinates', a?.lat && a.lat + ', ' + a.lng],
              ]}
            />
          </Panel>
          <Panel title="Project access">
            <p>
              Profile contacts do not grant access. The accounts below are scoped specifically to this
              site.
            </p>
            <button className="outline" onClick={() => go('access')}>
              Manage accounts
            </button>
            <Table
              list={team.filter((x) => x.project === id)}
              heads={['Account', 'Role']}
              row={(x) => (
                <tr key={x.id}>
                  <td>{x.name}</td>
                  <td>{x.role}</td>
                </tr>
              )}
            />
          </Panel>
          <Panel title="Drivers with running charts">
            <Table
              heads={['Driver', 'Phone', 'Charts']}
              list={db.drivers.filter((x) => runs.some((r) => r.driver === x.id))}
              row={(x) => (
                <tr key={x.id}>
                  <td>{x.name}</td>
                  <td>{x.phone}</td>
                  <td>{runs.filter((r) => r.driver === x.id).length}</td>
                </tr>
              )}
            />
          </Panel>
        </>
      )}
      {tab === 'Budget' && (
        <>
          <Metrics
            items={[
              ['Current plan', cash(money.allocated)],
              ['Spent', cash(money.spent)],
              ['Committed', cash(money.committed)],
              ['Available', cash(money.available)],
            ]}
          />
          <Panel title="Project finances">
            <Details
              items={[
                ['Contract value', a && cash(a.value)],
                ['Cost centre', a?.costCenter],
                ['Run revenue', cash(k.revenue)],
                ['Fuel cost', cash(k.fuel)],
                ['Net hire', cash(k.payable)],
                ['Maintenance', cash(k.service)],
                ['Parts', cash(k.parts)],
                ['Operating profit', cash(k.profit)],
              ]}
            />
            <p>
              Spent includes site expenses and allocations. Each new plan replaces the previous budget
              total and keeps the revision history.
            </p>
            <Editor
              button="Save budget revision"
              onSave={(v) =>
                save((d) => {
                  post(d, features.find((x) => x.key === 'budget')!, { ...v, project: id }, actor)
                }, 'Budget saved')
              }
            >
              <Input label="Revised total (LKR)" name="budget" type="number" min=".01" max={1e10} />
              <Input name="revision" label="Revision reason" />
            </Editor>
            <Table
              heads={['Date', 'Budget', 'Reason']}
              list={records(db, 'budget').filter((x) => x.project === id)}
              row={(x) => (
                <tr key={x.id}>
                  <td>{x.date}</td>
                  <td>{cash(+x.budget)}</td>
                  <td>{x.revision}</td>
                </tr>
              )}
            />
          </Panel>
        </>
      )}
      {tab === 'Milestones' && (
        <Panel title="Milestones">
          {phase(p) !== 'Completed' && (
            <Editor
              button="Add milestone"
              onSave={(v) => save((d) => addMilestone(get(d.projects, id), v), 'Milestone added')}
            >
              <Input name="title" label="Milestone" />
              <Input name="owner" label="Responsible person" />
              <Input name="due" label="Due date" type="date" />
            </Editor>
          )}
          <Table
            heads={['Milestone', 'Responsible', 'Due', 'Status', '']}
            list={tasks}
            row={(m) => (
              <tr key={m.id}>
                <td>{m.title}</td>
                <td>{m.owner}</td>
                <td>{m.due}</td>
                <td>{m.done ? 'Done · ' + m.done : m.due < day() ? 'Overdue' : 'Open'}</td>
                <td>
                  {phase(p) !== 'Completed' && (
                    <button
                      className="link"
                      onClick={() =>
                        save((d) => {
                          get(get(d.projects, id).milestones!, m.id).done = m.done ? '' : day()
                        }, 'Milestone updated')
                      }
                    >
                      {m.done ? 'Reopen' : 'Complete'}
                    </button>
                  )}
                </td>
              </tr>
            )}
          />
        </Panel>
      )}
      {tab === 'History' && (
        <Panel title="Project record changes">
          <p>
            Profile, milestone and main tank changes. Additional tank and financial entries are recorded
            in their own ledgers.
          </p>
          <Table
            heads={['Time (Sri Lanka)', 'User', 'Action']}
            list={history}
            row={(x) => (
              <tr key={x.id}>
                <td>{new Date(x.at).toLocaleString('en-GB', { timeZone: 'Asia/Colombo' })}</td>
                <td>{get(team, x.by)?.name || x.by}</td>
                <td>{x.action}</td>
              </tr>
            )}
          />
        </Panel>
      )}
    </div>
  )
}
export function ProjectShortcut() {
  const { db, go } = useApp()
  return (
    <button className="card cpShortcut" onClick={() => go('settings', 'projects')}>
      <BriefcaseBusiness />
      <span>
        <strong>Company projects</strong>
        <small>{db.projects.length} sites · Profiles, plant, fuel storage, budgets and milestones</small>
      </span>
      <ArrowUpRight />
    </button>
  )
}
