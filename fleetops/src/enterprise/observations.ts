import { openSignals } from './reporting.ts'
import { day, shift, get, round, stats, type Db, type Vehicle } from '../domain.ts'
import { records, ensure, type Entry } from './access.ts'
import { feature, sheet } from './workflow.ts'
import { budget } from './finance.ts'
export function distance(lat: number, lng: number, baseLat: number, baseLng: number) {
  const rad = Math.PI / 180
  const a =
    Math.sin(((lat - baseLat) * rad) / 2) ** 2 +
    Math.cos(lat * rad) * Math.cos(baseLat * rad) * Math.sin(((lng - baseLng) * rad) / 2) ** 2
  return round(12742000 * Math.asin(Math.min(1, Math.sqrt(a))))
}
export const readings = (d: Db, id: string) =>
  records(d, 'position')
    .filter((x) => x.vehicle === id)
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
function coordinate(_: Db, e: Entry) {
  ensure(Math.abs(+e.lat) <= 90 && Math.abs(+e.lng) <= 180, 'Check latitude and longitude')
}
export function risk(d: Db, v: Vehicle) {
  const history = records(d, 'rescue')
    .filter((x) => x.vehicle === v.id)
    .map((x) => Date.parse(x.start))
    .sort((a, b) => a - b)
  const deltas = history.slice(1).map((x, i) => (x - history[i]) / 86400000)
  const estimate = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length
  const prior = deltas.slice(0, -1)
  return [
    v.assetLabel!,
    history.length,
    deltas.length >= 2
      ? shift(day(new Date(history.at(-1)!)), Math.max(1, Math.round(estimate(deltas))))
      : 'Need 3 failures',
    prior.length ? round(Math.abs(deltas.at(-1)! - estimate(prior))) : '—',
    prior.length ? round(Math.abs(deltas.at(-1)! - 30)) : '—',
  ]
}
export function alerts(d: Db) {
  return openSignals(d).map((x) => [x.name, x.when, x.reason])
}
const doc = (type: string) =>
  feature(
    'reports',
    type.toLowerCase() + 'Report',
    type + ' report',
    'Current documents and due dates from Safety.',
    '',
    undefined,
    '',
    undefined,
    (d) => [
      sheet(
        type + ' deadlines',
        'Vehicle|Document|Expiry|Owner|Status',
        records(d, 'document')
          .filter((x) => x.type === type && x.state !== 'Renewed')
          .map((x) => [
            get(d.vehicles, x.vehicle)?.assetLabel! || '',
            x.ref,
            x.expires,
            x.responsible,
            x.expires < day() ? 'Expired' : 'Valid',
          ]),
      ),
    ],
  )
