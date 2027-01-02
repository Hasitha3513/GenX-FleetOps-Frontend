import { useState } from 'react'
import {
  cash,
  Heading,
  Input,
  Field,
  Select,
  Options,
  Table,
  Metrics,
  SearchBox,
  Export,
  csv,
  hit,
  useApp,
} from '../../components/ui'
import { get, day, shift } from '../../domain'
import {
  addHr,
  hrKinds,
  employee,
  decide,
  payslip,
  days,
  type Fields,
  type Employee,
  type HrEntry,
} from '../../enterprise/people'
import { canAct } from '../../enterprise/access'
const labels: Record<string, string> = {
  code: 'Employee number',
  salary: 'Monthly base (LKR)',
  annual: 'Annual leave (days)',
  rate: 'Overtime rate (LKR/hour)',
  allowance: 'Monthly allowances',
  title: 'Job title',
  joined: 'Joining date',
  licence: 'Licence number',
  licenceUntil: 'Licence expiry',
  licenceClass: 'Licence classes',
  overtime: 'Overtime hours',
  period: 'Payroll month',
  end: 'Through',
  start: 'Start time',
  finish: 'End time',
  name: 'Full name',
  expiry: 'Expiry date',
  dob: 'Date of birth',
  emergency: 'Emergency contact',
  grade: 'Grade / level',
  deduction: 'Other deductions',
  ref: 'Reference',
}
const menus: Record<string, string[]> = {
  status: ['Active', 'Suspended'],
  type: ['Permanent', 'Contract', 'Temporary', 'Trainee', 'Daily paid'],
  Leave: ['Annual', 'Medical', 'Casual', 'Unpaid'],
  Shift: ['Day', 'Night', 'Split'],
  Documents: ['Licence', 'Contract', 'Identity', 'Medical', 'Insurance', 'Other'],
  Discipline: ['Warning', 'Investigation', 'Resolved'],
  Performance: ['1', '2', '3', '4', '5'],
  Exit: ['Resignation', 'Retirement', 'Contract ended', 'Termination'],
}
const schema: Record<string, string> = {
  Attendance: 'date start finish overtime# notes?',
  Leave: 'category date end reason',
  Shift: 'category date start finish location',
  Payroll: 'period bonus# deduction# notes?',
  Advances: 'date amount# period reason',
  Skills: 'date skill proficiency expiry? notes?',
  Documents: 'category ref date expiry? notes?',
  Training: 'course date result expiry?',
  Performance: 'date category goals feedback',
  Discipline: 'date category incident action',
  Recruitment: 'name phone position date notes?',
  Exit: 'date category reason handover',
}
const data = (e: HTMLFormElement): Fields =>
  Object.fromEntries([...new FormData(e)].map(([k, v]) => [k, String(v).trim()]))
