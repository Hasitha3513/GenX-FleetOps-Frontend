import { useState } from 'react'
import { get, day, type Project } from '../../domain'
import {
  Heading,
  Input,
  Field,
  Select,
  SearchBox,
  Metrics,
  Export,
  csv,
  num,
  hit,
  useApp,
} from '../../components/ui'
import { canAct } from '../../enterprise/access'
import {
  act,
  currentDuty,
  duties,
  eligibleFor,
  live,
  remaining,
  requestTransfer,
  setRouting,
  type Transfer,
  type Routing,
  type Action,
  type Draft,
  type directory,
} from '../../enterprise/exchange'
import '../../enterprise/company.css'
import '../../enterprise/exchange.css'
type Sites = ReturnType<typeof directory>
const labels = {
  request: 'Request or offer stock',
  approve: 'Approve for this project',
  dispatch: 'Dispatch from this project',
  receive: 'Confirm incoming quantities',
}
export function TransferRules({ p }: { p: Project }) {
  const { db, actor, save, go } = useApp()
  const records = db.transfers?.filter((t) => live(t) && [t.source, t.destination].includes(p.id)) || []
  return (
    <section className="card cpBox">
      <h2>Transfer responsibilities · {p.name}</h2>
      <p>
        Select the people responsible at this site. The receiving project approves first, then the
        sending project. Both approvals must be independent of the requester and each other. Dispatch and
        receipt need different people.
      </p>
      <form
        className="cpGrid"
        onSubmit={(e) => {
          e.preventDefault()
          const r = Object.fromEntries(new FormData(e.currentTarget)) as Routing
          save((d) => setRouting(d, actor, p.id, r), 'Transfer responsibilities saved')
        }}
      >
        {duties.map((k) => (
          <Field key={k} label={labels[k]}>
            <Select label={labels[k]} name={k} required defaultValue={p.routing?.[k] || ''}>
              <option value="">Select staff</option>
              {db
                .office!.accounts.filter((x) => eligibleFor(db, x, p.id, k))
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} · {a.role}
                  </option>
                ))}
            </Select>
          </Field>
        ))}
        <p className="cpWide muted">
          Assignments apply immediately to pending steps. Prior decisions remain in history. Grant
          Project transfers and the relevant action in Access & identity.
        </p>
        <div className="cpWide cpActions">
          <button className="primary">Save responsibilities</button>
          <button type="button" className="outline" onClick={() => go('access')}>
            Manage staff
          </button>
          <button type="button" className="outline" onClick={() => go('transfers', p.id)}>
            Open transfers · {records.length} active
          </button>
        </div>
      </form>
    </section>
  )
}
function NewTransfer({ sites, initial, done }: { sites: Sites; initial: string; done: () => void }) {
  const { save, actor } = useApp()
  const [mode, setMode] = useState<Draft['mode']>('Request'),
    [kind, setKind] = useState<Draft['kind']>('Stock')
  const local = sites.filter((s) => s.request)
  const [home, setHome] = useState(local.find((s) => s.id === initial)?.id || local[0]?.id || ''),
    [other, setOther] = useState(''),
    [from, setFrom] = useState(''),
    [to, setTo] = useState(''),
    [item, setItem] = useState('')
  const [src, dst] =
    mode === 'Request' ? [get(sites, other), get(sites, home)] : [get(sites, home), get(sites, other)]
  const tank = src?.tanks.find((t) => t.id === from),
    fuel = kind === 'Fuel',
    items = src?.stores.find((s) => s.id === from)?.items || []
  const selected = items.find((x) => x.part + '/' + x.lot === item)
  const clear = () => {
    setFrom('')
    setTo('')
    setItem('')
  }
  const locations = (p: Sites[number] | undefined, sending: boolean) =>
    fuel
      ? p?.tanks
          .filter((t) => (sending ? t.level > 0 : t.grade === tank?.grade && t.free > 0))
          .map((t) => ({
            id: t.id,
            name:
              t.name +
              ' · ' +
              t.grade +
              ' · ' +
              num(sending ? t.level : t.free) +
              (sending ? ' L stored' : ' L free'),
          }))
      : p?.stores
  const capacity = dst?.tanks.find((t) => t.id === to)?.free
  return (
    <section className="card cpBox">
      <h2>{mode === 'Request' ? 'Request from another project' : 'Offer to another project'}</h2>
      <form
        className="cpGrid"
        onSubmit={async (e) => {
          e.preventDefault()
          const data = new FormData(e.currentTarget)
          if (
            await save(
              (d) =>
                requestTransfer(d, actor, {
                  source: src!.id,
                  destination: dst!.id,
                  from,
                  to,
                  mode,
                  kind,
                  part: selected?.part || '',
                  lot: selected?.lot || '',
                  qty: Number(data.get('quantity')),
                  reason: String(data.get('reason')),
                  due: String(data.get('due')),
                }),
              'Sent for destination approval',
            )
          )
            done()
        }}
      >
        <Field label="Direction">
          <Select
            label="Direction"
            value={mode}
            onChange={(e) => {
              setMode(e.target.value as Draft['mode'])
              clear()
            }}
          >
            <option value="Request">Request incoming</option>
            <option value="Offer">Send outgoing</option>
          </Select>
        </Field>
        <Field label="Resource">
          <Select
            label="Resource"
            value={kind}
            onChange={(e) => {
              setKind(e.target.value as Draft['kind'])
              clear()
            }}
          >
            <option value="Stock">Items & lubricants</option>
            <option value="Fuel">Fuel · litres</option>
          </Select>
        </Field>
        <Field label="My project">
          <Select
            label="My project"
            required
            value={home}
            onChange={(e) => {
              setHome(e.target.value)
              setOther('')
              clear()
            }}
          >
            {local.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={mode === 'Request' ? 'Supplying project' : 'Receiving project'}>
          <Select
            label="Partner project"
            required
            value={other}
            onChange={(e) => {
              setOther(e.target.value)
              clear()
            }}
          >
            <option value="">Choose project</option>
            {sites
              .filter((p) => p.id !== home)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
          </Select>
        </Field>
        <Field label={'From · ' + (src?.name || 'Source')}>
          <Select
            label="Source location"
            value={from}
            required
            onChange={(e) => {
              setFrom(e.target.value)
              setTo('')
              setItem('')
            }}
          >
            <option value="">Select source</option>
            {locations(src, true)?.map((x) => (
              <option value={x.id} key={x.id}>
                {x.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={'To · ' + (dst?.name || 'Destination')}>
          <Select
            label="Destination location"
            required
            value={to}
            onChange={(e) => setTo(e.target.value)}
          >
            <option value="">Select destination</option>
            {locations(dst, false)?.map((x) => (
              <option value={x.id} key={x.id}>
                {x.name}
              </option>
            ))}
          </Select>
        </Field>
        {!fuel && (
          <Field label="Item and lot">
            <Select label="Item and lot" required value={item} onChange={(e) => setItem(e.target.value)}>
              <option value="">Choose available stock</option>
              {items.map((x) => (
                <option key={x.part + '/' + x.lot} value={x.part + '/' + x.lot}>
                  {x.name} · {num(x.qty)} free
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Input
          type="number"
          name="quantity"
          label={fuel ? 'Litres' : 'Quantity in stock units'}
          min=".01"
          max={fuel ? Math.min(tank?.level || 0, capacity || 0) : selected?.qty || 0}
        />
        <Input type="date" label="Needed by (optional)" required={false} name="due" min={day()} />
        <Input name="reason" label="Purpose / reference" maxLength={220} />
        <p className="muted cpWide">
          {fuel
            ? 'Only tanks with matching, specified grades can transfer fuel. Set each main grade in Fuel storage.'
            : 'Only available, unexpired stock is listed. Packaged oils use their inventory unit.'}{' '}
          Only sites with saved responsibilities are listed. Approval does not reserve stock.
        </p>
        <div className="cpActions cpWide">
          <button className="primary">Submit for approval</button>
          <button type="button" className="outline" onClick={done}>
            Cancel
          </button>
        </div>
      </form>
    </section>
  )
}
function Ticket({ t, names }: { t: Transfer; names: Map<string, string> }) {
  const { db, actor, save } = useApp(),
    pending = currentDuty(t)
  const mine = pending && get(db.projects, pending[0])?.routing?.[pending[1]] === actor.id
  const [action, choose] = useState<Action | null>(null)
  const qty = (n: number) => num(n) + (t.kind === 'Fuel' ? ' L' : ' units')
  const options: Action[] = []
  if (mine && pending && canAct(actor, db, pending[1] === 'approve' ? 'approve' : 'post')) {
    if (pending[1] === 'approve') options.push('Approve', 'Reject')
    else options.push(pending[1] === 'dispatch' ? 'Dispatch' : 'Receive')
  }
  if (pending && t.state !== 'In transit' && actor.id === t.maker && canAct(actor, db, 'post'))
    options.push('Cancel')
  return (
    <section className="card cpBox trTicket">
      <div className="cpLine">
        <small>
          {t.ref} · {t.mode}
        </small>
        <span className="cpStage">{t.state}</span>
      </div>
      <h2>
        {t.title} · {qty(t.qty)}
      </h2>
      <p>
        {t.origin} → {t.target}
      </p>
      <p>
        {t.reason} {t.due && <b> · Due {t.due}</b>}
      </p>
      {pending && <div className="trNext">Next · {names.get(t.id) || 'Assignment required'}</div>}
      {(t.state === 'In transit' || t.state === 'Received') && (
        <p>
          Received {qty(t.received)} · In transit {qty(remaining(t))}
        </p>
      )}
      <details>
        <summary>Transfer history · {t.events.length}</summary>
        {t.events.map((x, i) => (
          <p key={i}>
            <b>
              {x.action} {x.amount ? qty(x.amount) : ''} · {x.name}
            </b>
            <br />
            {new Date(x.at).toLocaleString('en-GB', { timeZone: 'Asia/Colombo' })} · {x.note}
          </p>
        ))}
      </details>
      <div className="cpActions">
        {options.map((x) => (
          <button
            key={x}
            className={x === 'Reject' || x === 'Cancel' ? 'outline' : 'primary'}
            onClick={() => choose(x)}
          >
            {x}
          </button>
        ))}
      </div>
      {action && options.includes(action) && (
        <form
          key={action}
          className="cpGrid"
          onSubmit={async (e) => {
            e.preventDefault()
            const data = new FormData(e.currentTarget)
            if (
              await save(
                (d) =>
                  act(
                    d,
                    actor,
                    t.id,
                    action,
                    String(data.get('note')),
                    Number(data.get('received')),
                    Number(data.get('rate')),
                  ),
                action + ' recorded',
                ['Approve', 'Reject'].includes(action) ? 'approve' : 'post',
              )
            )
              choose(null)
          }}
        >
          {action === 'Receive' && (
            <Input
              type="number"
              min=".01"
              max={remaining(t)}
              label="Actual quantity received"
              name="received"
            />
          )}
          {action === 'Dispatch' && t.kind === 'Fuel' && t.from === 'main' && (
            <Input type="number" name="rate" label="Dispatch value (LKR per litre)" min=".01" />
          )}
          <Input
            name="note"
            label={
              action === 'Dispatch'
                ? 'Dispatch note / waybill'
                : action === 'Receive'
                  ? 'Delivery reference'
                  : 'Decision note'
            }
          />
          <div className="cpActions">
            <button className="primary">Confirm {action.toLowerCase()}</button>
            <button type="button" className="outline" onClick={() => choose(null)}>
              Back
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
export function TransferDesk({
  sites,
  initial,
  names,
}: {
  sites: Sites
  initial: string
  names: Map<string, string>
}) {
  const { db, actor, go } = useApp(),
    [adding, add] = useState(false),
    [filter, set] = useState('All'),
    [query, search] = useState('')
  const [project, select] = useState(initial)
  const rows = (db.transfers || []).filter(
    (t) => !project || [t.source, t.destination].includes(project),
  )
  const mine = (t: Transfer) => {
    const next = currentDuty(t)
    return next && get(db.projects, next[0])?.routing?.[next[1]] === actor.id
  }
  const list = rows.filter(
    (t) =>
      (filter === 'All' ||
        (filter === 'My actions' && mine(t)) ||
        (filter === 'Open' && live(t)) ||
        t.state === filter) &&
      hit(query, t.ref, t.title, t.origin, t.target, t.reason),
  )
  return (
    <div className="company transfers">
      <Heading
        title="Project transfers"
        sub="Request or offer stock. Both projects approve before dispatch. Confirm each arrival separately."
      >
        {actor.role === 'Administrator' && (
          <button className="outline" onClick={() => go('settings', 'projects')}>
            Assign responsibilities
          </button>
        )}
        {sites.length > 0 && (
          <button className="primary" onClick={() => add(!adding)}>
            New transfer
          </button>
        )}
      </Heading>
      <Metrics
        items={[
          ['My actions', rows.filter(mine).length],
          ['Awaiting approval', rows.filter((t) => t.state.endsWith('review')).length],
          ['In transit', rows.filter((t) => t.state === 'In transit').length],
          ['Received', rows.filter((t) => t.state === 'Received').length],
        ]}
      />
      {!sites.length && (
        <p className="muted">
          Only designated requesters can start transfers. Configure each site under Settings → Company
          projects → Transfers. Use Access & identity to switch staff profiles.
        </p>
      )}
      {adding && (
        <NewTransfer
          sites={sites}
          initial={project}
          done={() => {
            add(false)
            set('All')
            select('')
            search('')
          }}
        />
      )}
      <div className="cpActions">
        <SearchBox hint="Reference, project or item" q={query} set={search} />
        <Select label="Project filter" value={project} onChange={(e) => select(e.target.value)}>
          <option value="">All my projects</option>
          {db.projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
        <Select label="Transfer status" value={filter} onChange={(e) => set(e.target.value)}>
          {[
            'All',
            'My actions',
            'Open',
            'Destination review',
            'Source review',
            'Approved',
            'In transit',
            'Received',
            'Rejected',
            'Cancelled',
          ].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </Select>
        {canAct(actor, db, 'export') && (
          <Export
            onClick={() =>
              csv('Project transfers', [
                [
                  'Reference',
                  'Source',
                  'Destination',
                  'Resource',
                  'Quantity',
                  'Received',
                  'In transit',
                  'State',
                  'Purpose',
                  'Needed by',
                ],
                ...list.map((t) => [
                  t.ref,
                  t.origin,
                  t.target,
                  t.title,
                  t.qty,
                  t.received,
                  t.state === 'In transit' ? remaining(t) : 0,
                  t.state,
                  t.reason,
                  t.due,
                ]),
              ])
            }
          />
        )}
      </div>
      <div className="trList">
        {list.map((t) => (
          <Ticket key={t.id + t.events.length} t={t} names={names} />
        ))}
      </div>
      {!list.length && <p>No transfers match this view.</p>}
    </div>
  )
}
