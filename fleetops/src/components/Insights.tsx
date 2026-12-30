import { useMemo, useState, type ReactNode } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Truck, Fuel, Wrench, ChartNoAxesCombined, type LucideIcon } from 'lucide-react'
import { type Db, day, first, shift, stats, at, nice } from '../domain'
import './insights.css'
export const num = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 1 })
const compact = (n: number) =>
  n.toLocaleString('en-US', { notation: 'compact', maximumFractionDigits: 1 })
const palette = ['#ffb527', '#233e5c', '#188b86', '#638ae0', '#9c78c2', '#a1b0c3']
export type Metric = [LucideIcon, string, ReactNode, string, (() => void)?]
export function Cards({ items }: { items: Metric[] }) {
  return (
    <div className="foMetrics">
      {items.map(([Icon, label, value, hint, click]) => {
        const content = (
          <>
            <span className="foMetricLabel">
              <Icon aria-hidden size={18} />
              {label}
            </span>
            <strong>{value}</strong>
            <span className="foHint">{hint}</span>
          </>
        )
        return click ? (
          <button key={label} className="foMetric" onClick={click}>
            {content}
          </button>
        ) : (
          <div className="foMetric" key={label}>
            {content}
          </div>
        )
      })}
    </div>
  )
}
export function Panel({
  title,
  children,
  extra,
}: {
  title: string
  children: ReactNode
  extra?: ReactNode
}) {
  return (
    <section className="foPanel">
      <div className="foPanelTitle">
        <h2>{title}</h2>
        {extra}
      </div>
      {children}
    </section>
  )
}
export type Slice = { name: string; value: number }
export function Ring({ rows, label }: { rows: Slice[]; label: string }) {
  const [hover, select] = useState<number | null>(null)
  const sorted = rows.filter((r) => r.value > 0).sort((a, b) => b.value - a.value)
  const list =
    sorted.length > 6
      ? [
          ...sorted.slice(0, 5),
          { name: 'Other', value: sorted.slice(5).reduce((n, r) => n + r.value, 0) },
        ]
      : sorted
  const total = list.reduce((n, x) => n + x.value, 0)
  let angle = 0
  const stops = list.map(({ value }, i) => {
    const from = angle
    angle += (360 * value) / total
    const end = angle - (list.length > 1 ? Math.min(2, (angle - from) * 0.08) : 0)
    return palette[i] + ' ' + from + 'deg ' + end + 'deg,white ' + end + 'deg ' + angle + 'deg'
  })
  const active = hover !== null ? list[hover] : null
  return (
    <div className="foRingBlock">
      <div
        className="foRing"
        style={{ background: total ? 'conic-gradient(' + stops.join(',') + ')' : '#e2e8ef' }}
      >
        <div>
          <b>{active ? num((100 * active.value) / total) + '%' : num(total)}</b>
          <span>{active ? num(active.value) + ' ' + label : label}</span>
        </div>
      </div>
      <div className="foKey">
        {list.map((r, i) => (
          <div key={i} onMouseEnter={() => select(i)} onMouseLeave={() => select(null)}>
            <i style={{ background: palette[i] }} />
            <span title={r.name}>{r.name}</span>
            <b>{num(r.value)}</b>
          </div>
        ))}
        {!list.length && 'No records yet'}
      </div>
    </div>
  )
}
export function Toggle({
  labels,
  value,
  set,
}: {
  labels: string[]
  value: string
  set: (s: string) => void
}) {
  return (
    <div className="foToggle">
      {labels.map((s) => (
        <button type="button" key={s} aria-pressed={s === value} onClick={() => set(s)}>
          {s}
        </button>
      ))}
    </div>
  )
}
const axis = { axisLine: false, tickLine: false, tick: { fill: '#526479', fontSize: 12 }, tickMargin: 8 }
const tip = { borderRadius: 10, border: '1px solid #dee4eb', fontSize: 14, color: '#132637' }
export function Bars({ rows, unit }: { rows: Slice[]; unit: string }) {
  return (
    <div className="foPlot">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 18, left: 0, right: 10, bottom: 2 }}>
          <CartesianGrid vertical={false} stroke="#dfe6ec" strokeDasharray="4 4" />
          <XAxis dataKey="name" {...axis} />
          <YAxis {...axis} width={44} allowDecimals={false} tickFormatter={compact} />
          <Tooltip contentStyle={tip} cursor={{ fill: '#f5f7fb' }} />
          <Bar
            dataKey="value"
            name={unit}
            fill="#ffb62b"
            maxBarSize={48}
            radius={[7, 7, 0, 0]}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
