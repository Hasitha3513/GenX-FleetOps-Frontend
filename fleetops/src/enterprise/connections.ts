import { day, first, shift, round, get, fuelEntry, type Db } from '../domain.ts'
import { can, entry, ensure, records, record, type Entry } from './access.ts'
import { isClosed } from './periods.ts'
import { feature, sheet, unique, total } from './workflow.ts'
import { observationFeatures } from './observations.ts'

const moment = (t: string) => Date.parse(t + (/T\d\d:\d\d$/.test(t) ? ':00' : '') + '+05:30')
const nextDate = (r: Entry) =>
  r.frequency === 'Daily'
    ? shift(r.due, 1)
    : r.frequency === 'Weekly'
      ? shift(r.due, 7)
      : first(r.due, 1).slice(0, 8) +
        String(Math.min(+r.due.slice(-2), +shift(first(r.due, 2), -1).slice(-2))).padStart(2, '0')
export function queueAttempt(d: Db, e: Entry) {
  const job = entry(d, e.delivery)!
  ensure(
    job.due <= day() && !['Delivered', 'Escalated'].includes(job.state),
    'Not due, escalated or already delivered',
  )
  const attempts = records(d, 'attempt').filter((x) => x.delivery === job.id)
  e.attempt = String(attempts.length)
  e.recipient = job.recipient
  e.channel = job.channel
  e.sentAt = new Date().toISOString()
  if (e.outcome === 'Failure') {
    e.state = job.state = attempts.length >= 3 ? 'Escalated' : 'Failed'
    if (job.state === 'Escalated') job.escalatedTo = d.manager
    return
  }
  e.state = job.state = 'Delivered'
  job.receipt = e.receipt
  job.nextDue = nextDate(job)
  job.message = job.report + ' · ' + job.due + ' · ' + job.recipient
  if (
    !records(d, 'delivery').some(
      (x) =>
        x.project === job.project &&
        x.report === job.report &&
        x.recipient.toLowerCase() === job.recipient.toLowerCase() &&
        x.due === job.nextDue &&
        x.channel === job.channel,
    )
  )
    d.office!.entries.unshift({
      id: crypto.randomUUID(),
      kind: 'delivery',
      by: job.by,
      date: day(),
      project: job.project,
      recipient: job.recipient,
      frequency: job.frequency,
      channel: job.channel,
      report: job.report,
      due: job.nextDue,
      state: 'Scheduled',
    })
}
export function batchLines(d: Db, b: Entry) {
  return records(d, 'exportLine').filter((x) => x.batch === b.id)
}
export const connections = [
  feature(
    'signals',
    'pair',
    'Pair a device',
    'Register a unique local device identifier. GPS needs a vehicle. Instruments use the project tank or run selected on the ticket.',
    'ref:text:Device_ID type:GPS|Pump|Tank|Weighbridge project:project vehicle?:vehicle interval:int:Expected_minutes',
    (d, e) => {
      unique(records(d, e.kind), e)
      ensure(+e.interval > 0, 'Enter the expected sampling interval')
      if (e.type === 'GPS')
        ensure(
          !!e.vehicle &&
            get(d.vehicles, e.vehicle).project === e.project &&
            !records(d, e.kind).some(
              (x) => x.id !== e.id && x.vehicle === e.vehicle && x.type === 'GPS',
            ),
          'Pair one GPS to a vehicle at this project',
        )
    },
  ),
  feature(
    'signals',
    'telemetry',
    'GPS and engine readings',
    'Import JSON or enter one local device sample. Only new readings update the route. Repeated and delayed packets remain in the receipt log.',
    'device:@pair sequence:int timestamp:datetime-local lat:decimal lng:decimal speed:num km:num hours:num litres:num',
    (d, e, a) => {
      const dev = entry(d, e.device)!
      ensure(
        dev.type === 'GPS' && get(d.vehicles, dev.vehicle).project === dev.project,
        'Check the paired GPS and site',
      )
      e.vehicle = dev.vehicle
      const t = moment(e.timestamp)
      ensure(
        Number.isFinite(t) && t <= Date.now() && Math.abs(+e.lat) <= 90 && Math.abs(+e.lng) <= 180,
        'Check timestamp or coordinates',
      )
      const history = records(d, e.kind).filter(
        (x) => x.device === dev.id && x.id !== e.id && x.state !== 'Repeated',
      )
      if (history.some((x) => +x.sequence === +e.sequence || x.timestamp === e.timestamp)) {
        e.state = 'Repeated'
        return
      }
      const last = history.find((x) => x.state === 'Accepted')
      if (last && (t <= moment(last.timestamp) || +e.sequence <= +last.sequence)) {
        e.state = 'Delayed'
        return
      }
      const previous = records(d, 'position').find(
        (x) => x.vehicle === e.vehicle && x.timestamp >= e.timestamp,
      )
      if (previous) {
        e.state = 'Delayed'
        return
      }
      e.gap = String(last ? Math.max(0, +e.sequence - +last.sequence - 1) : 0)
      e.state = 'Accepted'
      const p = record(d, a, 'position', {
        vehicle: e.vehicle,
        device: e.device,
        project: e.project,
        source: e.id,
        timestamp: e.timestamp,
        lat: e.lat,
        lng: e.lng,
        speed: e.speed,
        km: e.km,
        hours: e.hours,
        litres: e.litres,
        braking: 'Normal',
        idle: '0',
        pto: '0',
        date: e.timestamp.slice(0, 10),
      })
      observationFeatures.find((x) => x.key === 'position')!.submit!(d, p, a)
      e.position = p.id
    },
    '',
    undefined,
    (d) => [
      sheet(
        'Paired route health',
        'Device|Vehicle|Last local reading|KM|Hours|Missing packets|Signal',
        records(d, 'pair')
          .filter((x) => x.type === 'GPS')
          .map((x) => {
            const xs = records(d, 'telemetry').filter(
                (t) => t.device === x.id && t.state === 'Accepted',
              ),
              last = xs[0]
            return [
              x.ref,
              get(d.vehicles, x.vehicle)?.assetLabel! || '—',
              last?.timestamp || '—',
              last?.km || '—',
              last?.hours || '—',
              total(xs, 'gap'),
              !last || Date.now() - moment(last.timestamp) > +x.interval * 60000 ? 'Missing' : 'Recent',
            ]
          }),
      ),
    ],
  ),
  feature(
    'signals',
    'measurement',
    'Instrument tickets',
    'Enter a net weighbridge load in kg, pump litres or a project tank dip. A different reviewer confirms every ticket before posting. Pump fills require price and capacity.',
    'device:@pair ref:text:Ticket_ID measured:positive run?:run price?:positive capacity?:positive override?:positive reason?:text:Override_reason',
    (d, e) => {
      const device = entry(d, e.device)!
      ensure(device.type !== 'GPS' && e.project === device.project, 'Select an instrument for this site')
      ensure(
        !records(d, e.kind).some((x) => x.id !== e.id && x.ref === e.ref && x.device === e.device),
        'Duplicate device ticket',
      )
      ensure(!e.override || e.reason, 'Explain the override')
      e.instrument = device.type
      e.effective = e.override || e.measured
      if (device.type !== 'Tank') {
        const r = get(d.runs, e.run)
        ensure(r && r.project === device.project && r.state !== 'Cancelled', 'Choose a matching run')
        e.vehicle = r.vehicle
        e.owner = r.owner
        if (device.type === 'Pump')
          ensure(e.price && e.capacity && +e.effective <= +e.capacity, 'Check pump price and capacity')
      }
    },
    'Pending>Verified',
    (d, e, a) => {
      ensure(
        can(a, d, e.instrument === 'Weighbridge' ? 'dispatch' : 'energy'),
        'Instrument approval requires the receiving workspace',
      )
      ensure(!e.posted && !isClosed(d, day().slice(0, 7), e.project), 'Already posted or closed')
      const p = get(d.projects, e.project),
        v = +e.effective
      if (e.instrument === 'Tank') {
        ensure(v <= p.cap, 'Above tank capacity')
        const dip = record(
          d,
          a,
          'dip',
          {
            project: e.project,
            book: String(p.level),
            dip: e.effective,
            variance: String(round(v - p.level)),
            ticket: e.id,
          },
          'Verified',
        )
        e.posted = dip.id
      } else {
        const r = get(d.runs, e.run)
        ensure(
          r.state !== 'Cancelled' && !isClosed(d, day(r.start).slice(0, 7), r.project),
          'Cancelled or closed run',
        )
        if (e.instrument === 'Pump') {
          fuelEntry(d, e.project, r.vehicle, 'Tank', v, +e.price, day(), r.id)
          e.posted = d.fuel[0].id
        } else {
          ensure(!records(d, 'cert').some((x) => x.run === r.id), 'Already certified')
          const ticket = record(d, a, 'load', {
            ref: e.ref,
            run: r.id,
            project: r.project,
            vehicle: r.vehicle,
            driver: r.driver,
            tonnes: String(v / 1000),
            gross: e.effective,
            tare: '0',
            scale: 'Instrument',
            ticket: e.id,
            volume: '0',
          })
          e.posted = ticket.id
        }
      }
    },
  ),
  feature(
    'reports',
    'attempt',
    'Delivery attempts',
    'Record a local receipt for a due reminder. Three failures escalate to the manager. No email or network traffic is sent.',
    'delivery:@delivery outcome:Success|Failure receipt:text:Receipt_or_error',
    queueAttempt,
    '',
    undefined,
    (d) => [
      sheet(
        'Local delivery log',
        'Report|Due|Recipient|Status|Attempts|Receipt or escalation|Next due',
        records(d, 'delivery').map((x) => [
          x.report,
          x.due,
          x.recipient,
          x.state,
          records(d, 'attempt').filter((a) => a.delivery === x.id).length,
          x.receipt || x.escalatedTo || '—',
          x.nextDue || '—',
        ]),
      ),
    ],
  ),
  feature(
    'finance',
    'ack',
    'Accounting and payroll receipts',
    'Import line responses or select a locally frozen line. Only rejected or pending lines can be retried. No funds or payroll postings are transmitted.',
    'line:@exportLine ref outcome:Accepted|Rejected message',
    (d, e) => {
      const x = entry(d, e.line)!
      ensure(x.state !== 'Accepted', 'Already accepted')
      unique(records(d, e.kind), e)
      x.state = e.outcome
      x.lastReceipt = e.ref
      x.attempts = String(Number(x.attempts || 0) + 1)
      e.batch = x.batch
    },
    '',
    undefined,
    (d) => [
      sheet(
        'Batch reconciliation',
        'Batch|Month|Unit|Frozen|Accepted|Rejected|Pending|Difference',
        records(d, 'batchExport').flatMap((b) =>
          ['LKR', 'Hours'].map((unit) => {
            const lines = batchLines(d, b).filter((x) => x.unit === unit)
            const by = (state: string) =>
              round(
                total(
                  lines.filter((x) => x.state === state),
                  'value',
                ),
              )
            const frozen = +(unit === 'LKR' ? b.cost : b.hours)
            return [
              b.id,
              b.month,
              unit,
              frozen,
              by('Accepted'),
              by('Rejected'),
              by('Pending'),
              round(frozen - total(lines, 'value')),
            ]
          }),
        ),
      ),
      sheet(
        'Pending and rejected only',
        'Line ID|Batch|Reference|Unit|Value|State|Attempts',
        records(d, 'exportLine')
          .filter((x) => x.state !== 'Accepted')
          .map((x) => [x.id, x.batch, x.ref, x.unit, x.value, x.state, x.attempts || 0]),
      ),
    ],
  ),
  feature(
    'finance',
    'exportLine',
    'Frozen export lines',
    'Generated by Accounting & payroll. Use Accounting and payroll receipts to acknowledge individual rows.',
    '',
    undefined,
    '',
    undefined,
    (d) => [
      sheet(
        'All lines',
        'ID|Batch|Reference|Units|Amount|State|Last receipt',
        records(d, 'exportLine').map((x) => [
          x.id,
          x.batch,
          x.ref,
          x.unit,
          x.value,
          x.state,
          x.lastReceipt || '—',
        ]),
      ),
    ],
  ),
]
