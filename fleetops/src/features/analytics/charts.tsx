import { useMemo, useState } from 'react'
import { AreaChart, Area, ResponsiveContainer, YAxis, XAxis, CartesianGrid, Tooltip } from 'recharts'
import {
  Building2,
  CalendarDays,
  Wallet,
  TrendingUp,
  ChartNoAxesCombined,
  ArrowUpRight,
  ArrowDownRight,
  Receipt,
  SlidersHorizontal,
  Info,
} from 'lucide-react'
import {
  useApp,
  CardHead,
  Heading,
  Select,
  Options,
  short,
  num,
  cash,
  pct,
  Export,
  csv,
  Pill,
  VehicleName,
  Table,
} from '../../components/ui'
import { stats, day, shift, first, at, status, get, type Scope, type Vehicle } from '../../domain'
const blue = '#2864f6',
  green = '#0bb68f'
const states = ['Running', 'Available', 'Maintenance', 'Unassigned']
const palette = [blue, green, '#ffb13d', '#c8d2e1']
type Period = '12' | '6' | '30' | 'month'
const buckets = (period: Period, date: string) => {
  const count = period === 'month' ? +date.slice(-2) : +period,
    monthly = period === '12' || period === '6'
  const result = Array.from({ length: count * 2 }, (_, i) => {
    const n = i - 2 * count + 1
    const from = monthly ? first(date, n) : shift(date, n)
    const until = monthly && n !== 0 ? shift(first(from, 1), -1) : monthly ? date : from
    return {
      from,
      until,
      name: at(from).toLocaleDateString('en-GB', {
        month: 'short',
        day: monthly ? undefined : 'numeric',
        timeZone: 'Asia/Colombo',
      }),
    }
  })
  return result
}
export function Performance({
  vehicle,
  project = '',
  period = '12',
  date = day(),
}: {
  vehicle?: Vehicle
  project?: string
  period?: Period
  date?: string
}) {
  const { db, open, go } = useApp(),
    [view, set] = useState('Financial')
  const result = useMemo(() => {
    const scope: Scope = { project, vehicle: vehicle?.id },
      ranges = buckets(period, date),
      half = ranges.length / 2
    const all = ranges.slice(half).map((r) => ({ ...r, ...stats(db, { ...scope, ...r }) }))
    return {
      all,
      current: stats(db, { ...scope, from: all[0].from, until: date }),
      previous: stats(db, { ...scope, from: ranges[0].from, until: ranges[half - 1].until }),
    }
  }, [db, project, period, date, vehicle])
  const { current, previous, all } = result
  const kpi = [
    { key: 'revenue', label: 'Total revenue', Icon: Wallet, color: blue },
    { key: 'cost', label: 'Operating costs', Icon: Receipt, color: '#f78c30' },
    { key: 'profit', label: 'Operating profit', Icon: TrendingUp, color: '#0bb18a' },
    {
      key: 'roi',
      label: 'Operating ROI',
      Icon: ChartNoAxesCombined,
      color: '#8756ed',
    },
  ] as const
  const vehicleList = db.vehicles.filter((v) => !project || v.project === project)
  const n = vehicleList.length
  let start = 0
  const segments = states.map((s, i) => {
    const v = vehicleList.filter((x) => status(db, x) === s).length,
      offset = start
    start += n ? (v / n) * 100 : 0
    return { s, v, offset, c: palette[i], len: start - offset }
  })
  const keys =
    view === 'Financial'
      ? ['revenue', 'cost']
      : view === 'ROI'
        ? ['roi']
        : [vehicle?.unit === 'KM' ? 'km' : 'hr']
  const titles: Record<string, string> = {
    revenue: 'Revenue',
    cost: 'Operating costs',
    roi: 'ROI',
    km: 'Distance (KM)',
    hr: 'Operating hours',
  }
  return (
    <>
      <div className="kpis">
        {kpi.map(({ key, label, Icon, color }) => {
          const a = current[key],
            b = previous[key],
            change = a !== null && b !== null && b ? ((a - b) / Math.abs(b)) * 100 : null
          const up = change !== null && change >= 0
          const values = all.map((r) => r[key] ?? 0)
          return (
            <div className="card kpi" key={key}>
              <div className="klabel">
                <span style={{ color, background: color + '17' }}>
                  <Icon size={19} />
                </span>
                {label}
                {key === 'roi' && (
                  <button
                    className="icon"
                    title="Calculation details"
                    aria-label="Calculation details"
                    onClick={() => open('formula')}
                  >
                    <Info size={15} />
                  </button>
                )}
              </div>
              <strong title={a === null ? 'No operating costs' : key === 'roi' ? pct(a) : cash(a)}>
                {key === 'roi' ? (
                  pct(a)
                ) : (
                  <>
                    <small>Rs.</small> {short(a ?? 0)}
                  </>
                )}
              </strong>
              <div className="change">
                {change !== null ? (
                  <>
                    <b className={up === (key !== 'cost') ? 'good' : 'bad'}>
                      {up ? <ArrowUpRight /> : <ArrowDownRight />}
                      {Math.abs(change).toFixed(1)}%
                    </b>{' '}
                    vs prev. period
                  </>
                ) : (
                  <>No prior comparison</>
                )}
              </div>
              <Spark values={values} color={color} id={key} />
            </div>
          )
        })}
      </div>
      <div className="charts">
        <section className="card graph">
          <CardHead
            title={
              view === 'Financial'
                ? 'Financial performance'
                : view === 'ROI'
                  ? 'ROI trend'
                  : 'Vehicle usage'
            }
          >
            <Select label="Chart metric" value={view} onChange={(e) => set(e.target.value)}>
              <option value="Financial">Revenue & costs</option>
              <option value="ROI">ROI</option>
              {vehicle && <option>Usage</option>}
            </Select>
          </CardHead>
          <div className="legend">
            {keys.map((k, i) => (
              <span key={k}>
                <i style={{ background: i ? green : blue }} />
                {titles[k]}
              </span>
            ))}
          </div>
          <div className="chartarea">
            <ResponsiveContainer
              width="100%"
              height="100%"
              minWidth={0}
              initialDimension={{ width: 320, height: 205 }}
            >
              <AreaChart data={all} margin={{ top: 12, right: 22, left: 0, bottom: 0 }}>
                <defs>
                  {[blue, green].map((c, i) => (
                    <linearGradient key={c} id={'line' + i} x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0%" stopColor={c} stopOpacity=".2" />
                      <stop offset="100%" stopColor={c} stopOpacity=".01" />
                    </linearGradient>
                  ))}
                </defs>
                <CartesianGrid stroke="#e2e7ef" vertical={false} strokeDasharray="4 4" />
                <XAxis
                  dataKey="name"
                  tickLine={false}
                  axisLine={false}
                  dy={9}
                  minTickGap={15}
                  tick={{ fill: '#6c798e', fontSize: 12 }}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: '#6c798e', fontSize: 12 }}
                  width={69}
                  tickMargin={12}
                  tickFormatter={(v) =>
                    view === 'Financial' ? 'Rs. ' + short(v) : view === 'ROI' ? short(v) + '%' : short(v)
                  }
                />
                <Tooltip
                  labelFormatter={(_, p) => p[0]?.payload?.from ?? ''}
                  contentStyle={{ borderRadius: '12px', borderColor: '#e4e9ef', fontSize: 13 }}
                  formatter={(v) =>
                    view === 'Financial'
                      ? cash(Number(v))
                      : view === 'ROI'
                        ? pct(Number(v))
                        : num(Number(v))
                  }
                />
                {keys.map((k, i) => (
                  <Area
                    key={k}
                    name={titles[k]}
                    type="monotone"
                    dataKey={k}
                    stroke={i ? green : blue}
                    strokeWidth={2.8}
                    fill={'url(#line' + i + ')'}
                    dot={all.length === 1}
                    isAnimationActive={false}
                    activeDot={{ r: 5 }}
                  />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
        {vehicle ? (
          <section className="card">
            <CardHead title="Operating summary" />
            <div className="details">
              {[
                ['Approved runs', num(current.count)],
                ['Distance', num(current.km) + ' km'],
                ['Engine time', num(current.hr) + ' hr'],
                ['Fuel used', num(current.litres) + ' L'],
                ['Company fuel', cash(current.fuel)],
                ['Net hire', cash(current.payable)],
                ['Service & parts', cash(current.service + current.parts)],
              ].map(([l, v]) => (
                <div key={l}>
                  {l}
                  <b>{v}</b>
                </div>
              ))}
            </div>
          </section>
        ) : (
          <section className="card donutcard">
            <CardHead title="Fleet status">
              <button className="link" onClick={() => go('vehicles')}>
                View fleet
              </button>
            </CardHead>
            <div className="donutcontent">
              <div className="ring">
                <svg viewBox="0 0 120 120" aria-label={n + ' vehicles'}>
                  {!n && <circle cx="60" cy="60" r="50" stroke="#eef1f6" strokeWidth="15" fill="none" />}
                  {segments
                    .filter((x) => x.len)
                    .map((x) => (
                      <circle
                        key={x.s}
                        cx="60"
                        cy="60"
                        r="50"
                        pathLength={100}
                        stroke={x.c}
                        strokeWidth="15"
                        fill="none"
                        strokeDasharray={
                          (x.len === 100 ? 100 : Math.max(0.12, x.len - Math.min(x.len / 4, 0.72))) +
                          ' 100'
                        }
                        strokeDashoffset={-x.offset}
                        transform="rotate(-90 60 60)"
                      />
                    ))}
                </svg>
                <div>
                  <strong>{n}</strong>Vehicles
                </div>
              </div>
              <div className="statuslist">
                {segments.map((x) => (
                  <button key={x.s} onClick={() => go('vehicles', x.s + '~' + project)}>
                    <i style={{ background: x.c }} />
                    {x.s}
                    <b>{x.v}</b>
                    <span>{n ? Math.round(x.len) : 0}%</span>
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}
      </div>
    </>
  )
}
function Spark({ values, color, id }: { values: number[]; color: string; id: string }) {
  const min = Math.min(...values),
    max = Math.max(...values)
  const pts = values.map((v, i) => [
    (i * 96) / (values.length - 1 || 1),
    37 - ((v - min) * 32) / (max - min || 1),
  ])
  const d = pts
    .map(([x, y], i) =>
      i
        ? 'C ' +
          (x + pts[i - 1][0]) / 2 +
          ' ' +
          pts[i - 1][1] +
          ' ' +
          (x + pts[i - 1][0]) / 2 +
          ' ' +
          y +
          ' ' +
          x +
          ' ' +
          y
        : 'M ' + x + ' ' + y,
    )
    .join(' ')
  return (
    <svg aria-hidden className="spark" viewBox="0 0 98 50">
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop stopColor={color} stopOpacity=".23" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={d + ' L96 50L0 50Z'} fill={'url(#' + id + ')'} />
      <path d={d} stroke={color} strokeWidth="2.1" fill="none" strokeLinecap="round" />
    </svg>
  )
}
export function PeriodSelect({ period, set }: { period: Period; set: (p: Period) => void }) {
  return (
    <Select
      label="Reporting period"
      icon={<CalendarDays />}
      value={period}
      onChange={(e) => set(e.target.value as Period)}
    >
      <option value="12">Last 12 months</option>
      <option value="6">Last 6 months</option>
      <option value="30">Last 30 days</option>
      <option value="month">This month</option>
    </Select>
  )
}
export function Dashboard() {
  const { db, go } = useApp(),
    [project, setProject] = useState(''),
    [period, setPeriod] = useState<Period>('12'),
    [filter, setFilter] = useState(''),
    [show, setShow] = useState(false),
    [expanded, setExpanded] = useState(false)
  const today = day(),
    from = buckets(period, today).slice(-1 * (period === 'month' ? +today.slice(-2) : +period))[0].from
  const rows = useMemo(
    () =>
      db.vehicles
        .map((v) => ({
          v,
          s: status(db, v),
          p: get(db.projects, v.project)?.name ?? 'Unassigned',
          ...stats(db, { from, until: today, project, vehicle: v.id }),
        }))
        .filter(
          (x) =>
            (!project || x.v.project === project || x.count || x.cost) && (!filter || x.s === filter),
        ),
    [db, project, filter, from, today],
  )
  return (
    <>
      <Heading title="Fleet overview">
        <Select
          label="Project"
          icon={<Building2 />}
          value={project}
          onChange={(e) => setProject(e.target.value)}
        >
          <option value="">All projects</option>
          <Options rows={db.projects} />
        </Select>
        <PeriodSelect period={period} set={setPeriod} />
        <Export
          compact
          onClick={() =>
            csv('Fleet-' + today, [
              [
                'From',
                'Through',
                'Reporting project',
                'Plate',
                'Model',
                'Current project',
                'Status',
                'KM',
                'HR',
                'Revenue LKR',
                'Costs LKR',
                'Profit LKR',
                'ROI %',
              ],
              ...rows.map((x) => [
                from,
                today,
                get(db.projects, project)?.name || 'All',
                x.v.assetLabel!,
                x.v.model,
                x.p,
                x.s,
                x.km,
                x.hr,
                x.revenue,
                x.cost,
                x.profit,
                x.roi ?? '',
              ]),
            ])
          }
        />
      </Heading>
      <Performance project={project} period={period} date={today} />
      <section className="card">
        <CardHead title="Vehicle performance">
          {show && (
            <Select label="Status" value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="">All statuses</option>
              {states.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </Select>
          )}
          <button
            className="outline"
            aria-label="Filter status"
            onClick={() => {
              setShow(!show)
              setFilter('')
            }}
          >
            <SlidersHorizontal />
            Filter
          </button>
          <button className="link" onClick={() => setExpanded(!expanded)}>
            {expanded ? 'Show less' : 'View all'}
          </button>
        </CardHead>
        <Table
          heads={['Vehicle', 'Current project', 'Status', 'Usage', 'Revenue', 'Operating profit', 'ROI']}
          list={expanded ? rows : rows.slice(0, 6)}
          row={(x) => (
            <tr key={x.v.id} onClick={() => go('vehicles', x.v.id)} className="clickable">
              <td>
                <VehicleName id={x.v.id} />
              </td>
              <td>{x.p}</td>
              <td>
                <Pill s={x.s} />
              </td>
              <td>{x.v.unit === 'KM' ? num(x.km) + ' km' : num(x.hr) + ' hr'}</td>
              <td>Rs. {short(x.revenue)}</td>
              <td>Rs. {short(x.profit)}</td>
              <td className={x.profit >= 0 ? 'pos' : 'neg'}>{pct(x.roi)}</td>
            </tr>
          )}
        />
      </section>
    </>
  )
}