export const observationFeatures = [
  feature(
    'signals',
    'fence',
    'Project geofences',
    'Set a circular boundary for incoming sample locations. Coordinates use decimal degrees.',
    'project:project lat:decimal:Latitude lng:decimal:Longitude radius:positive:Radius_metres speed:positive:Speed_limit',
    coordinate,
  ),
  feature(
    'signals',
    'position',
    'Device samples',
    'Enter a simulated reading to update tracking, compare the meter and check the site boundary. Use site local time.',
    'vehicle:vehicle timestamp:datetime-local lat:decimal lng:decimal speed:num km:num hours:num pto:num litres:num braking:Normal|Harsh idle:num:Idle_minutes',
    (d, e) => {
      coordinate(d, e)
      const old = readings(d, e.vehicle).find((x) => x.id !== e.id)
      ensure(!old || e.timestamp > old.timestamp, 'Choose a later timestamp')
      const f = records(d, 'fence').find((x) => x.project === e.project),
        v = get(d.vehicles, e.vehicle)
      e.offset = String(round(+(v.unit === 'KM' ? e.km : e.hours) - v.meter))
      e.zone = !f
        ? 'Unconfigured'
        : distance(+e.lat, +e.lng, +f.lat, +f.lng) > +f.radius
          ? 'Outside'
          : 'Inside'
      e.flags = [
        e.zone === 'Outside' && 'Outside boundary',
        f && +e.speed > +f.speed && 'Speed',
        e.braking === 'Harsh' && 'Braking',
        +e.idle > 30 && 'Idle',
        old && +old.litres - +e.litres > 30 && 'Fuel drop',
        Math.abs(+e.offset) > 20 && 'Meter variance',
      ]
        .filter(Boolean)
        .join(' · ')
    },
    '',
    undefined,
    (d) => [
      sheet(
        'Device health · simulation',
        'Vehicle|Last reading|Offset|Zone|Health',
        d.vehicles.map((v) => {
          const p = readings(d, v.id)[0]
          return [
            v.assetLabel!,
            p?.timestamp || 'No signal',
            p?.offset || '—',
            p?.zone || '—',
            !p || Date.now() - Date.parse(p.timestamp + ':00+05:30') > 900000 ? 'Check feed' : 'Recent',
          ]
        }),
      ),
    ],
  ),
  feature(
    'signals',
    'event',
    'Event reviews',
    'Select a specific source event. Saving the decision closes only that alert and keeps its evidence.',
    'source:signal result:Confirmed|False_alarm|Inconclusive notes action',
    (d, e, a) => {
      const item = openSignals(d).find((x) => x.id === e.source)
      ensure(item, 'Already closed or unavailable')
      Object.assign(e, {
        project: item.project || a.project,
        vehicle: item.vehicle || '',
        ref: item.name,
        sourceType: item.kind,
        reviewedBy: a.name,
        state: 'Closed',
      })
    },
    '',
    undefined,
    (d) => [
      sheet('Open signals', 'Source|When|Reason', alerts(d)),
      sheet('Review outcomes', 'Reviewed|Confirmed|False alarms', [
        [
          records(d, 'event').length,
          records(d, 'event').filter((x) => x.result === 'Confirmed').length,
          records(d, 'event').filter((x) => x.result === 'False_alarm').length,
        ],
      ]),
    ],
  ),
  feature(
    'signals',
    'forecast',
    'Reliability forecast',
    'The mean interval between breakdowns predicts the next inspection. Backtest uses the most recent failure as a holdout. Errors are in days.',
    '',
    undefined,
    '',
    undefined,
    (d) => [
      sheet(
        'Failure forecast · estimate only',
        'Vehicle|Failures|Estimated next|Mean error|30d baseline error',
        d.vehicles.map((v) => risk(d, v)),
      ),
    ],
  ),
  feature(
    'reports',
    'summary',
    'Report dashboard',
    'Review operations and follow the originating record in the relevant workflow.',
    '',
    undefined,
    '',
    undefined,
    (d) => [
      sheet(
        'Operating performance',
        'Plate|KM|HR|Revenue|Cost|Profit',
        d.vehicles.map((v) => {
          const s = stats(d, { vehicle: v.id })
          return [v.assetLabel!, s.km, s.hr, s.revenue, s.cost, s.profit]
        }),
      ),
      sheet('Follow-up', 'Record|When|Reason', alerts(d)),
    ],
  ),
  feature(
    'reports',
    'runReport',
    'Running details',
    'Runs by project and starting day.',
    '',
    undefined,
    '',
    undefined,
    (d) => [
      sheet(
        'Run history',
        'Run|Vehicle|Driver|Start|End|Status',
        d.runs.map((r) => [
          r.id,
          get(d.vehicles, r.vehicle)?.assetLabel! || '—',
          get(d.drivers, r.driver)?.name || '—',
          r.start,
          r.end || '—',
          r.state,
        ]),
      ),
    ],
  ),
  feature(
    'reports',
    'signalReport',
    'Abnormal detections',
    'Review each originating alert under Telematics.',
    '',
    undefined,
    '',
    undefined,
    (d) => [sheet('Outstanding signals', 'Source|When|Reason', alerts(d))],
  ),
  doc('Fitness'),
  doc('Emission'),
  doc('Insurance'),
  doc('Licence'),
  feature(
    'reports',
    'company',
    'Company report',
    'Separate owned vehicles and each hire provider.',
    '',
    undefined,
    '',
    undefined,
    (d) => [
      sheet(
        'Fleet by provider',
        'Company|Vehicles|KM|HR|Revenue|Cost',
        [{ name: 'FleetOps', id: '' }, ...d.owners].map((o) => {
          const list = d.vehicles.filter((x) => x.owner === o.id),
            s = list.map((v) => stats(d, { vehicle: v.id }))
          return [
            o.name,
            list.length,
            ...(['km', 'hr', 'revenue', 'cost'] as const).map((k) =>
              round(s.reduce((n, x) => n + x[k], 0)),
            ),
          ]
        }),
      ),
    ],
  ),
  feature(
    'reports',
    'project',
    'Project profit',
    'Historical project performance and current budget commitments.',
    '',
    undefined,
    '',
    undefined,
    (d) => [
      sheet(
        'Projects',
        'Project|Charges|Spend|Contribution|Budget left',
        d.projects.map((p) => {
          const b = budget(d, p.id),
            s = stats(d, { project: p.id })
          return [p.name, s.revenue, b.spent, round(s.revenue - b.spent), b.available]
        }),
      ),
    ],
  ),
  feature(
    'reports',
    'location',
    'Current location',
    'Current allocation and last simulated position, independent of historical project profitability.',
    '',
    undefined,
    '',
    undefined,
    (d) => [
      sheet(
        'Current positions',
        'Vehicle|Project|Site|Latitude|Longitude',
        d.vehicles
          .filter((v) => !v.project || get(d.projects, v.project))
          .map((v) => {
            const p = get(d.projects, v.project),
              e = readings(d, v.id)[0]
            return [v.assetLabel!, p?.name || 'Unassigned', p?.site || '—', e?.lat || '—', e?.lng || '—']
          }),
      ),
    ],
  ),
  feature(
    'reports',
    'delivery',
    'Report outbox',
    'Schedule an occurrence and record a local success or failure in Delivery attempts. The next occurrence is queued on success. No email leaves this browser.',
    'report:Fleet|Fuel|Hire|Approvals recipient frequency:Daily|Weekly|Monthly due:date channel:Email|In_app',
    (d, e) => {
      ensure(
        !records(d, e.kind).some(
          (x) =>
            x.id !== e.id &&
            x.project === e.project &&
            x.report === e.report &&
            x.recipient.toLowerCase() === e.recipient.toLowerCase() &&
            x.due === e.due &&
            x.channel === e.channel,
        ),
        'Already scheduled',
      )
      e.state = e.due > day() ? 'Scheduled' : 'Pending'
    },
    '',
    undefined,
    (d) => [
      sheet(
        'Due in this workspace',
        'Report|Due|Recipient|Channel|Status',
        records(d, 'delivery')
          .filter((x) => x.due <= day() && x.state !== 'Delivered')
          .map((x) => [x.report, x.due, x.recipient, x.channel, x.state]),
      ),
    ],
  ),
  feature(
    'reports',
    'privacy',
    'Privacy policy preview',
    'Keep location and document records within the selected audience. Administrator access is retained.',
    'resource:Location|Document audience:Supervisor|Executive|Analyst|Technician retention:int:Retention_days export:Allow|Deny',
    (_, e, a) =>
      ensure(
        a.role === 'Administrator' && +e.retention > 0,
        'Administrator and a retention period required',
      ),
  ),
]
