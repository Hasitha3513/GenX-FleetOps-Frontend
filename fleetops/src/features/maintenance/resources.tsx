import { canAct } from '../../enterprise/access'
import { useState } from 'react'
import { Plus } from 'lucide-react'
import {
  useApp,
  csv,
  Export,
  Form,
  Input,
  Field,
  Select,
  VehicleOptions,
  Heading,
  Table,
  VehicleName,
  Metrics,
  SearchBox,
  hit,
  cash,
  Pill,
} from '../../components/ui'
import { uid, get, day, nice, beginJob, finishJob } from '../../domain'
export function Maintenance({ report = false }: { report?: boolean } = {}) {
  const { db, open, save, actor, garage, go } = useApp(),
    writable = !report && canAct(actor, db, 'post'),
    [q, set] = useState(''),
    [filter, choose] = useState('')
  const jobs = db.jobs.filter(
    (j) =>
      hit(
        q,
        get(db.vehicles, j.vehicle).assetLabel!,
        j.title,
        j.customer || '',
        j.customerPhone || '',
        j.technician || '',
      ) &&
      (!filter || j.status === filter),
  )
  return (
    <>
      <Heading
        title={report ? 'Service report' : garage ? 'Service desk' : 'Maintenance'}
        sub={garage ? 'Customer bookings, estimates and workshop jobs' : undefined}
      >
        {report && canAct(actor, db, 'export') && (
          <Export
            label="Export CSV"
            onClick={() =>
              csv('Service report', [
                [
                  'Vehicle',
                  'Customer',
                  'Work',
                  'Technician',
                  'Due',
                  'Status',
                  'Estimate',
                  'Cost',
                  'Completed',
                ],
                ...jobs.map((j) => [
                  get(db.vehicles, j.vehicle).plate,
                  j.customer,
                  j.title,
                  j.technician,
                  j.due,
                  j.status,
                  j.estimate,
                  j.done ? j.cost : undefined,
                  j.done,
                ]),
              ])
            }
          />
        )}
        {garage && actor.rights?.pages.includes('plants') && (
          <button className="outline" onClick={() => go('plants', 'customers')}>
            Customer vehicles
          </button>
        )}
        {writable && (!garage || db.vehicles.length > 0) && (
          <button className="primary" onClick={() => open('job')}>
            <Plus />
            {garage ? 'New job card' : 'Schedule service'}
          </button>
        )}
      </Heading>
      {garage && !db.vehicles.length && (
        <p className="info">Register a customer vehicle before creating a job card.</p>
      )}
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
          <SearchBox hint={garage ? 'Customer, plate or work' : 'Plate or work'} q={q} set={set} />
          <Select label="Status" value={filter} onChange={(e) => choose(e.target.value)}>
            <option value="">All statuses</option>
            <option>Scheduled</option>
            <option>In progress</option>
            <option>Completed</option>
          </Select>
        </div>
        <Table
          list={jobs}
          heads={[
            'Vehicle',
            ...(garage ? ['Customer', 'Estimate', 'Technician'] : []),
            'Work',
            'Due date',
            'Status',
            'Cost',
            '',
          ]}
          row={(j) => (
            <tr key={j.id}>
              <td>
                <VehicleName id={j.vehicle} />
              </td>
              {garage && (
                <>
                  <td>
                    {j.customer || '—'}
                    <small>{j.customerPhone}</small>
                  </td>
                  <td>{j.estimate == null ? '—' : cash(j.estimate)}</td>
                  <td>{j.technician || 'Unassigned'}</td>
                </>
              )}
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
  const { db, save, garage } = useApp()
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
      title={garage ? 'New job card' : 'Schedule service'}
      button={garage ? 'Book service' : 'Schedule service'}
      submit={(s) =>
        save(
          (d) =>
            d.jobs.unshift({
              id: uid(),
              vehicle: s.vehicle,
              ...(garage
                ? {
                    customer: get(d.vehicles, s.vehicle).customer,
                    customerPhone: get(d.vehicles, s.vehicle).customerPhone,
                    estimate: +s.estimate,
                    technician: s.technician,
                  }
                : {}),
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
      {garage && (
        <>
          <Input label="Estimate (Rs.)" type="number" name="estimate" defaultValue="0" />
          <Input label="Technician (optional)" name="technician" required={false} />
        </>
      )}
      <Input label="Work required" name="title" />
      <Input label="Due date" type="date" name="due" defaultValue={day()} />
    </Form>
  )
}
