import { records, canAct, can } from '../../enterprise/access'
import { Photo } from '../../components/attachment'
import { requireReceipt } from '../../enterprise/sites'
import { useState } from 'react'
import { Settings2, Droplets, Fuel as Pump } from 'lucide-react'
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
  cash,
  num,
  Export,
  csv,
} from '../../components/ui'
import { get, day, nice, round, value, fuelEntry, type Fuel } from '../../domain'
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
        {' '}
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
                  title="Manage fuel storage"
                  aria-label={'Manage fuel storage ' + p.name}
                  onClick={() => go('fuel', 'storage~' + p.id)}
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
                'Above capacity. Correct the litres or submit a run voucher in Fuel → Fuel vouchers for review.',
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
