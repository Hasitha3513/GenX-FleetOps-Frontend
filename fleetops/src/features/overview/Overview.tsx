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
import { FleetInsights } from '../../components/Insights'
import { can } from '../../enterprise/access'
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
export function Overview({ company }: { company?: string }) {
  const { db, go, actor } = useApp(),
    [query, setQuery] = useState('')
  const [phase, pick] = useState(1)
  const phases = ['Dispatch', 'Stores', 'Workshop', 'Finance', 'Field and reports', 'Integrations']
  const visible = (path: string) =>
    !company || can(actor, db, path === 'settings/projects' ? 'projects' : path.split('/')[0])
  const matches = searchAdmin(query).filter((x) => visible(x.path))
  const routes = dashboardRoutes.filter((x) => visible(x.path))
  const follow = (path: string) => {
    const [page, arg] = path.split('/')
    go(page, arg)
  }
  return (
    <div className="adminHub">
      <div className="adminHero foBanner">
        <div>
          <div className="adminScope foKicker">
            <ShieldCheck size={18} /> {company ? 'Company ERP' : db.office?.mode} ·{' '}
            {!visible('projects')
              ? 'Company workspace'
              : actor.project
                ? 'Assigned project'
                : 'All projects'}
          </div>
          <h1>{company || 'Super Admin'}</h1>
          <p>
            {db.vehicles.length} assets <span>·</span>{' '}
            {visible('projects') && (
              <>
                {db.projects.length} projects <span>·</span>
              </>
            )}{' '}
            {visible('suppliers') && (
              <>
                {
                  db.office?.entries.filter((x) => x.kind === 'supplier' && x.state !== 'Superseded')
                    .length
                }{' '}
                suppliers{' '}
              </>
            )}
            {visible('stores') && (
              <>
                {' '}
                <span>·</span> {db.stores.length} stores
              </>
            )}
          </p>
        </div>
        {visible('dashboard') && (
          <button className="foCta" onClick={() => go('dashboard')}>
            Fleet overview
          </button>
        )}
      </div>
      {['plants', 'maintenance', 'fuel', 'dashboard'].every((k) => can(actor, db, k)) && (
        <FleetInsights db={db} open={go} />
      )}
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
          <div className="adminTitle">
            <h2>Quick actions</h2>
          </div>
          <section className="card p2Panel">
            {visible('plants') && (
              <button className="primary" onClick={() => go('plants')}>
                Master Plant Register <ArrowRight size={16} />
              </button>
            )}
            {visible('settings') && (
              <button className="outline" onClick={() => go('settings')}>
                Categories, brands & models
              </button>
            )}
            {visible('supply/custody') && (
              <button className="outline" onClick={() => follow('supply/custody')}>
                Tool checkout
              </button>
            )}
            {visible('projects') && (
              <button className="outline" onClick={() => go('projects')}>
                Company projects
              </button>
            )}
            {visible('transfers') && (
              <button className="outline" onClick={() => go('transfers')}>
                Project transfers
              </button>
            )}
            {visible('suppliers') && (
              <button className="outline" onClick={() => go('suppliers')}>
                Suppliers
              </button>
            )}
            {visible('hr') && (
              <button className="outline" onClick={() => go('hr')}>
                Human resources
              </button>
            )}
            <div className="p2Links">
              {advancedLinks
                .filter((x) => visible(x.path))
                .map((x) => (
                  <button key={x.group} onClick={() => follow(x.path)}>
                    <small>{x.group}</small>
                    {x.name}
                    <ArrowUpRight size={15} />
                  </button>
                ))}
            </div>
          </section>
          {!company && (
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
                  .filter((x) => x.phase === phase && visible(x.path))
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
          )}
          <div className="adminTitle">
            <h2>Dashboards</h2>
            <span>{routes.length} views</span>
          </div>
          <div className="adminBoards">
            {routes.map(({ name, path }, i) => {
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
            <h2>{company ? 'Enabled modules' : 'All modules'}</h2>
            {!company && (
              <span>
                {features.length} workflows · {directory.length} original requirements
              </span>
            )}
          </div>
          <div className="adminGroups">
            {moduleGroups
              .map((g) => ({ ...g, items: g.items.filter((x) => visible(x.key)) }))
              .filter((g) => g.items.length)
              .map(({ title, items }) => (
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
