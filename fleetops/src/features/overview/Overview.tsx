import { useState } from 'react'
import {
  ArrowUpRight,
  ArrowRight,
  ShieldCheck,
  ChartNoAxesCombined,
  Truck,
  Car,
  HardHat,
  Fuel,
  Wrench,
  Boxes,
  Handshake,
  Wallet,
  Contact,
  MapPinned,
  ListChecks,
  Search,
  X,
} from 'lucide-react'
import { useApp } from '../../components/ui'
import { advancedLinks, dashboardRoutes, moduleGroups, searchAdmin } from '../../enterprise/admin'
import { directory } from '../../enterprise/directory'
import { changes } from '../../enterprise/p1'
import { features } from '../../enterprise/registry'
import '../../enterprise/overview.css'
const symbols = [
  ChartNoAxesCombined,
  Truck,
  Car,
  HardHat,
  Fuel,
  Wrench,
  Boxes,
  Handshake,
  Wallet,
  Contact,
  MapPinned,
  ListChecks,
]
export function Overview() {
  const { db, go } = useApp(),
    [query, setQuery] = useState('')
  const [phase, pick] = useState(1)
  const phases = ['Dispatch', 'Stores', 'Workshop', 'Finance', 'Field and reports', 'Integrations']
  const matches = searchAdmin(query)
  const follow = (path: string) => {
    const [page, arg] = path.split('/')
    go(page, arg)
  }
  return (
    <div className="adminHub">
      <div className="adminHero">
        <div>
          <div className="adminScope">
            <ShieldCheck size={18} /> {db.office?.mode} · All projects
          </div>
          <h1>Super Admin</h1>
          <p>
            {db.vehicles.length} assets <span>·</span> {db.projects.length} projects <span>·</span>{' '}
            {db.office?.entries.filter((x) => x.kind === 'supplier' && x.state !== 'Superseded').length}{' '}
            suppliers <span>·</span> {db.stores.length} stores
          </p>
        </div>
        <button className="primary" onClick={() => go('dashboard')}>
          Fleet overview <ArrowRight />
        </button>
      </div>
      <div className="adminLookup">
        <Search size={19} />
        <input
          type="search"
          placeholder="Search a dashboard, module or ID such as G05 or A035"
          aria-label="Find any feature"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {query && (
          <button className="icon" onClick={() => setQuery('')} aria-label="Clear feature search">
            <X />
          </button>
        )}
      </div>
      {query.trim() ? (
        <>
          <h2 role="status">{matches.length} results</h2>
          <div className="card adminResults">
            {matches.map((x, i) => (
              <button key={i} onClick={() => follow(x.path)}>
                <small>{x.group}</small>
                <span>{x.name}</span>
                <ArrowUpRight />
              </button>
            ))}
            {!matches.length && <p>No matches. Try a vehicle task, dashboard or ID.</p>}
          </div>
        </>
      ) : (
        <>
          <section className="card p2Panel">
            <button className="primary" onClick={() => go('plants')}>
              Master Plant Register <ArrowRight size={16} />
            </button>
            <button className="outline" onClick={() => go('settings')}>
              Categories, brands & models
            </button>
            <button className="outline" onClick={() => follow('supply/custody')}>
              Tool checkout
            </button>
            <button className="outline" onClick={() => go('settings', 'projects')}>
              Company projects
            </button>
            <button className="outline" onClick={() => go('transfers')}>
              Project transfers
            </button>
            <button className="outline" onClick={() => go('suppliers')}>
              Suppliers
            </button>
            <button className="outline" onClick={() => go('hr')}>
              Human resources
            </button>
            <div className="p2Links">
              {advancedLinks.map((x) => (
                <button key={x.group} onClick={() => follow(x.path)}>
                  <small>{x.group}</small>
                  {x.name}
                  <ArrowUpRight size={15} />
                </button>
              ))}
            </div>
          </section>
          <details className="card releasePanel">
            <summary>
              P1 changes <span>6 phases · {changes.length} report items</span>
            </summary>
            <div className="phaseFilters" aria-label="Implementation phases">
              {phases.map((p, i) => (
                <button key={p} aria-pressed={phase === i + 1} onClick={() => pick(i + 1)}>
                  {i + 1} · {p}
                </button>
              ))}
            </div>
            {phase === 6 && (
              <p className="info">
                Local integration previews. No device, mailbox or payroll service is connected.
              </p>
            )}
            <div className="phaseCards">
              {changes
                .filter((x) => x.phase === phase)
                .map((x) => (
                  <button key={x.group} onClick={() => follow(x.path)}>
                    <b>
                      {x.group} · {x.name}
                    </b>
                    <span>{x.help}</span>
                  </button>
                ))}
            </div>
          </details>
          <div className="adminTitle">
            <h2>Dashboards</h2>
            <span>{dashboardRoutes.length} views</span>
          </div>
          <div className="adminBoards">
            {dashboardRoutes.map(({ name, path }, i) => {
              const Icon = symbols[i]
              return (
                <button key={path} className="card" onClick={() => follow(path)}>
                  <span>
                    <Icon />
                  </span>
                  {name}
                  <ArrowUpRight />
                </button>
              )
            })}
          </div>
          <div className="adminTitle">
            <h2>All modules</h2>
            <span>
              {features.length} workflows · {directory.length} original requirements
            </span>
          </div>
          <div className="adminGroups">
            {moduleGroups.map(({ title, items }) => (
              <section key={title} className="card">
                <h3>{title}</h3>
                {items.map((x) => (
                  <button key={x.key} onClick={() => go(x.key)}>
                    <span>{x.title}</span>
                    {!!x.flows.length && <small>{x.flows.length}</small>}
                    <ArrowUpRight />
                  </button>
                ))}
              </section>
            ))}
          </div>
          <p className="adminNote">
            Frontend preview · Data stays in this browser. Independent approvals still require a second
            profile.
          </p>
        </>
      )}
    </div>
  )
}