function FieldsList({
  spec,
  kind = '',
  initial = {},
}: {
  spec: string
  kind?: string
  initial?: Fields
}) {
  return (
    <>
      {spec.split(' ').map((token) => {
        const k = token.replace(/[?#]/g, ''),
          label =
            k === 'category' && kind === 'Performance'
              ? 'Rating (1–5)'
              : labels[k] || k[0].toUpperCase() + k.slice(1)
        const options = menus[k === 'category' ? kind : k]
        if (options)
          return (
            <Field label={label} key={k}>
              <Select name={k} label={label} defaultValue={initial[k]}>
                {options.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </Select>
            </Field>
          )
        const type = token.includes('#')
          ? 'number'
          : ['date', 'end', 'expiry', 'joined', 'dob', 'licenceUntil'].includes(k)
            ? 'date'
            : k === 'period'
              ? 'month'
              : k === 'email'
                ? 'email'
                : ['start', 'finish'].includes(k)
                  ? 'time'
                  : 'text'
        return (
          <Input
            key={k}
            label={label}
            type={type}
            name={k}
            required={!token.includes('?')}
            defaultValue={
              initial[k] ??
              (type === 'number'
                ? k === 'annual'
                  ? 14
                  : 0
                : k === 'date'
                  ? day()
                  : k === 'period'
                    ? day().slice(0, 7)
                    : '')
            }
          />
        )
      })}
    </>
  )
}
function EmployeeForm({
  person,
  close,
  candidate,
}: {
  person?: Employee
  close: () => void
  candidate?: HrEntry
}) {
  const { db, actor, save } = useApp(),
    [driver, toggle] = useState(!!person?.driver && person.operator !== 'no')
  return (
    <section className="card cpBox">
      <h2>{person ? 'Edit employee' : 'New employee'}</h2>
      <form
        className="cpGrid"
        onSubmit={async (e) => {
          e.preventDefault()
          const s = data(e.currentTarget)
          if (
            await save((d) => {
              const emp = employee(d, actor, person?.id || '', { ...s, operator: driver ? 'yes' : 'no' })
              if (candidate) {
                const x = get(d.hr!.entries, candidate.id)
                x.employee = emp.id
                x.state = 'Hired'
              }
            }, 'Employee saved')
          )
            close()
        }}
      >
        <FieldsList
          initial={
            person ||
            (candidate
              ? { name: candidate.name, phone: candidate.phone, title: candidate.position }
              : {})
          }
          spec="code name phone email? address? dob? emergency? department title grade? type status joined?"
        />
        <Field label="Assigned project">
          <Select name="project" label="Assigned project" defaultValue={person?.project}>
            <option value="">All projects</option>
            <Options rows={db.projects} />
          </Select>
        </Field>
        <FieldsList initial={person} spec="salary# allowance# rate# annual#" />
        <label>
          <input type="checkbox" checked={driver} onChange={(e) => toggle(e.target.checked)} /> Driver /
          operator
        </label>
        {driver && <FieldsList initial={person} spec="licence licenceClass licenceUntil" />}
        <div className="cpWide cpActions">
          <button className="primary">Save employee</button>
          <button type="button" className="outline" onClick={close}>
            Cancel
          </button>
        </div>
      </form>
    </section>
  )
}
export function HR({ arg }: { arg: string }) {
  const { db, actor, save, go, open } = useApp(),
    h = db.hr!
  const [tab, set] = useState(arg === 'drivers' ? 'Drivers' : 'Employees'),
    [form, edit] = useState(''),
    [q, search] = useState(''),
    [id, pick] = useState(arg === 'drivers' ? '' : arg),
    [candidate, hire] = useState<HrEntry>()
  const person = get(h.people, id)
  const select = (key: string) => {
    set(key)
    edit('')
    search('')
    hire(undefined)
  }
  const close = () => {
    select('Employees')
    pick('')
  }
  const due = h.people.filter(
    (e) => e.operator !== 'no' && e.driver && (!e.licenceUntil || e.licenceUntil <= shift(day(), 30)),
  )
  const rows = h.people.filter(
    (e) =>
      (tab !== 'Drivers' || (e.driver && e.operator !== 'no')) &&
      hit(q, e.name, e.code, e.title, e.department, e.licence || '', e.status),
  )
  const list = h.entries.filter(
    (x) =>
      x.kind === tab &&
      (!id || tab === 'Recruitment' || id === x.employee) &&
      hit(q, get(h.people, x.employee)?.name || '', ...Object.values(x)),
  )
  const month = day().slice(0, 7)
  const writable = canAct(actor, db, 'post'),
    review = canAct(actor, db, 'approve')
  const [period, periodSet] = useState(month)
  const pay = person && payslip(db, person, period)
  const used = person
    ? h.entries
        .filter(
          (x) =>
            x.employee === id &&
            x.kind === 'Leave' &&
            x.category === 'Annual' &&
            x.state === 'Approved' &&
            x.date.startsWith(month.slice(0, 4)),
        )
        .reduce((n, x) => n + days(x.date, x.end), 0)
    : 0
  return (
    <div className="company">
      <Heading title="Human resources" sub={actor.name + ' · Staff, drivers and employment records'}>
        {writable && (
          <button
            className="primary"
            onClick={() => {
              select('Employees')
              pick('')
              edit('new')
            }}
          >
            Add employee
          </button>
        )}
      </Heading>
      <Metrics
        items={[
          ['Active staff', h.people.filter((x) => x.status === 'Active').length],
          ['Active drivers', db.drivers.filter((x) => !x.disabled).length],
          ['Licence checks · 30 days', due.length],
          ['Awaiting review', h.entries.filter((x) => x.state === 'Pending').length],
        ]}
      />
      <nav className="cpTabs" aria-label="HR workspaces">
        {['Employees', 'Drivers', ...hrKinds].map((x) => (
          <button
            key={x}
            aria-pressed={tab === x}
            onClick={() => {
              select(x)
              if (['Employees', 'Drivers'].includes(x)) pick('')
            }}
          >
            {x}
          </button>
        ))}
      </nav>
      {form ? (
        <EmployeeForm
          key={form}
          person={form === 'new' ? undefined : get(h.people, form)}
          candidate={candidate}
          close={close}
        />
      ) : (
        <>
          <div className="cpActions">
            <SearchBox hint="Search people and records" q={q} set={search} />
            {tab !== 'Recruitment' && (
              <Select label="Employee filter" value={id} onChange={(e) => pick(e.target.value)}>
                <option value="">All employees</option>
                {h.people.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.code} · {e.name}
                  </option>
                ))}
              </Select>
            )}
            {canAct(actor, db, 'export') && (
              <Export
                onClick={() =>
                  csv(
                    'HR ' + tab,
                    hrKinds.includes(tab)
                      ? [
                          ['Employee', 'Date', 'Status', 'Details'],
                          ...list.map((x) => [
                            get(h.people, x.employee)?.name || x.name,
                            x.date || x.period,
                            x.state,
                            describe(x),
                          ]),
                        ]
                      : [
                          ['Code', 'Employee', 'Department', 'Role', 'Status'],
                          ...rows
                            .filter((e) => !id || e.id === id)
                            .map((e) => [e.code, e.name, e.department, e.title, e.status]),
                        ],
                  )
                }
              />
            )}
          </div>
          {person && tab !== 'Recruitment' && (
            <section className="card cpBox">
              <div className="cpLine">
                <h2>
                  {person.name} · {person.code}
                </h2>
                <div className="cpActions">
                  {writable && (
                    <button
                      className="outline"
                      disabled={person.status === 'Exited'}
                      onClick={() => edit(person.id)}
                    >
                      Edit employee
                    </button>
                  )}
                  {person.driver && (
                    <>
                      <button className="outline" onClick={() => open('code', person.driver, 'driver')}>
                        Driver QR
                      </button>
                      <button className="outline" onClick={() => go('drivers', person.driver)}>
                        Running history
                      </button>
                    </>
                  )}
                </div>
              </div>
              <dl className="cpFacts">
                {Object.entries({
                  Department: person.department,
                  Position: person.title,
                  Status: person.status,
                  Project: get(db.projects, person.project)?.name || 'All projects',
                  Phone: person.phone,
                  Email: person.email,
                  Joined: person.joined,
                  Emergency: person.emergency,
                  'Annual leave left': String(+person.annual - used),
                  Licence: person.licence,
                  'Licence expiry': person.licenceUntil,
                }).map(([name, value]) => (
                  <div key={name}>
                    <dt>{name}</dt>
                    <dd>{value || '—'}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
          {!hrKinds.includes(tab) ? (
            <section className="card cpBox">
              <h2>{tab}</h2>
              {tab === 'Drivers' && (
                <p>
                  Missing and expiring licences are flagged. Existing drivers keep their original QR
                  codes.
                </p>
              )}
              <Table
                heads={[
                  'Employee',
                  'Number',
                  'Position',
                  'Project',
                  tab === 'Drivers' ? 'Licence expiry' : 'Department',
                  'Status',
                ]}
                list={rows.filter((e) => !id || e.id === id)}
                row={(e) => (
                  <tr key={e.id}>
                    <td>
                      <button className="link" onClick={() => pick(e.id)}>
                        {e.name}
                      </button>
                    </td>
                    <td>{e.code}</td>
                    <td>{e.title}</td>
                    <td>{get(db.projects, e.project)?.name || 'All'}</td>
                    <td>
                      {tab === 'Drivers' ? (
                        due.includes(e) ? (
                          <em>{e.licenceUntil || 'Missing'}</em>
                        ) : (
                          e.licenceUntil
                        )
                      ) : (
                        e.department
                      )}
                    </td>
                    <td>{e.status}</td>
                  </tr>
                )}
              />
            </section>
          ) : (
            <>
              <section className="card cpBox">
                <h2>{tab}</h2>
                {tab === 'Payroll' && (
                  <p>
                    Monthly estimate uses base pay, allowances, recorded overtime and manual adjustments.
                    Marking paid records a confirmation only. Statutory calculations and bank payments
                    are outside this preview.
                  </p>
                )}
                {tab === 'Documents' && (
                  <p>
                    Record document references and expiry dates here. Manage dispatch evidence in Safety.
                  </p>
                )}
                {tab === 'Advances' && (
                  <p>
                    Enter the payroll month for recovery. Approved advances marked paid are deducted from
                    that month.
                  </p>
                )}
                {writable && (tab === 'Recruitment' || person) ? (
                  <form
                    className="cpGrid"
                    key={tab + id}
                    onChange={(e) => {
                      const v = e.target
                      if (v instanceof HTMLInputElement && v.name === 'period') periodSet(v.value)
                    }}
                    onSubmit={async (e) => {
                      e.preventDefault()
                      const el = e.currentTarget,
                        values = data(el)
                      if (
                        await save(
                          (d) =>
                            addHr(d, actor, tab, {
                              ...values,
                              employee: tab === 'Recruitment' ? '' : id,
                            }),
                          tab + ' saved',
                        )
                      ) {
                        el.reset()
                        periodSet(month)
                      }
                    }}
                  >
                    <FieldsList spec={schema[tab]} kind={tab} />
                    {tab === 'Payroll' && pay && (
                      <p className="cpWide">
                        {pay.days} attendance records · {pay.hours} overtime hours ·{' '}
                        {cash(pay.base + pay.allowance + pay.overtime)} before adjustments ·{' '}
                        {cash(pay.advances)} advance recovery
                      </p>
                    )}
                    <div className="cpWide">
                      <button className="primary">Save {tab.toLowerCase()}</button>
                    </div>
                  </form>
                ) : (
                  <p>Select an employee above to view their records.</p>
                )}
              </section>
              <section className="card cpBox">
                <Table
                  heads={['Employee / candidate', 'Date', 'Record', 'Status', 'Actions']}
                  list={list}
                  row={(x) => {
                    const next = (
                      { Applied: 'Interview', Interview: 'Offered', Offered: 'Accepted' } as Record<
                        string,
                        string
                      >
                    )[x.state]
                    const actions =
                      x.state === 'Pending' && x.by !== actor.id && review
                        ? ['Approved', 'Rejected']
                        : writable && next
                          ? [next, 'Rejected']
                          : writable &&
                              x.state === 'Approved' &&
                              ['Payroll', 'Advances'].includes(x.kind)
                            ? ['Paid']
                            : []
                    return (
                      <tr key={x.id}>
                        <td>{get(h.people, x.employee)?.name || x.name}</td>
                        <td>{x.period || x.date}</td>
                        <td>
                          <details>
                            <summary>
                              {x.kind === 'Payroll'
                                ? cash(+x.net)
                                : x.category || x.position || x.course || x.kind}
                            </summary>
                            <p style={{ whiteSpace: 'normal', minWidth: 200 }}>{describe(x)}</p>
                          </details>
                        </td>
                        <td>
                          {x.state}
                          {x.expiry && x.expiry <= shift(day(), 30) && <em> · Check expiry</em>}
                        </td>
                        <td>
                          {actions.map((action) => (
                            <button
                              key={action}
                              className="link"
                              onClick={() =>
                                save(
                                  (d) => decide(d, actor, x.id, action),
                                  action,
                                  x.state === 'Pending' ? 'approve' : 'post',
                                )
                              }
                            >
                              {action === 'Approved'
                                ? 'Approve'
                                : action === 'Rejected'
                                  ? 'Reject'
                                  : action === 'Paid'
                                    ? 'Mark paid'
                                    : action}
                            </button>
                          ))}
                          {x.state === 'Accepted' && writable && (
                            <button
                              className="link"
                              onClick={() => {
                                hire(x)
                                edit('new')
                              }}
                            >
                              Onboard
                            </button>
                          )}
                          {x.kind === 'Payroll' && canAct(actor, db, 'export') && (
                            <button
                              className="link"
                              onClick={() =>
                                csv(
                                  'Payslip ' + x.code + ' ' + x.period,
                                  Object.entries(x).filter(([k]) => !['id', 'employee'].includes(k)),
                                )
                              }
                            >
                              Payslip CSV
                            </button>
                          )}
                        </td>
                      </tr>
                    )
                  }}
                />
              </section>
            </>
          )}
        </>
      )}
    </div>
  )
}
function describe(x: HrEntry) {
  return Object.entries(x)
    .filter(([k, v]) => !!v && !['employee', 'id', 'kind', 'state'].includes(k))
    .map(([k, v]) => (labels[k] || k) + ' · ' + v)
    .join(' / ')
}
