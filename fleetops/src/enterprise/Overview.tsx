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
import { useApp } from '../ui'
import { dashboardRoutes, categories, searchAdmin } from './admin'
import { directory } from './directory'
import { features } from './registry'
import './overview.css'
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
            {db.vehicles.length} vehicles <span>·</span> {db.projects.length} projects <span>·</span>{' '}
            {db.owners.length} hire owners <span>·</span> {db.stores.length} stores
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
          placeholder="Search dashboards, modules or feature IDs (A001–A128)"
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
              {features.length} workflows · {directory.length} features
            </span>
          </div>
          <div className="adminGroups">
            {categories.map(({ title, items }) => (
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
