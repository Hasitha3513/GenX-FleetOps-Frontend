import { ModelFields, none } from './enterprise/Models'
import { resolveModel } from './enterprise/makes'
import { Cascade, selection, matches } from './enterprise/Categories'
import { available } from './enterprise/catalog'
import { nextPlant, register } from './enterprise/plants'
import { useState } from 'react'
import { Plus, QrCode, Pencil, ScanLine, MapPin, Truck, BriefcaseBusiness } from 'lucide-react'
import {
  useApp,
  Heading,
  CardHead,
  Table,
  VehicleName,
  Options,
  Select,
  Field,
  Input,
  Form,
  Pill,
  SearchBox,
  hit,
  Metrics,
  cash,
  num,
  Machine,
  pct,
  Export,
  csv,
} from './ui'
import {
  uid,
  allocate,
  status,
  active,
  get,
  stats,
  day,
  stamp,
  nice,
  amount,
  setCapacity,
  type Vehicle,
} from './domain'
import { Performance, PeriodSelect } from './charts'
import { RunTable } from './running'

export function Fleet({ arg }: { arg: string }) {
  const { db, go, open } = useApp(),
    [q, set] = useState(''),
    [filter, setFilter] = useState(arg.split('~')[0] || ''),
    [project, setProject] = useState(arg.split('~')[1] || ''),
    [owner, setOwner] = useState('')
  const list = db.vehicles.filter(
    (v) =>
      hit(q, v.assetLabel!, v.model) &&
      (!filter || status(db, v) === filter) &&
      (!project || v.project === project) &&
      (!owner || (owner === 'hired' ? v.owner : !v.owner)),
  )
  return (
    <>
      <Heading title="Vehicles" sub={list.length + ' vehicles'}>
        <button className="primary" onClick={() => go('plants')}>
          <Plus />
          Master Plant
        </button>
      </Heading>
      <div className="card">
        <div className="tools">
          <SearchBox q={q} set={set} hint="Plate or model" />
          <Select label="Current project" value={project} onChange={(e) => setProject(e.target.value)}>
            <option value="">All projects</option>
            <Options rows={db.projects} />
          </Select>
          <Select label="Status" value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">All statuses</option>
            {['Running', 'Available', 'Maintenance', 'Unassigned'].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </Select>
          <Select label="Ownership" value={owner} onChange={(e) => setOwner(e.target.value)}>
            <option value="">All vehicles</option>
            <option value="hired">Hired</option>
            <option value="company">Company</option>
          </Select>
        </div>
        <Table
          list={list}
          heads={['Vehicle', 'Status', 'Driver', 'Current project', 'Owner', 'Meter', '']}
          row={(v) => (
            <tr key={v.id}>
              <td>
                <VehicleName id={v.id} />
              </td>
              <td>
                <Pill s={status(db, v)} />
              </td>
              <td>{get(db.drivers, active(db, v.id)?.driver || '')?.name || '—'}</td>
              <td>
                <button className="link" onClick={() => open('assign', v.id)}>
                  {get(db.projects, v.project)?.name || 'Allocate'}
                </button>
              </td>
              <td>
                {v.owner ? (
                  <button className="link" onClick={() => go('suppliers', v.owner)}>
                    {get(db.owners, v.owner).name}
                  </button>
                ) : (
                  'Company'
                )}
              </td>
              <td>
                {num(v.meter)} {v.unit}
              </td>
              <td>
                <button
                  className="icon"
                  aria-label={'Vehicle QR ' + v.assetLabel!}
                  onClick={() => open('code', v.id, 'vehicle')}
                >
                  <QrCode />
                </button>
              </td>
            </tr>
          )}
        />
      </div>
    </>
  )
}
export function VehicleDetail({ v }: { v: Vehicle }) {
  const { db, go, open } = useApp(),
    [period, setPeriod] = useState<'12' | '6' | '30' | 'month'>('12')
  const r = active(db, v.id)
  return (
    <>
      <button className="link back" onClick={() => go('vehicles')}>
        All vehicles
      </button>
      <Heading title={v.assetLabel!} sub={v.model}>
        <PeriodSelect period={period} set={setPeriod} />
        <button className="outline" onClick={() => open('vehicle', v.id)}>
          <Pencil />
          Edit
        </button>
        <button className="outline" onClick={() => open('code', v.id, 'vehicle')}>
          <QrCode />
          Vehicle QR
        </button>
        <button className="primary" onClick={() => open('run', v.id)}>
          <ScanLine />
          {r ? 'End run' : 'Start run'}
        </button>
      </Heading>
      <div className="card profile">
        <Machine v={v} />
        <div>
          <Pill s={status(db, v)} />
          <small>{r ? get(db.drivers, r.driver).name + ' • ' + stamp(r.start) : 'No active run'}</small>
        </div>
        <div>
          Reading
          <b>
            {num(v.meter)} {v.unit}
          </b>
        </div>
        <div>
          Project
          <button className="link" onClick={() => open('assign', v.id)}>
            {get(db.projects, v.project)?.name || 'Allocate'}
          </button>
        </div>
        <div>
          Owner
          {v.owner ? (
            <button className="link" onClick={() => go('suppliers', v.owner)}>
              {get(db.owners, v.owner).name}
            </button>
          ) : (
            <b>Company</b>
          )}
        </div>
        <div>
          Rate per {v.unit}
          <b>{cash(v.charge)}</b>
        </div>
      </div>
      <Performance vehicle={v} period={period} />
      <div className="card">
        <CardHead title="Running history">
          <button className="link" onClick={() => go('runs', v.id)}>
            Running charts
          </button>
        </CardHead>
        <RunTable runs={db.runs.filter((r) => r.vehicle === v.id)} limit={5} />
      </div>
      <div className="card">
        <CardHead title="Maintenance history">
          <button className="outline" onClick={() => open('job', v.id)}>
            <Plus />
            Schedule
          </button>
        </CardHead>
        <Table
          heads={['Work', 'Due date', 'Status', 'Cost']}
          list={db.jobs.filter((j) => j.vehicle === v.id)}
          row={(j) => (
            <tr key={j.id}>
              <td>{j.title}</td>
              <td>{nice(j.due)}</td>
              <td>
                <Pill s={j.status} />
              </td>
              <td>{j.done ? cash(j.cost) : '—'}</td>
            </tr>
          )}
          limit={4}
        />
      </div>
    </>
  )
}
export function VehicleForm({ id }: { id?: string }) {
  const { db, save } = useApp(),
    v = get(db.vehicles, id || '')
  const [choice, pick] = useState({ brand: v?.brandId || '', model: v?.modelId || '' })
  const [serial, setSerial] = useState(v?.plate || '')
  const [type, choose] = useState(v?.typeId || '')
  const [branch, change] = useState(
    selection(
      db,
      db.plantTypes!.find((t) => t.id === v?.typeId),
    ),
  )
  const current = db.plantTypes!.find((x) => x.id === type)
  const candidate = !v && current ? nextPlant(db, current, serial) : null
  const [owner, setOwner] = useState(v?.owner || ''),
    [unit, setUnit] = useState(v?.unit || 'KM')
  return (
    <Form
      title={v ? 'Edit ' + v.plantNo : 'Register asset'}
      button={v ? 'Save asset' : 'Register asset'}
      submit={(s) =>
        save((d) => {
          if (!current) throw Error('Choose a category, family and plant type.')
          const plate = s.plate.toUpperCase()
          if (
            d.vehicles.some(
              (x) => x.id !== id && x.plate.replace(/[ -]/g, '') === plate.replace(/[ -]/g, ''),
            )
          )
            throw Error('Registration already in use.')
          const base = {
            plate,
            ...(v && !v.modelId && !choice.brand
              ? { model: v.model }
              : resolveModel(d, type, choice.brand, choice.model, !!v && v.modelId === choice.model)),
            variant: s.variant,
            modelYear: s.modelYear,
            img: current!.img,
            charge: +s.charge,
            hire: owner ? +s.hire : 0,
            owner,
            unit,
          }
          if (v) {
            allocate(d, v.id, s.project)
            Object.assign(get(d.vehicles, v.id), base)
          } else
            register(d, type, {
              ...base,
              meter: +s.meter,
              unit: current!.group === 'Tool' ? 'HR' : (unit as Vehicle['unit']),
            })
        }, 'Vehicle saved')
      }
    >
      <Input
        label="Registration or serial"
        name="plate"
        value={serial}
        onChange={(e) => setSerial(e.target.value)}
        placeholder="WP CAB-1234"
        maxLength={24}
      />

      <Cascade
        value={branch}
        onChange={(x) => {
          change(x)
          pick(none)
          choose('')
        }}
        deep={!v}
        active={!v}
        required
        locked={!!v}
      />
      <Field label="Plant type">
        <Select
          label="Plant type"
          required
          disabled={
            !!v || !branch.family || (db.levels![branch.family] || []).some((_, i) => !branch.steps?.[i])
          }
          value={type}
          onChange={(e) => {
            choose(e.target.value)
            pick(none)
            setUnit(branch.group === 'Vehicle' ? 'KM' : 'HR')
          }}
        >
          <option value="">Select type</option>
          {db
            .plantTypes!.filter(
              (t) => v?.typeId === t.id || (available(db, t) && matches(db, t, branch)),
            )
            .map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
        </Select>
      </Field>
      <ModelFields type={type} asset={v} value={choice} change={pick} />
      <Input
        name="variant"
        label="Variant / trim (optional)"
        required={false}
        defaultValue={v?.variant}
      />
      <Input
        name="modelYear"
        label="Model year (optional)"
        type="number"
        step="1"
        min="1800"
        max={new Date().getFullYear() + 2}
        required={false}
        defaultValue={v?.modelYear}
      />
      <div className="info" role="status">
        Plant no.{' '}
        <b>{v?.plantNo || (current ? candidate?.number || 'Sequence exhausted' : 'Choose a type')}</b>
        {candidate && current && candidate.sequence > current.next && (
          <small>
            {' '}
            · Skipped {candidate.sequence - current.next} reserved numbers across the register.
          </small>
        )}
      </div>
      {v && (
        <Field label="Project">
          <Select label="Vehicle project" name="project" defaultValue={v.project}>
            <option value="">Unassigned</option>
            <Options rows={db.projects} />
          </Select>
        </Field>
      )}
      <Field label="Meter unit">
        <Select
          label="Meter unit"
          disabled={!!v || current?.group === 'Tool'}
          value={current?.group === 'Tool' ? 'HR' : unit}
          onChange={(e) => setUnit(e.target.value as Vehicle['unit'])}
        >
          <option>KM</option>
          <option>HR</option>
        </Select>
      </Field>
      <Input
        label={'Meter (' + unit + ')'}
        type="number"
        name="meter"
        readOnly={!!v}
        defaultValue={v?.meter ?? 0}
      />
      <Field label="Ownership">
        <Select
          label="Hire supplier"
          disabled={!!v}
          value={owner}
          onChange={(e) => setOwner(e.target.value)}
        >
          <option value="">Company</option>
          {db.owners
            .filter((x) => !x.disabled || v?.owner === x.id)
            .map((x) => (
              <option value={x.id} key={x.id}>
                Hired • {x.name}
              </option>
            ))}
        </Select>
      </Field>
      <Input
        label={'Revenue / ' + unit + ' (Rs.)'}
        name="charge"
        type="number"
        defaultValue={v?.charge ?? 0}
        min="0"
      />
      {owner && (
        <Input
          label={'Hire / ' + unit + ' (Rs.)'}
          name="hire"
          type="number"
          defaultValue={v?.hire}
          min=".01"
        />
      )}
      <p className="full muted">
        {v
          ? 'Rates apply to future runs. End any open run before editing.'
          : 'Register a hire supplier in Suppliers before adding their vehicles.'}
      </p>
    </Form>
  )
}
export function Projects({ id }: { id: string }) {
  const { db, open, go } = useApp(),
    p = get(db.projects, id)
  if (p) {
    const list = db.vehicles.filter((v) => v.project === id),
      s = stats(db, { project: id })
    return (
      <>
        <button className="link back" onClick={() => go('projects')}>
          All projects
        </button>
        <Heading title={p.name} sub={p.site + ' • All time'}>
          <button className="outline" onClick={() => go('settings', 'project~' + id)}>
            Project settings
          </button>
          <button className="outline" onClick={() => open('project', id)}>
            <Pencil />
            Edit project
          </button>
          <button className="primary" onClick={() => open('assign', '', id)}>
            Allocate vehicle
          </button>
        </Heading>
        <Metrics
          items={[
            ['Allocated vehicles', list.length],
            ['Main fuel tank', num(p.level) + ' / ' + num(p.cap) + ' L'],
            ['Net profit', cash(s.profit)],
            ['Project ROI', pct(s.roi)],
          ]}
        />
        <div className="card">
          <CardHead title="Allocated vehicles" />
          <Table
            list={list}
            heads={['Vehicle', 'Owner', 'Status', 'Meter', '']}
            row={(v) => (
              <tr key={v.id}>
                <td>
                  <VehicleName id={v.id} />
                </td>
                <td>{get(db.owners, v.owner)?.name || 'Company'}</td>
                <td>
                  <Pill s={status(db, v)} />
                </td>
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
        </div>
      </>
    )
  }
  return (
    <>
      <Heading title="Projects">
        <button className="outline" onClick={() => go('settings', 'projects')}>
          Company projects
        </button>
        <button className="primary" onClick={() => open('project')}>
          <Plus />
          New project
        </button>
      </Heading>
      <div className="tiles">
        {db.projects.map((p) => (
          <section className="card tile" key={p.id}>
            <BriefcaseBusiness />
            <h2>{p.name}</h2>
            <p>
              <MapPin />
              {p.site}
            </p>
            <div className="details">
              <div>
                Vehicles<b>{db.vehicles.filter((v) => v.project === p.id).length}</b>
              </div>
              <div>
                Main fuel tank
                <b>
                  {num(p.level)} / {num(p.cap)} L
                </b>
              </div>
            </div>
            <div className="actions">
              <button className="link" onClick={() => go('projects', p.id)}>
                View project
              </button>
              <button className="outline" onClick={() => open('assign', '', p.id)}>
                Allocate vehicle
              </button>
            </div>
          </section>
        ))}
      </div>
      {!db.projects.length && <p>Create a project to set up its fuel tank and assign vehicles.</p>}
    </>
  )
}
export function ProjectForm({ id, directory }: { id?: string; directory?: boolean }) {
  const [newId] = useState(uid)
  const { db, save, go } = useApp(),
    p = get(db.projects, id || '')
  return (
    <Form
      title={p ? 'Edit project' : 'New project'}
      button={p ? 'Save changes' : 'Create project'}
      submit={(s) => {
        const ok = save((d) => {
          if (d.projects.some((x) => x.id !== id && x.name.toLowerCase() === s.name.toLowerCase()))
            throw Error('Project name already exists.')
          if (p) {
            const x = get(d.projects, p.id)
            setCapacity(x, +s.cap)
            x.site = s.site
            x.name = s.name
          } else d.projects.push({ id: newId, name: s.name, site: s.site, cap: +s.cap, level: 0 })
        }, 'Project saved')
        if (ok && directory) go('settings', 'project~' + newId)
      }}
    >
      <Input label="Project name" name="name" defaultValue={p?.name} />
      <Input label="Location" name="site" defaultValue={p?.site} />
      <Input
        full
        label="Fuel tank capacity (L)"
        type="number"
        name="cap"
        min={p?.level || 0.01}
        defaultValue={p?.cap}
      />
      <p className="muted full">
        {p
          ? 'Current tank balance • ' + num(p.level) + ' L'
          : 'An empty tank is created for this project. Record deliveries in Fuel management.'}
      </p>
    </Form>
  )
}
export function Assign({ id, project }: { id?: string; project?: string }) {
  const { db, save } = useApp()
  return (
    <Form
      title="Allocate vehicle"
      submit={(s) => save((d) => allocate(d, s.vehicle, s.project), 'Vehicle allocation saved')}
      button="Save allocation"
    >
      <Field label="Vehicle" full>
        <Select label="Vehicle" name="vehicle" defaultValue={id} required>
          {db.vehicles
            .filter((v) => !id || v.id === id)
            .map((v) => (
              <option key={v.id} value={v.id}>
                {v.assetLabel!} • {get(db.projects, v.project)?.name || 'Unassigned'}
              </option>
            ))}
        </Select>
      </Field>
      <Field label="Destination project" full>
        <Select
          label="Destination project"
          name="project"
          defaultValue={project || get(db.vehicles, id || '')?.project}
        >
          <option value="">Unassigned</option>
          <Options rows={db.projects} />
        </Select>
      </Field>
      <p className="muted full">
        This replaces the current allocation. Historical runs stay with their original project.
      </p>
    </Form>
  )
}
export function People({ owners, id }: { owners: boolean; id: string }) {
  const { db, go, open } = useApp(),
    key = owners ? 'owners' : 'drivers',
    list = db[key],
    p = get(list, id)
  const [month, setMonth] = useState(day().slice(0, 7))
  const staff = db.hr?.people.find((x) => x.driver === id)
  const back = () => (owners ? go('suppliers', id) : go('hr', staff?.id))
  const title = owners ? 'Supplier profile' : 'Employee profile'
  const vehicles = db.vehicles.filter((x) => x.owner === id),
    scope = { owner: id, from: month + '-01', until: month + '-31' },
    s = stats(db, scope)
  const rows = vehicles.map((v) => ({ v, ...stats(db, { ...scope, vehicle: v.id }) }))
  const runs = db.runs.filter(
    (r) => (owners ? r.owner === id : r.driver === id) && day(r.start).startsWith(month),
  )
  return (
    <>
      <button className="link back" onClick={back}>
        {title}
      </button>
      <Heading title={p.name} sub={p.phone + ' • ' + p.details}>
        <input
          aria-label="Statement month"
          type="month"
          value={month}
          onChange={(e) => e.target.value && setMonth(e.target.value)}
        />
        <button className="outline" onClick={back}>
          <Pencil />
          View profile
        </button>
        {!owners && (
          <button className="primary" onClick={() => open('code', p.id, 'driver')}>
            <QrCode />
            Driver QR
          </button>
        )}
      </Heading>
      {owners && (
        <>
          <Metrics
            items={[
              ['Hired vehicles', vehicles.length],
              ['Approved hire', cash(s.gross)],
              ['Company fuel', cash(s.deduction)],
              ['Net payable', cash(s.payable)],
            ]}
          />
          <div className="card">
            <CardHead title="Supplier vehicles">
              <Export
                onClick={() =>
                  csv('Hire-' + month, [
                    ['Owner', 'Month', 'Plate', 'Approved hire', 'Company fuel', 'Net payable'],
                    ...rows.map((x) => [
                      p.name,
                      month,
                      x.v.assetLabel!,
                      x.gross,
                      x.deduction,
                      x.payable,
                    ]),
                  ])
                }
              />
            </CardHead>
            <Table
              heads={[
                'Vehicle',
                'Hire rate',
                'Approved usage',
                'Gross hire',
                'Fuel deduction',
                'Net payable',
              ]}
              list={rows}
              row={(x) => (
                <tr key={x.v.id}>
                  <td>
                    <VehicleName id={x.v.id} />
                  </td>
                  <td>
                    {cash(x.v.hire)} / {x.v.unit}
                  </td>
                  <td>
                    {num(x.v.unit === 'KM' ? x.km : x.hr)} {x.v.unit}
                  </td>
                  <td>{cash(x.gross)}</td>
                  <td>{cash(x.deduction)}</td>
                  <td>{cash(x.payable)}</td>
                </tr>
              )}
            />
            <p className="note">
              Only approved runs earn hire. Company fuel is deducted on issue. A negative amount is a
              balance due from the owner.
            </p>
          </div>
        </>
      )}
      <section className="card">
        <CardHead title="Running charts">
          <span className="muted">
            <Truck size={16} /> {runs.reduce((n, r) => n + (amount(r) > 0 ? 1 : 0), 0)} closed
          </span>
        </CardHead>
        <RunTable runs={runs} />
      </section>
    </>
  )
}
