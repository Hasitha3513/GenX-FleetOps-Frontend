import { useState } from 'react'
import {
  useApp,
  Heading,
  Table,
  SearchBox,
  Select,
  Input,
  Field,
  hit,
  Export,
  csv,
  Metrics,
  cash,
} from '../../components/ui'
import { records } from '../../enterprise/access'
import { suppliers, saveSupplier, categories } from '../../enterprise/people'
import { get } from '../../domain'
export function Suppliers({ id }: { id: string }) {
  const { db, actor, go, save } = useApp(),
    list = suppliers(db),
    s = list.find((x) => x.id === id || (x.ownerId && x.ownerId === id))
  const [q, find] = useState(''),
    [type, set] = useState(''),
    [edit, show] = useState(id === 'new')
  const rows = list.filter(
    (x) =>
      (!type || x.types?.split('|').includes(type)) &&
      hit(q, x.name, x.ref, x.phone, x.address, x.contact, x.types),
  )
  const quotes = records(db, 'quote').filter((x) => x.supplierCode === s?.ref)
  const orders = records(db, 'order').filter((x) => quotes.some((y) => y.id === x.quote))
  if (edit)
    return (
      <div className="company">
        <Heading title={s ? 'Edit supplier' : 'Register supplier'}>
          <button className="outline" onClick={() => (s ? show(false) : go('suppliers'))}>
            Cancel
          </button>
        </Heading>
        <form
          className="card cpBox cpGrid"
          onSubmit={async (e) => {
            e.preventDefault()
            const form = new FormData(e.currentTarget),
              data = Object.fromEntries([...form].map(([k, v]) => [k, String(v).trim()]))
            data.types = form.getAll('types').join('|')
            let key = ''
            if (
              await save((d) => {
                key = saveSupplier(d, actor, s?.id || '', data).id
              }, 'Supplier saved')
            ) {
              show(false)
              go('suppliers', key)
            }
          }}
        >
          <Input label="Supplier code" name="ref" readOnly={!!s} defaultValue={s?.ref} />
          <Input label="Business or individual name" name="name" defaultValue={s?.name} />
          <Field label="Entity">
            <Select name="entity" label="Entity" defaultValue={s?.entity || 'Business'}>
              {['Business', 'Individual', 'Partnership', 'Existing supplier'].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </Select>
          </Field>
          {Object.entries({
            contact: 'Primary contact',
            phone: 'Phone',
            email: 'Email',
            address: 'Address',
            registration: 'Business registration',
            tax: 'Tax reference',
            terms: 'Payment terms',
            region: 'Service area',
            rating: 'Rating (1–5)',
            notes: 'Notes',
          }).map(([key, label]) => (
            <Input
              key={key}
              name={key}
              label={label}
              required={['phone', 'address'].includes(key)}
              type={key === 'email' ? 'email' : key === 'rating' ? 'number' : 'text'}
              min={1}
              max={5}
              step={1}
              defaultValue={s?.[key]}
            />
          ))}
          <fieldset className="cpWide">
            <legend>Services · select all that apply</legend>
            <div className="checks">
              {categories.map((x) => (
                <label key={x}>
                  <input
                    name="types"
                    value={x}
                    type="checkbox"
                    defaultChecked={(s?.types || '').split('|').includes(x)}
                  />{' '}
                  {x}
                </label>
              ))}
            </div>
          </fieldset>
          <label>
            <input type="checkbox" name="paused" value="yes" defaultChecked={s?.paused === 'yes'} />{' '}
            Pause new business
          </label>
          <div className="cpWide">
            <button className="primary">Save supplier</button>
          </div>
        </form>
      </div>
    )
  if (s)
    return (
      <div className="company">
        <button className="link back" onClick={() => go('suppliers')}>
          ← Suppliers
        </button>
        <Heading
          title={s.name}
          sub={s.ref + ' · ' + (s.types || 'General supplier').replaceAll('|', ' · ')}
        >
          <button className="outline" onClick={() => show(true)}>
            Edit supplier
          </button>
          {s.ownerId && (
            <button className="primary" onClick={() => go('owners', s.ownerId)}>
              Hire statement & vehicles
            </button>
          )}
        </Heading>
        <Metrics
          items={[
            ['Status', s.paused === 'yes' ? 'Paused' : 'Active'],
            ['Hire assets', s.ownerId ? db.vehicles.filter((v) => v.owner === s.ownerId).length : 0],
            ['Quotations', quotes.length],
            ['Orders', orders.length],
          ]}
        />
        <section className="card cpBox">
          <h2>Supplier details</h2>
          <dl className="cpFacts">
            {Object.entries({
              entity: 'Entity',
              contact: 'Contact',
              phone: 'Phone',
              email: 'Email',
              address: 'Address',
              registration: 'Registration',
              tax: 'Tax reference',
              terms: 'Payment terms',
              region: 'Service area',
              rating: 'Rating',
              notes: 'Notes',
            }).map(([k, n]) => (
              <div key={k}>
                <dt>{n}</dt>
                <dd>{s[k] || '—'}</dd>
              </div>
            ))}
          </dl>
        </section>
        {s.ownerId && (
          <section className="card cpBox">
            <h2>Supplied vehicles & equipment</h2>
            <Table
              heads={['Plant', 'Model', 'Site']}
              list={db.vehicles.filter((v) => v.owner === s.ownerId)}
              row={(v) => (
                <tr key={v.id}>
                  <td>
                    <button className="link" onClick={() => go('vehicles', v.id)}>
                      {v.assetLabel}
                    </button>
                  </td>
                  <td>{v.model}</td>
                  <td>{get(db.projects, v.project)?.name || 'Unassigned'}</td>
                </tr>
              )}
            />
          </section>
        )}
        <section className="card cpBox">
          <h2>Purchasing history</h2>
          <Table
            heads={['Order', 'Date', 'Value', 'Status']}
            list={orders}
            row={(o) => (
              <tr key={o.id}>
                <td>{o.ref}</td>
                <td>{o.date}</td>
                <td>{cash(+o.amount)}</td>
                <td>{o.state}</td>
              </tr>
            )}
          />
        </section>
        <section className="card cpBox">
          <h2>Profile revisions</h2>
          <Table
            heads={['Date', 'Name', 'Address', 'Status']}
            list={records(db, 'supplier').filter((x) => x.ref === s.ref)}
            row={(r) => (
              <tr key={r.id}>
                <td>{r.date}</td>
                <td>{r.name}</td>
                <td>{r.address}</td>
                <td>{r.state}</td>
              </tr>
            )}
          />
        </section>
      </div>
    )
  return (
    <>
      <Heading title="Suppliers" sub="One register for purchasing, hire and services.">
        <Export
          onClick={() =>
            csv('Suppliers', [
              ['Code', 'Name', 'Services', 'Phone', 'Address'],
              ...rows.map((x) => [x.ref, x.name, x.types, x.phone, x.address]),
            ])
          }
        />
        <button className="primary" onClick={() => go('suppliers', 'new')}>
          Register supplier
        </button>
      </Heading>
      <section className="card">
        <div className="tools">
          <SearchBox hint="Name, code, contact or service" q={q} set={find} />
          <Select label="Supplier type" value={type} onChange={(e) => set(e.target.value)}>
            <option value="">All supplier types</option>
            {categories.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </Select>
        </div>
        <Table
          heads={['Code', 'Supplier', 'Services', 'Phone', 'Status']}
          list={rows}
          row={(x) => (
            <tr key={x.id}>
              <td>{x.ref}</td>
              <td>
                <button className="link" onClick={() => go('suppliers', x.id)}>
                  {x.name}
                </button>
              </td>
              <td>{x.types?.replaceAll('|', ', ') || 'General supplier'}</td>
              <td>{x.phone || '—'}</td>
              <td>{x.paused === 'yes' ? 'Paused' : 'Active'}</td>
            </tr>
          )}
        />
      </section>
    </>
  )
}