export function FleetInsights({ db, open }: { db: Db; open?: (p: string) => void }) {
  const [period, change] = useState('6M')
  const now = day()
  const data = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => {
        const from = first(now, i - 11),
          until = shift(first(from, 1), -1)
        const { revenue, cost, litres, count } = stats(db, { from, until })
        return {
          name: at(from).toLocaleString('en-GB', { month: 'short', timeZone: 'Asia/Colombo' }),
          revenue,
          cost,
          litres,
          count,
        }
      }),
    [db, now],
  )
  const series = data.slice(-parseInt(period))
  const current = data[11],
    jobs = db.jobs.filter((j) => j.status !== 'Completed').sort((a, b) => a.due.localeCompare(b.due))
  const projects = db.projects.map((p) => ({
    name: p.name.replace(/^[A-Z]+ · /, ''),
    value: db.vehicles.filter((v) => v.project === p.id).length,
  }))
  const assigned = projects.reduce((n, r) => n + r.value, 0)
  projects.push({ name: 'Unassigned', value: db.vehicles.length - assigned })
  const visit = (p: string) => (open ? () => open(p) : undefined)
  const roi = current.cost ? num(((current.revenue - current.cost) * 100) / current.cost) + '%' : '—'
  return (
    <>
      <Cards
        items={[
          [
            Truck,
            'Registered plant',
            num(db.vehicles.length),
            assigned + ' assigned to projects',
            visit('plants'),
          ],
          [
            ChartNoAxesCombined,
            'Operating ROI',
            roi,
            current.name + ' · ' + current.count + ' approved runs',
            visit('dashboard'),
          ],
          [
            Fuel,
            'Fuel issued',
            num(current.litres) + ' L',
            current.name + ' · All sources',
            visit('fuel'),
          ],
          [
            Wrench,
            'Open jobs',
            jobs.length,
            jobs.filter((j) => j.due < now).length + ' overdue',
            visit('maintenance'),
          ],
        ]}
      />
      <div className="foCharts">
        <Panel
          title="Operating performance"
          extra={<Toggle labels={['3M', '6M', '12M']} value={period} set={change} />}
        >
          <div className="foSeries">
            <span>
              <i />
              Revenue
            </span>
            <span>
              <i />
              Costs
            </span>
            <span>LKR</span>
          </div>
          <div className="foPlot" role="img" aria-label="Monthly revenue and operating costs in LKR">
            <ResponsiveContainer height="100%" width="100%">
              <AreaChart data={series} margin={{ top: 10, right: 14, left: 0, bottom: 0 }}>
                <defs>
                  {['#d58300', '#285478'].map((c, i) => (
                    <linearGradient key={c} id={'foShade' + i} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={c} stopOpacity={0.27} />
                      <stop offset="100%" stopColor={c} stopOpacity={0.015} />
                    </linearGradient>
                  ))}
                </defs>
                <CartesianGrid stroke="#dde5ed" vertical={false} strokeDasharray="4 4" />
                <XAxis dataKey="name" {...axis} minTickGap={12} />
                <YAxis {...axis} width={53} tickFormatter={compact} />
                <Tooltip contentStyle={tip} formatter={(v) => 'Rs. ' + num(Number(v))} />
                {['revenue', 'cost'].map((k, i) => (
                  <Area
                    key={k}
                    type="monotone"
                    name={i ? 'Costs' : 'Revenue'}
                    dataKey={k}
                    stroke={i ? '#285478' : '#e39800'}
                    fill={'url(#foShade' + i + ')'}
                    strokeWidth={3}
                    isAnimationActive={false}
                    dot={{ r: 3, fill: 'white', strokeWidth: 2 }}
                  />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>
        <Panel title="Plant by project">
          <Ring rows={projects} label="assets" />
        </Panel>
      </div>
      <div className="foCharts foEqual">
        <Panel
          title="Project fuel levels"
          extra={
            open && (
              <button className="foText" onClick={() => open('fuel')}>
                Fuel ledger
              </button>
            )
          }
        >
          <div className="foScroll" tabIndex={0}>
            {db.projects.map((p) => (
              <div className="foTank" key={p.id}>
                <div>
                  <b>{p.name}</b>
                  <span>
                    {num(p.level)} / {num(p.cap)} L
                  </span>
                </div>
                <div className="foTrack">
                  <div
                    style={{
                      width: (p.cap ? Math.min(100, (p.level * 100) / p.cap) : 0) + '%',
                      background: p.level <= p.cap * 0.2 ? '#d87237' : '#19847c',
                    }}
                  />
                </div>
              </div>
            ))}
            {!db.projects.length && 'No projects yet'}
          </div>
        </Panel>
        <Panel
          title="Maintenance queue"
          extra={
            open && (
              <button className="foText" onClick={() => open('maintenance')}>
                All jobs
              </button>
            )
          }
        >
          <div className="foScroll" tabIndex={0}>
            {jobs.map((j) => {
              const v = db.vehicles.find((x) => x.id === j.vehicle)
              return (
                <div className="foRow" key={j.id}>
                  <div>
                    <b>{j.title}</b>
                    <span>
                      {v?.plantNo || v?.plate || 'Unlisted'} · Due {nice(j.due)}
                    </span>
                  </div>
                  <em className={j.due < now ? 'late' : ''}>{j.due < now ? 'Overdue' : j.status}</em>
                </div>
              )
            })}
            {!jobs.length && 'No open maintenance jobs'}
          </div>
        </Panel>
      </div>
    </>
  )
}
