import { day, get, round, type Db, type Vehicle } from '../domain.ts'
import { entry, ensure, records } from './access.ts'
import { feature, sheet, total, unique } from './workflow.ts'
const stops = (d: Db, id: string) =>
  records(d, 'stop')
    .filter((x) => x.route === id)
    .sort((a, b) => +a.sequence - +b.sequence)
const stamp = (date: string) => Date.parse(date + '+05:30')
export function backtest(d: Db, v: Vehicle, horizon = 30) {
  const times = records(d, 'rescue')
    .filter((x) => x.vehicle === v.id)
    .map((x) => Date.parse(x.start))
    .filter((t) => Number.isFinite(t) && t <= Date.now())
    .sort((a, b) => a - b)
  const gaps = times.slice(1).map((x, i) => (x - times[i]) / 86400000)
  let error = 0,
    base = 0,
    falseAlerts = 0,
    missed = 0
  const detail: (string | number)[][] = []
  for (let i = 2; i < gaps.length; i++) {
    const forecast = gaps.slice(0, i).reduce((n, x) => n + x, 0) / i,
      actual = gaps[i]
    error += Math.abs(actual - forecast)
    base += Math.abs(actual - 30)
    const flag = forecast <= horizon,
      hit = actual <= horizon
    if (flag && !hit) falseAlerts++
    if (!flag && hit) missed++
    detail.push([
      v.assetLabel!,
      new Date(times[i + 1]).toISOString().slice(0, 10),
      round(forecast),
      round(actual),
      round(Math.abs(actual - forecast)),
      round(Math.abs(actual - 30)),
      flag && !hit ? 'False alarm' : !flag && hit ? 'Missed' : 'Correct',
    ])
  }
  const n = detail.length
  return {
    detail,
    summary: [
      v.assetLabel!,
      times.length,
      n,
      n ? round(error / n) : '—',
      n ? round(base / n) : '—',
      falseAlerts,
      missed,
      !n
        ? 'Insufficient data'
        : error < base
          ? 'Lower error'
          : error === base
            ? 'Tie'
            : 'Baseline better',
    ],
  }
}
export const advanced = [
  feature(
    'dispatch',
    'route',
    'Delivery routes',
    'Create a route, add ordered delivery stops, then open the route to release it. Deliveries require a matching running chart.',
    'ref vehicle:vehicle:Plant driver:driver date:date capacity:positive:Payload_kg',
    (d, e) => {
      unique(records(d, e.kind), e)
      ensure(e.project, 'Assign the plant to a project first')
      ensure(
        !records(d, e.kind).some(
          (x) =>
            x.id !== e.id &&
            x.date === e.date &&
            x.state !== 'Completed' &&
            (x.vehicle === e.vehicle || x.driver === e.driver),
        ),
        'Driver or plant already scheduled that day',
      )
    },
    'Planning>Released',
    (d, e) => {
      const list = stops(d, e.id)
      ensure(
        list.length && list.every((x, i) => +x.sequence === i + 1 && (!i || x.start >= list[i - 1].end)),
        'Add consecutive stops with ordered time windows',
      )
      ensure(get(d.vehicles, e.vehicle).project === e.project, 'Plant has moved')
      e.planned = String(list.length)
      e.payload = String(total(list, 'weight'))
    },
    (d) => [
      sheet(
        'Planned and actual deliveries',
        'Route|Plant|Stop|Destination|kg|Window start|Window end|Actual|Recipient|Outcome',
        records(d, 'route').flatMap((r) =>
          stops(d, r.id).map((s) => [
            r.ref,
            get(d.vehicles, r.vehicle)?.assetLabel || '—',
            s.sequence,
            s.destination,
            +s.weight,
            s.start,
            s.end,
            s.actual || '—',
            s.recipient || '—',
            s.outcome || 'Pending',
          ]),
        ),
      ),
    ],
  ),
  feature(
    'dispatch',
    'stop',
    'Delivery stops',
    'Use consecutive stop numbers starting at 1. Windows must fit the route date and loads must fit the vehicle.',
    'route:@route sequence:int destination weight:positive:Load_kg start:datetime-local end:datetime-local',
    (d, e) => {
      const r = entry(d, e.route)!,
        list = stops(d, e.route)
      ensure(
        r.state === 'Planning' &&
          +e.sequence > 0 &&
          !list.some((x) => x.id !== e.id && +x.sequence === +e.sequence),
        'Choose an open route and unique stop number',
      )
      ensure(
        e.start.startsWith(r.date) && e.end.startsWith(r.date) && stamp(e.start) < stamp(e.end),
        'Invalid time window',
      )
      ensure(total(list, 'weight') <= +r.capacity, 'Payload exceeded')
      e.vehicle = r.vehicle
      e.driver = r.driver
      e.ref = r.ref + ' / ' + e.sequence + ' · ' + e.destination
    },
  ),
  feature(
    'dispatch',
    'proof',
    'Delivery proof',
    'Confirm each stop in order with the actual arrival time, recipient and signed receipt reference. Attach an optional photo.',
    'stop:@stop run:run actual:datetime-local recipient receiptRef photo?:photo',
    (d, e) => {
      const s = entry(d, e.stop)!,
        r = entry(d, s.route)!,
        run = get(d.runs, e.run),
        list = stops(d, r.id)
      ensure(
        r.state === 'Released' && list.find((x) => !x.actual)?.id === s.id,
        'Release the route and complete each stop once in order',
      )
      ensure(
        run.vehicle === r.vehicle &&
          run.driver === r.driver &&
          run.project === r.project &&
          day(run.start) === r.date &&
          run.state !== 'Cancelled' &&
          (!r.run || r.run === run.id),
        'Choose a matching run',
      )
      const t = stamp(e.actual)
      ensure(
        t >= Math.floor(Date.parse(run.start) / 60000) * 60000 &&
          t <= Date.now() &&
          (!run.end || t <= Date.parse(run.end)) &&
          (+s.sequence === 1 || t >= stamp(list[+s.sequence - 2].actual)),
        'Check arrival time against the run and previous stop',
      )
      unique(records(d, e.kind), e, 'receiptRef')
      e.vehicle = r.vehicle
      e.driver = r.driver
      r.run = run.id
      Object.assign(s, {
        actual: e.actual,
        recipient: e.recipient,
        proof: e.id,
        outcome: t > stamp(s.end) ? 'Late' : t < stamp(s.start) ? 'Early' : 'On time',
      })
      if (list.every((x) => x.actual)) r.state = 'Completed'
    },
  ),
  feature(
    'signals',
    'quality',
    'Forecast validation',
    'Each prediction uses earlier failure intervals only. Compare mean absolute error in days with a fixed 30-day baseline. A predicted failure within 30 days counts as an alert. Four breakdowns are needed. No automatic action.',
    '',
    undefined,
    '',
    undefined,
    (d) => {
      const results = d.vehicles.map((v) => backtest(d, v))
      return [
        sheet(
          'Forecast accuracy',
          'Plant|Failures|Tests|Mean error|Baseline error|False alerts|Missed|Result',
          results.map((x) => x.summary),
        ),
        sheet(
          'Later failures',
          'Plant|Failure date|Predicted days|Actual days|Error|Baseline error|Alert',
          results.flatMap((x) => x.detail),
        ),
      ]
    },
  ),
]
