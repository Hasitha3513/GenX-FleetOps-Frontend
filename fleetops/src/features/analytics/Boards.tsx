import { session } from '../../services/storage/preferences.ts'
import { roleName } from '../../enterprise/admin'
import { Trace } from './Trace'
import { useEffect, useMemo, useState } from 'react'
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Bar,
  Tooltip,
  CartesianGrid,
  YAxis,
  XAxis,
} from 'recharts'
import { ArrowUpRight, PanelTop, MapPin, ArrowRight, Pause, Play } from 'lucide-react'
import { day, shift, first, at, stats, eligible } from '../../domain'
import {
  useApp,
  Select,
  Options,
  VehicleOptions,
  short,
  num,
  Table,
  csv,
  Export,
} from '../../components/ui'
import { model, boardsFor, type Name } from '../../enterprise/boards'
import { readings } from '../../enterprise/observations'
import { records, type Entry, can } from '../../enterprise/access'
const palette = ['#2461ed', '#04a889', '#f6a438', '#8154e8']
function Track({ id }: { id: string }) {
  const { db } = useApp(),
    [frame, set] = useState(-1),
    [play, start] = useState(false)
  const points = readings(db, id).reverse()
  const idx = frame === -1 ? points.length - 1 : Math.min(frame, points.length - 1)
  useEffect(() => {
    if (play) {
      const t = setInterval(() => set((i) => (i + 1) % Math.max(points.length, 1)), 850)
      return () => clearInterval(t)
    }
  }, [play, points.length])
  const v = points[idx]
  if (!v)
    return (
      <p className="block">
        No simulated readings. Add device samples under Telematics or select another vehicle.
      </p>
    )
  const loc = (a: Entry, k: string) => {
    const values = points.map((p) => +p[k]),
      m = Math.min(...values),
      h = Math.max(...values)
    return h === m ? 0.5 : (+a[k] - m) / (h - m)
  }
  const x = (p: Entry) => 55 + loc(p, 'lng') * 530,
    y = (p: Entry) => 238 - loc(p, 'lat') * 190
  return (
    <div className="trace">
      <svg viewBox="0 0 640 280" role="img" aria-label="Longitude latitude route replay">
        <defs>
          <pattern id="map-grid" width="45" height="35" patternUnits="userSpaceOnUse">
            <path d="M45 0H0V35" fill="none" stroke="#C4D9E4" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="640" height="280" rx="14" fill="url(#map-grid)" />
        <polyline
          points={points.map((p) => x(p) + ',' + y(p)).join(' ')}
          stroke="#a8c7e4"
          strokeDasharray="4 4"
          strokeWidth="3"
          fill="none"
        />
        <polyline
          points={points
            .slice(0, idx + 1)
            .map((p) => x(p) + ',' + y(p))
            .join(' ')}
          stroke="#215ff2"
          strokeWidth="4"
          fill="none"
        />
        {points.map((p) => (
          <circle
            key={p.id}
            cx={x(p)}
            cy={y(p)}
            r={p === v ? 9 : 4}
            fill={p === v ? '#04a889' : '#215ff2'}
            stroke="white"
            strokeWidth="2"
          />
        ))}
        <text x="20" y="25" fill="#496888" fontSize="12">
          N ↑　 /　 GPS replay · simulated coordinates
        </text>
      </svg>
      <div className="actions">
        <button className="icon" aria-label="Play or pause" onClick={() => start(!play)}>
          {play ? <Pause /> : <Play />}
        </button>
        <input
          aria-label="Replay position"
          type="range"
          min="0"
          max={points.length - 1}
          value={idx}
          onChange={(e) => {
            start(false)
            set(+e.target.value)
          }}
        />
        <MapPin size={16} />
        {v.lat}, {v.lng} · {v.speed} km/h · {v.timestamp}
      </div>
    </div>
  )
}
export function Boards({ arg }: { arg: string }) {
  const { db, go, actor } = useApp(),
    available = boardsFor(actor)
  const name = available.find((k) => k.replace(' ', '-') === arg) || available[0]
  const params = new URLSearchParams(location.search)
  const [month, setM] = useState(() => {
      const stored = session.getItem('board-month')
      const current = day().slice(0, 7)
      return stored && /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(stored) && stored <= current
        ? stored
        : current
    }),
    [site, setSite] = useState(() => session.getItem('board-project') || ''),
    [chosen, select] = useState(params.get('vehicle') || '')
  const project = ['Hire'].includes(name) || !db.projects.some((p) => p.id === site) ? '' : site
  const fleet = db.vehicles.filter((x) => !project || project === x.project)
  const id = fleet.find((v) => v.id === chosen)?.id || fleet[0]?.id || ''
  const board = useMemo(() => model(db, name, project, month, id), [db, name, project, month, id])
  const search = (k: Name) => go('boards', k.replace(' ', '-'))
  const [measure, setMeasure] = useState(0)
  const series = measure ? [measure] : board.series
  const data = (
    board.rank
      ? [...board.rows].sort((a, b) => Number(b[series[0]]) - Number(a[series[0]])).slice(0, 7)
      : board.rows
  ).map((row) => ({
    label: String(row[0]),
    ...Object.fromEntries(series.map((i) => [board.columns[i], row[i]])),
  }))
  const line = ['CEO', 'Vehicle', 'Maintenance', 'Financial'].includes(name)
  const url = (link: string) => {
    const [route, key] = link.split('/')
    go(route, key)
  }
  const s = { project, from: month + '-01', until: shift(first(month + '-01', 1), -1) }
  const recent = db.runs.filter(
    (x) => (!project || x.project === project) && day(x.start).startsWith(month),
  )
  const buckets =
    name === 'Supervisor'
      ? ['Pending', 'Returned', 'Running', 'Approved'].map(
          (label) => [label, recent.filter((x) => x.state === label).length] as const,
        )
      : name === 'Inventory'
        ? db.stores
            .filter((s) => !project || s.project === project)
            .map(
              (x) =>
                [
                  x.name,
                  (db.stockLedger ?? db.moves).filter((m) => m.store === x.id || m.target === x.id)
                    .length,
                ] as const,
            )
        : name === 'Live tracking'
          ? ['Inside', 'Outside', 'Unconfigured'].map(
              (zone) =>
                [zone, fleet.filter((x) => readings(db, x.id)[0]?.zone === zone).length] as const,
            )
          : db.projects
              .filter((x) => !project || project === x.id)
              .map((x) => {
                const a = stats(db, { ...s, project: x.id })
                return [
                  x.name,
                  name === 'Fuel'
                    ? a.litres
                    : name === 'Maintenance'
                      ? a.service
                      : name === 'Hire'
                        ? a.gross
                        : name === 'Driver'
                          ? a.count
                          : a.revenue,
                ] as const
              })
  const total = buckets.reduce((n, x) => n + x[1], 0)
  const docs = records(db, 'document').filter((x) => x.state !== 'Renewed' && x.expires < day())
  return (
    <div className="board">
      <div className="boardTop">
        <div>
          <div className="eyebrow">
            <PanelTop size={15} /> Performance centre
          </div>
          <h1>{name} dashboard</h1>
        </div>
        <div className="actions">
          {!['Hire'].includes(name) && (
            <Select
              label="Dashboard project"
              value={project}
              onChange={(e) => {
                setSite(e.target.value)
                session.setItem('board-project', e.target.value)
              }}
            >
              <option value="">All projects</option>
              <Options rows={db.projects} />
            </Select>
          )}
          {['Vehicle', 'Live tracking'].includes(name) && (
            <Select label="Dashboard vehicle" value={id} onChange={(e) => select(e.target.value)}>
              <VehicleOptions list={fleet} />
            </Select>
          )}
          {!['Inventory', 'Live tracking'].includes(name) && (
            <input
              type="month"
              aria-label="Dashboard month"
              value={month}
              max={day().slice(0, 7)}
              onChange={(e) => {
                if (e.target.value && e.target.validity.valid) {
                  setM(e.target.value)
                  session.setItem('board-month', e.target.value)
                }
              }}
            />
          )}
        </div>
      </div>
      <div className="boardTabs">
        {available.map((k) => (
          <button key={k} aria-pressed={name === k} onClick={() => search(k)}>
            {k}
          </button>
        ))}
      </div>
      <div className="boardKpis">
        {board.metrics.map(([l, v], i) => (
          <div key={l} className="card">
            <span>
              <i style={{ background: palette[i] }} />
              {l}
            </span>
            <strong>{typeof v === 'number' ? num(v) : v}</strong>
          </div>
        ))}
      </div>
      <div className="boardCharts">
        <section className="card">
          <div className="cardhead">
            <h2>{board.title}</h2>
            {name !== 'Live tracking' && (
              <Select label="Plot metric" value={measure} onChange={(e) => setMeasure(+e.target.value)}>
                <option value="0">Overview</option>
                {board.columns.map(
                  (k, i) =>
                    i > 0 &&
                    board.rows.some((x) => typeof x[i] === 'number') && (
                      <option value={i} key={k}>
                        {k}
                      </option>
                    ),
                )}
              </Select>
            )}
          </div>
          {name === 'Live tracking' ? (
            <Track key={id} id={id} />
          ) : (
            <>
              <div className="legendBoard">
                {series.map((i, j) => (
                  <span key={i}>
                    <i style={{ background: palette[j] }} />
                    {board.columns[i]}
                  </span>
                ))}
              </div>
              <div style={{ height: 259, paddingRight: 18 }}>
                {!data.length ? (
                  <p className="block">No records in this scope</p>
                ) : (
                  <ResponsiveContainer width="100%" height={259}>
                    <ComposedChart data={data} margin={{ top: 20, right: 9, left: 5, bottom: 4 }}>
                      <defs>
                        {series.map((i, j) => (
                          <linearGradient id={'boardFill' + i} key={i} x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0" stopColor={palette[j]} stopOpacity=".22" />
                            <stop offset="1" stopColor={palette[j]} stopOpacity=".01" />
                          </linearGradient>
                        ))}
                      </defs>
                      <CartesianGrid vertical={false} strokeDasharray="3 4" stroke="#e2eaf2" />
                      <XAxis
                        dataKey="label"
                        tickLine={false}
                        axisLine={false}
                        tick={{ fontSize: 11, fill: '#657691' }}
                        tickFormatter={(v) =>
                          line
                            ? at(v + '-01').toLocaleString('en', { month: 'short' })
                            : v.length > 11
                              ? v.slice(0, 10) + '…'
                              : v
                        }
                      />
                      <YAxis
                        axisLine={false}
                        tickLine={false}
                        tick={{ fontSize: 11, fill: '#657691' }}
                        tickFormatter={short}
                      />
                      <Tooltip
                        formatter={(v) => num(Number(v))}
                        contentStyle={{ borderRadius: 12, borderColor: '#dde5ef' }}
                      />
                      {series.map((i, j) =>
                        line ? (
                          <Area
                            key={i}
                            type="monotone"
                            strokeWidth={2.8}
                            stroke={palette[j]}
                            fill={'url(#boardFill' + i + ')'}
                            dataKey={board.columns[i]}
                            dot={{ r: 3, fill: palette[j], stroke: 'white' }}
                            isAnimationActive={false}
                          />
                        ) : (
                          <Bar
                            key={i}
                            radius={[4, 4, 0, 0]}
                            dataKey={board.columns[i]}
                            fill={palette[j]}
                            maxBarSize={48}
                            isAnimationActive={false}
                          />
                        ),
                      )}
                    </ComposedChart>
                  </ResponsiveContainer>
                )}
              </div>
            </>
          )}
        </section>
        <section className="card breakdown">
          <h2>
            {(
              {
                Supervisor: 'Running status',
                Inventory: 'Stock movements',
                Fuel: 'Litres by project',
                Maintenance: 'Service costs',
                Driver: 'Runs by site',
                Hire: 'Gross hire by site',
                'Live tracking': 'Site boundaries',
              } as Record<string, string>
            )[name] || 'Charges by project'}
          </h2>
          {buckets.slice(0, 5).map(([k, v], i) => (
            <div key={k} className="barItem">
              <div>
                {k}
                <strong>{short(v)}</strong>
              </div>
              <div>
                <i
                  style={{ width: (total ? (100 * v) / total : 0) + '%', background: palette[i % 4] }}
                />
              </div>
            </div>
          ))}
          {can(actor, db, board.link.split('/')[0]) && (
            <button className="link" onClick={() => url(board.link)}>
              Open source records <ArrowUpRight />
            </button>
          )}
        </section>
      </div>
      <section className="card">
        <div className="cardhead">
          <h2>{name} breakdown</h2>
          <Export onClick={() => csv(name + '-' + month, [board.columns, ...board.rows])} />
        </div>
        <Table
          heads={board.columns}
          list={board.rows}
          row={(r, i) => (
            <tr key={i}>
              {r.map((x, j) => (
                <td key={j}>{typeof x === 'number' ? num(x) : x}</td>
              ))}
            </tr>
          )}
        />
      </section>
      {!['Inventory', 'Live tracking'].includes(name) && (
        <Trace project={project} month={month} vehicle={name === 'Vehicle' ? id : ''} />
      )}
      <div className="cardhead">
        <h2>Action queue</h2>
        <span className="muted">{roleName(actor)} · Today</span>
      </div>
      <div className="boardTasks">
        {[
          ['approvals', 'Ready for review', db.runs.filter((x) => eligible(x)).length],
          ['maintenance', 'Jobs due', db.jobs.filter((x) => !x.done && x.due <= day()).length],
          ['safety/document', 'Expired documents', docs.length],
          [
            'supply/order',
            'Order approvals',
            records(db, 'order').filter((x) => x.state === 'Pending').length,
          ],
          ['finance/invoice', 'Issued invoices', records(db, 'invoice').length],
          ['signals/event', 'Flagged samples', records(db, 'position').filter((x) => x.flags).length],
          ['dispatch/booking', 'Bookings', records(db, 'booking').length],
          ['reports/summary', 'Open runs', db.runs.filter((r) => r.state === 'Running').length],
        ]
          .filter(([k]) => actor.role === 'Administrator' || can(actor, db, String(k).split('/')[0]))
          .map(([k, t, n]) => (
            <button key={k} className="card" onClick={() => url(String(k))}>
              {t} · {n}
              <ArrowRight />
            </button>
          ))}
      </div>
    </div>
  )
}
