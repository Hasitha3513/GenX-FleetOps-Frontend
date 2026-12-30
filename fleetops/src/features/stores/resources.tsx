import { records, canAct } from '../../enterprise/access'
import { post } from '../../enterprise/workflow'
import { features } from '../../enterprise/registry'
import { useState } from 'react'
import { Plus, Warehouse, Package, MapPin, Pencil } from 'lucide-react'
import {
  useApp,
  Form,
  Input,
  Field,
  Select,
  Options,
  VehicleOptions,
  Heading,
  Table,
  Metrics,
  SearchBox,
  hit,
  cash,
  num,
  Export,
  csv,
  Pill,
} from '../../components/ui'
import { uid, get, day, nice, round, stock, move, type Movement } from '../../domain'
export function Stores() {
  const { db, open, go, actor } = useApp(),
    writable = canAct(actor, db, 'post')
  return (
    <>
      <Heading title="Stores">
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
  const { db, open, actor } = useApp(),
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
