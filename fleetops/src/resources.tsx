import { canAct, can } from './enterprise/access'
import { post } from './enterprise/workflow'
import { features } from './enterprise/registry'
import { records } from './enterprise/access'
import { Photo } from './enterprise/attachment'
import { requireReceipt } from './enterprise/sites'
import { useState } from 'react'
import {
  Plus,
  Warehouse,
  Package,
  Settings2,
  Droplets,
  MapPin,
  Fuel as Pump,
  Pencil,
} from 'lucide-react'
import {
  useApp,
  Form,
  Input,
  Field,
  Select,
  Options,
  VehicleOptions,
  Heading,
  CardHead,
  Table,
  VehicleName,
  Metrics,
  SearchBox,
  hit,
  cash,
  num,
  Export,
  csv,
  Pill,
} from './ui'
import {
  uid,
  get,
  day,
  nice,
  round,
  stock,
  move,
  beginJob,
  finishJob,
  value,
  fuelEntry,
  type Movement,
  type Fuel,
} from './domain'
const sources = {
  Tank: 'Project tank',
  Station: 'Company • external',
  Owner: 'Owner • external',
  Refill: 'Tank refill',
}
export function FuelPage() {
  const { db, open, actor, go } = useApp(),
    writable = canAct(actor, db, 'post'),
    [project, pick] = useState(''),
    [month, set] = useState(day().slice(0, 7)),
    [source, filter] = useState('')
  const list = db.fuel.filter(
    (f) =>
      f.day.startsWith(month) && (!project || f.project === project) && (!source || f.source === source),
  )
  const rows = list.map((f) => [
    nice(f.day),
    get(db.projects, f.project).name,
    get(db.vehicles, f.vehicle)?.assetLabel! || '—',
    f.void
      ? 'Reversed'
      : f.voucher && db.office?.entries.find((x) => x.id === f.voucher)?.payer === 'Site'
        ? 'Additional tank'
        : sources[f.source],
    num(f.qty) + ' L',
    cash(f.price),
    cash(value(f)),
    !f.void && !f.included && f.owner && f.source !== 'Owner' ? cash(value(f)) : '—',
  ])
  const heads = [
    'Date',
    'Project',
    'Vehicle',
    'Source',
    'Volume',
    'Per litre',
    'Value',
    'Hire deduction',
  ]
  return (
    <>
      <Heading title="Fuel management">
        {can(actor, db, 'transfers') && (
          <button className="outline" onClick={() => go('transfers')}>
            Project transfers
          </button>
        )}
        {writable && (
          <button className="outline" onClick={() => open('refill', project)}>
            <Droplets />
            Refill tank
          </button>
        )}
        {writable && (
          <button className="primary" onClick={() => open('issueFuel', project)}>
            <Pump />
            Record fuel
          </button>
        )}
      </Heading>
      <div className="tiles tanks">
        {db.projects.map((p) => (
          <div className="card tile" key={p.id}>
            <div className="tankhead">
              <Pump />
              <h3>{p.name}</h3>
              {writable && actor.role === 'Administrator' && (
                <button
                  className="icon"
                  title="Edit capacity"
                  aria-label={'Edit capacity ' + p.name}
                  onClick={() => open('project', p.id)}
                >
                  <Settings2 />
                </button>
              )}
            </div>
            <strong>{num(p.level)} L</strong>
            <p>
              {p.storage?.name || 'Main tank'} · {num(p.cap)} L capacity
            </p>
            <div className="bar">
              <i
                style={{
                  width: (p.level / p.cap) * 100 + '%',
                  background: p.level / p.cap < (p.storage?.low ?? 20) / 100 ? '#ec8942' : '',
                }}
              />
            </div>
            <div className="actions">
              <span>{Math.round((p.level / p.cap) * 100)}% full</span>
              {writable && (
                <button className="link" onClick={() => open('refill', p.id)}>
                  Refill
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
      <section className="card">
        <CardHead title="Fuel ledger">
          <input
            aria-label="Fuel month"
            type="month"
            value={month}
            onChange={(e) => e.target.value && set(e.target.value)}
          />
          <Select label="Project" value={project} onChange={(e) => pick(e.target.value)}>
            <option value="">All projects</option>
            <Options rows={db.projects} />
          </Select>
          <Select label="Source" value={source} onChange={(e) => filter(e.target.value)}>
            <option value="">All sources</option>
            {Object.entries(sources).map(([k, v]) => (
              <option value={k} key={k}>
                {v}
              </option>
            ))}
          </Select>
          <Export compact onClick={() => csv('Fuel-' + month, [heads, ...rows])} />
        </CardHead>
        <Table
          heads={heads}
          list={rows}
          row={(row, i) => (
            <tr key={i}>
              {row.map((v, k) => (
                <td key={k}>
                  {v}
                  {k === 3 && list[i].receipt && (
                    <details>
                      <summary>Receipt</summary>
                      <img width="150" alt="Station receipt" src={list[i].receipt} />
                    </details>
                  )}
                </td>
              ))}
            </tr>
          )}
        />
      </section>
    </>
  )
}
export function FuelForm({ refill, id }: { refill: boolean; id?: string }) {
  const { db, save } = useApp(),
    [project, set] = useState(id || db.projects[0]?.id || ''),
    [vehicle, pick] = useState(''),
    [run, selectRun] = useState(''),
    [qty, setQty] = useState(''),
    [rate, setRate] = useState(''),
    [source, choose] = useState<Fuel['source']>(refill ? 'Refill' : 'Tank')
  const p = get(db.projects, project),
    v = get(db.vehicles, vehicle)
  return (
    <Form
      title={refill ? 'Refill tank' : 'Record fuel'}
      button={refill ? 'Refill tank' : 'Record fuel'}
      submit={(s) =>
        save((d) => {
          if (!refill) {
            if (source !== 'Tank') requireReceipt(s.receipt)
            if (+qty > +s.capacity)
              throw Error(
                'Above capacity. Correct the litres or submit a run voucher in Fuel control for review.',
              )
          }
          fuelEntry(d, project, vehicle, source, +qty, +rate, day(), refill ? '' : run)
          if (!refill) {
            d.fuel[0].capacity = +s.capacity
            d.fuel[0].receipt = s.receipt
          }
        }, 'Fuel ledger updated')
      }
    >
      <Field label="Project" full>
        <Select
          label="Project"
          required
          value={project}
          onChange={(e) => {
            set(e.target.value)
            pick('')
            selectRun('')
            if (!refill) choose('Tank')
          }}
        >
          <Options rows={db.projects} />
        </Select>
      </Field>
      {!refill && (
        <>
          <Field label="Vehicle" full>
            <Select
              label="Vehicle"
              required
              value={vehicle}
              onChange={(e) => {
                pick(e.target.value)
                selectRun('')
                choose('Tank')
              }}
            >
              <option value="">Select vehicle</option>
              <VehicleOptions list={db.vehicles.filter((x) => x.project === project)} />
            </Select>
          </Field>
          <Field label="Fuel source" full>
            <Select
              label="Fuel source"
              value={source}
              onChange={(e) => choose(e.target.value as Fuel['source'])}
            >
              <option value="Tank">Project tank • company paid</option>
              <option value="Station">External station • company paid</option>
              {v?.owner && <option value="Owner">External station • owner paid</option>}
            </Select>
          </Field>
        </>
      )}
      {!refill && v?.owner && (
        <Field label="Hire terms" full>
          <Select label="Hire terms" value={run} onChange={(e) => selectRun(e.target.value)}>
            <option value="">
              Issue date ·{' '}
              {records(db, 'contract').find(
                (x) => x.vehicle === vehicle && x.start <= day() && x.end >= day(),
              )?.fuelPolicy || 'Deduct'}
            </option>
            {db.runs
              .filter(
                (r) =>
                  r.vehicle === vehicle &&
                  r.project === project &&
                  r.owner === v.owner &&
                  r.state !== 'Cancelled',
              )
              .map((r) => (
                <option key={r.id} value={r.id}>
                  {day(r.start)} · {r.id.slice(0, 8)} · {r.included ? 'Included' : 'Deduct'}
                </option>
              ))}
          </Select>
        </Field>
      )}
      {!refill && <Input name="capacity" type="number" min=".01" label="Vehicle capacity (L)" />}
      {!refill && source !== 'Tank' && (
        <Photo name="receipt" required label="Station receipt (required)" />
      )}
      <Input
        label="Litres"
        type="number"
        min=".01"
        value={qty}
        onChange={(e) => setQty(e.target.value)}
      />
      <Input
        label="Price per litre (Rs.)"
        type="number"
        min=".01"
        value={rate}
        onChange={(e) => setRate(e.target.value)}
      />
      {p && (
        <div className="full info">
          Tank • {num(p.level)} / {num(p.cap)} L<br />
          Value • {cash(round(+qty * +rate))}
          <br />
          {refill
            ? 'Free space • ' + num(round(p.cap - p.level)) + ' L'
            : v?.owner &&
                source !== 'Owner' &&
                !(run
                  ? get(db.runs, run)?.included
                  : records(db, 'contract').find(
                      (x) => x.vehicle === vehicle && x.start <= day() && x.end >= day(),
                    )?.fuelPolicy === 'Included')
              ? 'This amount will be deducted from the owner’s hire statement.'
              : 'No hire deduction.'}
        </div>
      )}
    </Form>
  )
}
export function Maintenance() {
  const { db, open, save, actor } = useApp(),
    writable = canAct(actor, db, 'post'),
    [q, set] = useState(''),
    [filter, choose] = useState('')
  const jobs = db.jobs.filter(
    (j) => hit(q, get(db.vehicles, j.vehicle).assetLabel!, j.title) && (!filter || j.status === filter),
  )
  return (
    <>
      <Heading title="Maintenance">
        {writable && (
          <button className="primary" onClick={() => open('job')}>
            <Plus />
            Schedule service
          </button>
        )}
      </Heading>
      <Metrics
        items={[
          ['Scheduled', db.jobs.filter((x) => x.status === 'Scheduled').length],
          ['Overdue', db.jobs.filter((x) => !x.done && x.due < day()).length],
          ['In progress', db.jobs.filter((x) => x.status === 'In progress').length],
          ['Completed', db.jobs.filter((x) => x.done).length],
        ]}
      />
      <section className="card">
        <div className="tools">
          <SearchBox hint="Plate or work" q={q} set={set} />
          <Select label="Status" value={filter} onChange={(e) => choose(e.target.value)}>
            <option value="">All statuses</option>
            <option>Scheduled</option>
            <option>In progress</option>
            <option>Completed</option>
          </Select>
        </div>
        <Table
          list={jobs}
          heads={['Vehicle', 'Work', 'Due date', 'Status', 'Cost', '']}
          row={(j) => (
            <tr key={j.id}>
              <td>
                <VehicleName id={j.vehicle} />
              </td>
              <td>{j.title}</td>
              <td className={!j.done && j.due < day() ? 'neg' : ''}>{nice(j.due)}</td>
              <td>
                <Pill s={j.status} />
              </td>
              <td>{j.done ? cash(j.cost) : '—'}</td>
              <td>
                {j.done ? (
                  nice(j.done)
                ) : !writable ? (
                  'View only'
                ) : j.status === 'Scheduled' ? (
                  <button
                    className="link"
                    onClick={() => save((d) => beginJob(d, j.id), 'Service started')}
                  >
                    Start service
                  </button>
                ) : (
                  <button className="link" onClick={() => open('finish', j.id)}>
                    Complete
                  </button>
                )}
              </td>
            </tr>
          )}
        />
      </section>
    </>
  )
}
export function JobForm({ id, finish }: { id?: string; finish: boolean }) {
  const { db, save } = useApp()
  if (finish)
    return (
      <Form
        title="Complete service"
        button="Complete service"
        submit={(s) => save((d) => finishJob(d, id!, +s.cost), 'Service completed')}
      >
        <Input full label="Service cost (Rs.)" name="cost" type="number" />
        <p className="muted full">
          Exclude parts already issued from inventory. They are included in operating costs separately.
        </p>
      </Form>
    )
  return (
    <Form
      title="Schedule service"
      button="Schedule service"
      submit={(s) =>
        save(
          (d) =>
            d.jobs.unshift({
              id: uid(),
              vehicle: s.vehicle,
              project: get(d.vehicles, s.vehicle).project,
              title: s.title,
              due: s.due,
              status: 'Scheduled',
              cost: 0,
            }),
          'Service scheduled',
        )
      }
    >
      <Field label="Vehicle" full>
        <Select label="Vehicle" required name="vehicle" defaultValue={id}>
          <VehicleOptions list={db.vehicles} />
        </Select>
      </Field>
      <Input label="Work required" name="title" />
      <Input label="Due date" type="date" name="due" defaultValue={day()} />
    </Form>
  )
}
export function Stores() {
  const { db, open, go, actor } = useApp(),
    writable = canAct(actor, db, 'post')
  return (
    <>
      <Heading title="Stores">
        {can(actor, db, 'transfers') && (
          <button className="outline" onClick={() => go('transfers')}>
            Project transfers
          </button>
        )}
        {writable && (
          <button className="primary" onClick={() => open('store')}>
            <Plus />
            Add store
          </button>
        )}
      </Heading>
      <div className="tiles">
        {db.stores.map((s) => {
          const list = db.parts.map((p) => ({ ...p, qty: stock(db, p.id, s.id) }))
          return (
            <section className="card tile" key={s.id}>
              <Warehouse />
              <h2>{s.name}</h2>
              <p>
                <MapPin />
                {s.site} · {get(db.projects, s.project || '')?.name || 'Assign a project'}
              </p>
              <div className="details">
                <div>
                  Storekeeper<b>{s.keeper}</b>
                </div>
                <div>
                  Units in stock<b>{num(list.reduce((n, p) => n + p.qty, 0))}</b>
                </div>
                <div>
                  Stock value<b>{cash(round(list.reduce((n, p) => n + p.price * p.qty, 0)))}</b>
                </div>
              </div>
              <div className="actions">
                <button className="link" onClick={() => go('inventory', s.id)}>
                  View inventory
                </button>
                {writable && (
                  <button className="outline" onClick={() => open('store', s.id)}>
                    <Pencil />
                    Edit
                  </button>
                )}
              </div>
            </section>
          )
        })}
      </div>
      {!db.stores.length && <p>Add a store to receive inventory.</p>}
    </>
  )
}
export function Inventory({ id }: { id: string }) {
  const { db, open, actor, go } = useApp(),
    writable = canAct(actor, db, 'post'),
    [q, set] = useState(''),
    [store, pick] = useState(id),
    [view, choose] = useState('Stock')
  const movement = (m: Movement) =>
    m.transfer
      ? (m.qty < 0 ? 'Transfer out · ' : 'Transfer in · ') + 'TR-' + m.transfer.slice(0, 8).toUpperCase()
      : m.action
  const st = (id: string) => get(db.stores, id)?.name || '—'
  const rows = db.stores
    .filter((s) => !store || s.id === store)
    .flatMap((s) => db.parts.map((p) => ({ s, p, qty: stock(db, p.id, s.id) })))
    .filter((x) => hit(q, x.p.sku, x.p.name))
  const moves = (db.stockLedger ?? db.moves).filter(
    (m) =>
      (!store || m.store === store || m.target === store) &&
      hit(q, get(db.parts, m.part).sku, get(db.parts, m.part).name),
  )
  return (
    <>
      <Heading title="Inventory">
        {can(actor, db, 'transfers') && (
          <button className="outline" onClick={() => go('transfers')}>
            Project transfers
          </button>
        )}
        <Export
          compact
          onClick={() =>
            view === 'Stock'
              ? csv('Stock', [
                  ['SKU', 'Item', 'Store', 'Project', 'On hand', 'Minimum', 'Unit cost', 'Value'],
                  ...rows.map(({ p, s, qty }) => [
                    p.sku,
                    p.name,
                    s.name,
                    get(db.projects, s.project || '')?.name || 'Unassigned',
                    qty,
                    p.min,
                    p.price,
                    round(qty * p.price),
                  ]),
                ])
              : csv('Stock movements', [
                  ['Date', 'Item', 'Store', 'Movement', 'Destination', 'Quantity', 'Value'],
                  ...moves.map((m) => [
                    m.day,
                    get(db.parts, m.part).name,
                    st(m.store),
                    movement(m),
                    get(db.vehicles, m.vehicle)?.assetLabel! || st(m.target),
                    m.qty,
                    round(m.qty * m.price),
                  ]),
                ])
          }
        />
        {writable && !actor.project ? (
          <button className="outline" onClick={() => open('part')}>
            <Plus />
            Add item
          </button>
        ) : null}
        {writable && (
          <button className="primary" onClick={() => open('move', '', store)}>
            <Package />
            Stock movement
          </button>
        )}
      </Heading>
      <Metrics
        items={[
          ['Units in stock', num(rows.reduce((n, x) => n + x.qty, 0))],
          ['Stock value', cash(round(rows.reduce((n, x) => n + x.qty * x.p.price, 0)))],
          ['Low stock', rows.filter((x) => x.qty <= x.p.min).length],
        ]}
      />
      <section className="card">
        <div className="tools">
          <div className="switch">
            {['Stock', 'Movements'].map((x) => (
              <button key={x} className={view === x ? 'chosen' : ''} onClick={() => choose(x)}>
                {x}
              </button>
            ))}
          </div>
          <SearchBox q={q} set={set} hint="SKU or item" />
          <Select label="Store" value={store} onChange={(e) => pick(e.target.value)}>
            <option value="">All stores</option>
            <Options rows={db.stores} />
          </Select>
        </div>
        {view === 'Stock' ? (
          <Table
            list={rows}
            heads={['Item', 'Store', 'On hand', 'Minimum', 'Unit cost', 'Status', '']}
            row={({ s, p, qty }) => (
              <tr key={s.id + p.id}>
                <td>
                  {writable && !actor.project ? (
                    <button className="link" onClick={() => open('part', p.id)}>
                      {p.name}
                    </button>
                  ) : (
                    p.name
                  )}
                  <small>{p.sku}</small>
                </td>
                <td>{s.name}</td>
                <td>{qty}</td>
                <td>{p.min}</td>
                <td>{cash(p.price)}</td>
                <td>
                  <Pill s={qty <= p.min ? 'Low stock' : 'In stock'} />
                </td>
                <td>
                  {writable && (
                    <button className="link" onClick={() => open('move', p.id, s.id)}>
                      Move stock
                    </button>
                  )}
                </td>
              </tr>
            )}
          />
        ) : (
          <Table
            list={moves}
            heads={['Date', 'Item', 'Store', 'Movement', 'Destination', 'Quantity', 'Value']}
            row={(m) => (
              <tr key={m.id}>
                <td>{nice(m.day)}</td>
                <td>{get(db.parts, m.part).name}</td>
                <td>{st(m.store)}</td>
                <td>{movement(m)}</td>
                <td>{get(db.vehicles, m.vehicle)?.assetLabel! || st(m.target)}</td>
                <td>{num(m.qty)}</td>
                <td>{cash(round(m.qty * m.price))}</td>
              </tr>
            )}
          />
        )}
      </section>
    </>
  )
}
export function StoreForm({ id, part, project }: { id?: string; part: boolean; project?: string }) {
  const { db, save, actor } = useApp(),
    p = get(db.parts, id || ''),
    x = get(db.stores, id || '')
  if (part)
    return (
      <Form
        title={p ? 'Edit item' : 'Add item'}
        button={p ? 'Save changes' : 'Add item'}
        submit={(s) =>
          save((d) => {
            const item = { name: s.name, sku: s.sku.toUpperCase(), price: +s.price, min: +s.min }
            if (d.parts.some((a) => a.id !== id && a.sku === item.sku))
              throw Error('SKU already in use.')
            if (p) Object.assign(get(d.parts, p.id), item)
            else d.parts.push({ ...item, id: uid() })
          }, 'Item saved')
        }
      >
        <Input label="Item name" name="name" defaultValue={p?.name} />
        <Input label="SKU" name="sku" defaultValue={p?.sku} />
        <Input label="Unit cost (Rs.)" type="number" min=".01" name="price" defaultValue={p?.price} />
        <Input label="Minimum per store" type="number" step="1" name="min" defaultValue={p?.min ?? 5} />
        <p className="muted full">Use Stock movement to receive stock at individual stores.</p>
      </Form>
    )
  return (
    <Form
      title={x ? 'Edit store' : 'Add store'}
      button={x ? 'Save changes' : 'Add store'}
      submit={(s) =>
        save((d) => {
          const { name, site, keeper, project } = s
          if (!get(d.projects, project)) throw Error('Choose a project.')
          if (
            x?.project &&
            x.project !== project &&
            (d.transfers?.some((t) => t.from === id || t.to === id) ||
              d.moves.some((m) => m.store === id || m.target === id) ||
              d.office?.entries.some(
                (e) => e.store === id || (e.kind === 'shipment' && e.target === id),
              ))
          )
            throw Error(
              'This store has activity. Transfer stock to a new store to preserve project history.',
            )
          if (d.stores.some((t) => t.id !== id && t.name.toLowerCase() === name.toLowerCase()))
            throw Error('Store name already exists.')
          if (x) Object.assign(get(d.stores, x.id), { name, site, keeper, project })
          else d.stores.push({ id: uid(), name, site, keeper, project })
        }, 'Store saved')
      }
    >
      <Field full label="Project">
        <Select
          label="Store project"
          name="project"
          defaultValue={x?.project || actor.project || project || ''}
          required
        >
          <option value="">Choose project</option>
          <Options rows={db.projects} />
        </Select>
      </Field>
      <Input full label="Store name" name="name" defaultValue={x?.name} />
      <Input label="Location" name="site" defaultValue={x?.site} />
      <Input label="Storekeeper" name="keeper" defaultValue={x?.keeper} />
    </Form>
  )
}
export function MoveForm({ id, sub }: { id?: string; sub?: string }) {
  const { db, save, actor } = useApp(),
    [action, set] = useState<Movement['action']>('Receive'),
    [part, pick] = useState(id || db.parts[0]?.id || ''),
    [store, choose] = useState(sub || db.stores[0]?.id || '')
  return (
    <Form
      title="Stock movement"
      button="Save movement"
      submit={(s) =>
        save(
          (d) => {
            if (action === 'Transfer')
              post(
                d,
                features.find((x) => x.key === 'shipment')!,
                { part, store, qty: s.qty, target: s.target, lot: s.lot, ref: uid() },
                actor,
              )
            else move(d, part, store, action, +s.qty, s.target, s.vehicle, day(), s.lot || '')
          },
          action === 'Transfer' ? 'Dispatched · confirm in Transfers in transit' : 'Stock updated',
        )
      }
    >
      <Field label="Movement">
        <Select
          label="Movement"
          value={action}
          onChange={(e) => set(e.target.value as Movement['action'])}
        >
          <option>Receive</option>
          <option>Issue</option>
          <option>Transfer</option>
        </Select>
      </Field>
      <Field label="Store">
        <Select label="Store" required value={store} onChange={(e) => choose(e.target.value)}>
          <Options rows={db.stores} />
        </Select>
      </Field>
      <Field label="Item">
        <Select label="Item" required value={part} onChange={(e) => pick(e.target.value)}>
          <Options rows={db.parts} />
        </Select>
      </Field>
      <Input label="Quantity" type="number" name="qty" min="1" step="1" />
      {action !== 'Receive' && (
        <Field label="Lot and bin" full>
          <Select label="Lot and bin" name="lot">
            <option value="">Unbatched stock</option>
            {records(db, 'batch')
              .filter((x) => x.part === part)
              .map((x) => (
                <option key={x.id} value={x.id}>
                  {x.ref} · {x.bin} · {x.expiry}
                </option>
              ))}
          </Select>
        </Field>
      )}
      {action === 'Transfer' && (
        <Field label="Destination store · same project" full>
          <Select label="Destination store" name="target" required>
            <Options
              rows={db.stores.filter(
                (x) => x.id !== store && x.project && x.project === get(db.stores, store)?.project,
              )}
            />
          </Select>
        </Field>
      )}
      {action === 'Issue' && (
        <Field label="Issue to vehicle" full>
          <Select label="Issue to vehicle" name="vehicle" required>
            <VehicleOptions list={db.vehicles} />
          </Select>
        </Field>
      )}
      <div className="info full">Available • {stock(db, part, store)} units</div>
    </Form>
  )
}
