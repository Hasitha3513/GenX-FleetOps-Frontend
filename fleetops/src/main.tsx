import { TransferDesk } from './enterprise/TransferDesk'
import { currentDuty, directory as transferDirectory } from './enterprise/exchange'
import {
  ProjectDirectory,
  ProjectSettings,
  ProjectShortcut,
  StorageWorkspace,
} from './enterprise/CompanyProjects'
import { storage } from './enterprise/projectConfig'
import { Rules } from './enterprise/Rules'
import { Overview } from './enterprise/Overview'
import {
  administrator,
  roleName,
  workspaces,
  homeOf,
  visiblePages,
  uniquePaths,
} from './enterprise/admin'
import { directory } from './enterprise/directory'
import { Checks } from './enterprise/Trace'
import { examples } from './enterprise/samples'
import { Boards } from './enterprise/Boards'
import { Backup } from './enterprise/Backup'
import { checkFree } from './enterprise/supply'
import { tr } from './enterprise/lang'
import { Plant, Patterns } from './enterprise/Plant'
import { prepare as preparePlants } from './enterprise/plants'
import { preparePeople, suppliers } from './enterprise/people'
import { Suppliers } from './enterprise/Suppliers'
import { HR } from './enterprise/HR'
const prepare = (d: Db) => preparePeople(preparePlants(d))
import { Desk } from './enterprise/Desk'
import { features, areas } from './enterprise/registry'
import { Driver } from './enterprise/Driver'
import { control, flush } from './enterprise/running'
import { useState, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Bell,
  ShieldCheck,
  Search,
  PanelLeft,
  LayoutDashboard,
  Truck,
  UsersRound,
  Contact,
  FolderClosed,
  ClipboardList,
  ListChecks,
  Wrench,
  Fuel,
  Boxes,
  Settings,
  ScanLine,
  Download,
  Check,
  X,
  ChevronDown,
  Database,
  CalendarDays,
} from 'lucide-react'
import '@fontsource-variable/dm-sans'
import { get, day, eligible, stock, type Db } from './domain'
import { demo, empty } from './seed'
import { Ctx, useApp, Heading, CardHead, Modal, Form, Input, hit, type Popup, type Commit } from './ui'
import { Dashboard } from './charts'
import { RunForm, Code, Scan, Running, Review } from './running'
import { Fleet, VehicleForm, ProjectForm, Assign, People, VehicleDetail } from './fleet'
import {
  FuelPage,
  FuelForm,
  Inventory,
  MoveForm,
  Stores,
  StoreForm,
  Maintenance,
  JobForm,
} from './resources'
import './style.css'
import './enterprise/style.css'
import { actors, can, canAct, scoped, setup, track, ensure } from './enterprise/access'
import { Access } from './enterprise/Access'
const groups: { name: string; links: [string, string, typeof Truck][] }[] = [
  {
    name: 'Workspace',
    links: [
      ['overview', 'Super Admin', ShieldCheck],
      ['dashboard', 'Dashboard', LayoutDashboard],
      ['plants', 'Master Plant', Truck],
      ['projects', 'Projects', FolderClosed],
      ['hr', 'Human resources', UsersRound],
      ['suppliers', 'Suppliers', Contact],
    ],
  },
  {
    name: 'Operations',
    links: [
      ['field', 'Driver desk', ScanLine],
      ['runs', 'Running charts', ClipboardList],
      ['maintenance', 'Maintenance', Wrench],
      ['fuel', 'Fuel management', Fuel],
    ],
  },
  {
    name: 'Resources',
    links: [
      ['reports', 'Reports', ClipboardList],
      ['signals', 'Telematics', ScanLine],
      ['finance', 'Finance', ClipboardList],
      ['safety', 'Safety', ListChecks],
      ['contracts', 'Hire accounts', Contact],
      ['dispatch', 'Dispatch', Truck],
      ['inventory', 'Inventory', Boxes],
    ],
  },
]
const field = localStorage.getItem('fleetops-mode') === 'field'
const dbKey = field ? 'fleetops.lk.field.v1' : 'fleetops.lk.v1'
let version: string | null = null
function load() {
  try {
    version = localStorage.getItem(dbKey)
    if (version) return prepare(JSON.parse(version) as Db)
    const db = prepare(field ? empty() : examples(demo()))
    if (field) setup(db).mode = 'Field preview'
    const s = JSON.stringify(db)
    localStorage.setItem(dbKey, s)
    version = s
    return db
  } catch {
    version = null
    return prepare(field ? empty() : demo())
  }
}
// This launch URL selects a FleetOps simulation profile only. It never changes VMS sessions.
function launchPreview(raw: Db) {
  const url = new URL(location.href)
  const hr = actors(raw).find((a) => a.role === 'HR Manager' && !a.project)
  if (url.searchParams.get('preview') === 'hr-manager' && hr) {
    url.searchParams.delete('preview')
    url.hash = 'hr'
    history.replaceState(history.state, '', url)
    sessionStorage.setItem('fleetops-actor', hr.id)
  }
  const admin = administrator(actors(raw))
  if (url.searchParams.get('preview') === 'super-admin' && admin) {
    url.searchParams.delete('preview')
    url.hash = 'overview'
    history.replaceState(history.state, '', url)
    sessionStorage.setItem('fleetops-actor', admin.id)
    sessionStorage.removeItem('board-project')
    sessionStorage.removeItem('board-month')
  }
}
function App({ initial }: { initial: Db }) {
  const [raw, setDb] = useState<Db>(initial)
  const [profile, switchProfile] = useState(
    () => sessionStorage.getItem('fleetops-actor') || 'Administrator',
  )
  const [route, setRoute] = useState(location.hash),
    [modal, setModal] = useState<Popup | null>(null),
    [sidebar, toggle] = useState(false)
  const [error, setError] = useState(''),
    [notice, show] = useState(''),
    [now, tick] = useState(day())
  const timer = useRef(0)
  const [page, arg = ''] = route.slice(1).split('/'),
    current = page || 'dashboard'
  const actor = actors(raw).find((a) => a.id === profile) || actors(raw)[0]
  const db = scoped(raw, actor)
  const allowed = (key: string) => key === 'access' || can(actor, raw, key)
  const home =
    current === 'supply' && arg === 'supplier' && allowed('suppliers')
      ? 'suppliers'
      : current === 'settings' && (arg === 'projects' || arg.startsWith('project~'))
        ? 'projects'
        : homeOf(current)
  const navigation = groups
    .map((g) => ({
      ...g,
      links: g.links.flatMap(([key, name, Icon]) => {
        const pages = visiblePages(key, allowed)
        if (!pages.length) return []
        return [
          {
            key,
            name: pages.length > 1 ? workspaces[key].title : workspaces[key]?.pages[pages[0]] || name,
            Icon,
            target: pages[0],
            pages,
          },
        ]
      }),
    }))
    .filter((g) => g.links.length)
  const tabs = visiblePages(home, allowed).flatMap((key) => {
    if (!workspaces[home]) return []
    if (key === 'energy')
      return features
        .filter((f) => f.area === key)
        .map((f) => ({ page: key, id: f.key, label: f.title }))
    const items = [{ page: key, id: '', label: workspaces[home].pages[key] }]
    if (key === 'fuel' && allowed('settings'))
      items.push({ page: key, id: 'storage', label: 'Fuel storage' })
    return items
  })
  const change = (id: string) => {
    sessionStorage.setItem('fleetops-actor', id)
    switchProfile(id)
    const a = actors(raw).find((x) => x.id === id)!
    if (a.role === 'HR Manager') {
      go('hr')
      return
    }
    if (a.role === 'Administrator') {
      sessionStorage.removeItem('board-project')
      sessionStorage.removeItem('board-month')
      go('overview')
      return
    }
    go(
      a.role === 'Driver'
        ? 'field'
        : a.role === 'Owner'
          ? 'portal'
          : can(a, raw, 'boards')
            ? 'boards'
            : 'dashboard',
    )
  }
  const incomingActions =
    db.transfers?.filter((t) => {
      const step = currentDuty(t)
      return step && db.projects.find((p) => p.id === step[0])?.routing?.[step[1]] === actor.id
    }).length || 0
  const count = db.runs.filter((r) => eligible(r, now)).length
  function notify(message: string) {
    show(message)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => show(''), 3500)
  }
  function open(name: string, id?: string, sub?: string) {
    setError('')
    if (name === 'vehicle' && !id && current !== 'plants') {
      go('plants')
      return
    }
    if (
      (name !== 'review' && !canAct(actor, raw, 'post')) ||
      (name === 'part' && !!actor.project) ||
      (actor.role !== 'Administrator' &&
        !(actor.role === 'HR Manager' && name === 'code' && sub === 'driver') &&
        !(['scan', 'run', 'code'].includes(name)
          ? allowed('scan')
          : name === 'review'
            ? allowed('approvals') || allowed('runs')
            : ['alerts', 'search'].includes(name)
              ? false
              : allowed(current) && ['fuel', 'inventory', 'stores', 'maintenance'].includes(current)))
    ) {
      setError('This action is unavailable for your profile.')
      return
    }
    setModal({ name, id, sub })
  }
  function close() {
    setError('')
    setModal(null)
  }
  function go(page: string, id = '') {
    close()
    if (innerWidth <= 960) toggle(false)
    location.hash = page + (id ? '/' + id : '')
    window.scrollTo(0, 0)
  }
  useEffect(() => {
    const hash = () => {
      setRoute(location.hash)
      close()
      window.scrollTo(0, 0)
    }
    function keys(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        open('search')
      }
      if (e.key === 'Escape' && innerWidth <= 960) toggle(false)
    }
    function sync(e: StorageEvent) {
      if (e.key === dbKey) {
        setDb(load())
        close()
        notify('Updated from another tab')
      }
    }
    window.addEventListener('hashchange', hash)
    window.addEventListener('keydown', keys)
    window.addEventListener('storage', sync)
    const interval = setInterval(() => tick(day()), 15000)
    return () => {
      window.removeEventListener('hashchange', hash)
      window.removeEventListener('keydown', keys)
      window.removeEventListener('storage', sync)
      clearInterval(interval)
    }
  }, [])
  function write(d: Db) {
    prepare(d)
    const data = JSON.stringify(d)
    if (localStorage.getItem(dbKey) !== version)
      throw Error('Data changed in another tab. Reload to continue.')
    localStorage.setItem(dbKey, data)
    version = data
    setDb(d)
    close()
  }
  const save: Commit = (fn, message, intent = 'post') => {
    try {
      const d = structuredClone(raw)
      ensure(canAct(actor, raw, intent), 'Action permission denied')
      ensure(allowed(current) || (modal?.name === 'run' && allowed('scan')), 'Permission denied')
      fn(d)
      checkFree(d)
      if (message !== 'Backup restored') {
        control(raw, d, actor, !navigator.onLine)
        if (navigator.onLine && actor.role === 'Administrator') flush(d)
        track(raw, d, actor, message, intent)
      }
      write(d)
      notify(actor.role === 'Driver' || current === 'field' ? tr(message) : message)
      return true
    } catch (e) {
      setError((e as Error).message)
      if (!modal) window.scrollTo({ top: 0, behavior: 'smooth' })
      return false
    }
  }
  function reset(useDemo: boolean) {
    try {
      ensure(
        actor.role === 'Administrator' && setup(raw).mode === 'Sandbox',
        'Only sandbox administrators can reset data',
      )
      write(useDemo ? examples(demo()) : empty())
      go('dashboard')
      notify('Workspace updated')
    } catch (e) {
      setError((e as Error).message)
    }
  }
  const v = get(db.vehicles, arg)
  const content = () => {
    if (page === 'access') return <Access list={actors(raw)} change={change} />
    if (!allowed(current))
      return (
        <div className="card block">
          <h2>
            {actor.name} · {actor.role}
          </h2>
          <p className="muted">Select an authorized workspace for this profile.</p>
          <div className="actions">
            {navigation
              .flatMap((g) => g.links)
              .map(({ key, target, name }) => (
                <button key={key} className="outline" onClick={() => go(target)}>
                  {name}
                </button>
              ))}
            <button className="primary" onClick={() => go('access')}>
              Switch profile
            </button>
          </div>
        </div>
      )
    if (current === 'overview') return <Overview />
    if (current === 'boards') return <Boards arg={arg} />
    if (current === 'supply' && arg === 'supplier' && allowed('suppliers')) return <Suppliers id="" />
    if (areas[current])
      return (
        <>
          {current === 'field' && <Driver />}
          <Desk area={current} arg={arg} />
        </>
      )
    switch (page) {
      case 'transfers':
        return (
          <TransferDesk
            sites={transferDirectory(raw, actor)}
            initial={arg}
            names={
              new Map(
                (db.transfers || []).map((t) => {
                  const next = currentDuty(t),
                    site = next && raw.projects.find((p) => p.id === next[0])
                  const staff =
                    next && raw.office?.accounts.find((a) => a.id === site?.routing?.[next[1]])
                  return [t.id, staff && next ? site?.name + ' · ' + next[1] + ' · ' + staff.name : '']
                }),
              )
            }
          />
        )
      case 'plants':
        return <Plant />
      case 'vehicles':
        return v ? <VehicleDetail v={v} /> : <Fleet arg={arg} />
      case 'hr':
        return <HR arg={arg} />
      case 'suppliers':
        return <Suppliers id={arg} />
      case 'owners':
      case 'drivers':
        if (!arg || !get(db[page], arg))
          return page === 'owners' ? <Suppliers id="" /> : <HR arg="drivers" />
        return <People owners={page === 'owners'} id={arg} />
      case 'projects':
        return arg ? <ProjectSettings key={arg} id={arg} /> : <ProjectDirectory />
      case 'runs':
      case 'approvals':
        return <Running id={arg} approvals={page === 'approvals'} />
      case 'maintenance':
        return <Maintenance />
      case 'fuel':
        return arg.startsWith('storage') && allowed('settings') ? (
          <StorageWorkspace id={arg.split('~')[1] || ''} task={arg.split('~')[2] || ''} />
        ) : (
          <FuelPage />
        )
      case 'inventory':
        return <Inventory id={arg} />
      case 'stores':
        return <Stores />
      case 'settings':
        if (arg === 'projects') return <ProjectDirectory />
        if (arg.startsWith('project~')) return <ProjectSettings key={arg} id={arg.slice(8)} />
        return <Preferences />
      default:
        return <Dashboard />
    }
  }
  return (
    <Ctx.Provider key={actor.id} value={{ actor, db, open, close, save, go, error, setError, reset }}>
      <div className={'app ' + (sidebar ? 'toggled' : '')}>
        {sidebar && <button className="shade" onClick={() => toggle(false)} aria-label="Close menu" />}
        <aside>
          <button className="brand" onClick={() => go('dashboard')}>
            <img src="/fleetops/mark.svg" alt="" />
            FleetOps
          </button>
          <nav>
            {navigation.map((g) => (
              <div key={g.name}>
                <h4>{g.name}</h4>
                {g.links.map(({ key, name, Icon, target, pages }) => (
                  <button
                    key={key}
                    className={home === key ? 'active' : ''}
                    aria-current={home === key ? 'page' : undefined}
                    onClick={() => go(target)}
                  >
                    <Icon />
                    {name}
                    {pages.includes('transfers') && incomingActions > 0 && <em>{incomingActions}</em>}
                    {pages.includes('approvals') && count > 0 && <em>{count}</em>}
                  </button>
                ))}
              </div>
            ))}
          </nav>
          <div className="bottom">
            <button onClick={() => go('access')}>
              <UsersRound />
              Access & identity
            </button>
            {allowed('settings') && (
              <button className={home === 'settings' ? 'active' : ''} onClick={() => go('settings')}>
                <Settings />
                Settings
              </button>
            )}
            <button className="user" onClick={() => go('access')}>
              <span>
                {actor.name
                  .split(' ')
                  .map((n) => n[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase()}
              </span>
              <div>
                {actor.name}
                <small>{roleName(actor)} · Preview</small>
              </div>
              <ChevronDown />
            </button>
          </div>
        </aside>
        <div className="shell">
          <header>
            <button
              className="icon"
              title="Toggle menu"
              aria-label="Toggle menu"
              onClick={() => toggle(!sidebar)}
            >
              <PanelLeft />
            </button>
            <span className="mobileBrand">
              <img src="/fleetops/mark.svg" alt="" />
              FleetOps
            </span>
            <span className="divider" />
            {allowed('search') && (
              <button className="find" aria-label="Search workspace" onClick={() => open('search')}>
                <Search />
                <span>Search fleet and workflows...</span>
                <kbd>Ctrl K</kbd>
              </button>
            )}
            <div className="right">
              {allowed('alerts') && (
                <button className="icon bell" aria-label="Notifications" onClick={() => open('alerts')}>
                  <Bell />
                  {(count > 0 ||
                    db.jobs.some((x) => !x.done && x.due <= now) ||
                    db.stores.some((x) => db.parts.some((p) => stock(db, p.id, x.id) <= p.min))) && (
                    <i />
                  )}
                </button>
              )}
              <span className="divider" />
              {allowed('scan') && canAct(actor, raw, 'post') && (
                <button className="primary" onClick={() => open('scan')}>
                  <ScanLine />
                  Scan QR
                </button>
              )}
            </div>
          </header>
          <main key={route}>
            {!version && (
              <div className="error">
                Browser storage unavailable or invalid. No changes saved. Check storage permissions and
                reload.
              </div>
            )}
            {!modal && error && (
              <div className="error" role="alert">
                {actor.role === 'Driver' || current === 'field' ? tr(error) : error}
                <button onClick={() => setError('')}>
                  <X />
                </button>
              </div>
            )}
            {allowed(current) && tabs.length > 1 && (
              <nav className="workspaceTabs" aria-label={workspaces[home].title}>
                {tabs.map((t) => (
                  <button
                    key={t.page + t.id}
                    aria-current={
                      current === t.page &&
                      (current === 'energy'
                        ? t.id === (arg || 'tank')
                        : current === 'fuel'
                          ? t.id === (arg.startsWith('storage') ? 'storage' : '')
                          : true)
                        ? 'page'
                        : undefined
                    }
                    onClick={() => go(t.page, t.id)}
                  >
                    {t.label}
                    {t.page === 'approvals' && count > 0
                      ? ' (' + count + ')'
                      : t.page === 'transfers' && incomingActions > 0
                        ? ' (' + incomingActions + ')'
                        : ''}
                  </button>
                ))}
              </nav>
            )}
            {content()}
          </main>
        </div>
      </div>
      {modal && <Dialogs key={modal.name + (modal.id || '')} {...modal} />}
      {notice && (
        <div className="toast" role="status">
          <Check />
          {notice}
        </div>
      )}
    </Ctx.Provider>
  )
}
function Dialogs({ name, id, sub }: Popup) {
  const { db, go, save, reset } = useApp()
  switch (name) {
    case 'scan':
      return <Scan />
    case 'code':
      return <Code id={id!} kind={sub === 'driver' ? 'driver' : 'vehicle'} />
    case 'run':
      return <RunForm id={id} driver={sub} />
    case 'review':
      return <Review id={id!} />
    case 'vehicle':
      return <VehicleForm id={id} />
    case 'project':
      return <ProjectForm />
    case 'assign':
      return <Assign id={id} project={sub} />

    case 'job':
    case 'finish':
      return <JobForm id={id} finish={name === 'finish'} />
    case 'refill':
    case 'issueFuel':
      return <FuelForm id={id} refill={name === 'refill'} />
    case 'store':
    case 'part':
      return <StoreForm id={id} project={sub} part={name === 'part'} />
    case 'move':
      return <MoveForm id={id} sub={sub} />
    case 'search':
      return <Finder />
    case 'manager':
      return (
        <Form
          title="Supervisor profile"
          submit={(s) => save((d) => (d.manager = s.name), 'Supervisor updated')}
        >
          <Input full label="Supervisor name" name="name" defaultValue={db.manager} />
          <p className="muted full">
            This name appears on future reviews. This browser demo has no authentication.
          </p>
        </Form>
      )
    case 'reset':
      return (
        <Form title="Replace browser data?" button="Replace data" submit={() => reset(id === 'demo')}>
          <p className="full">
            This permanently replaces all data in this browser with{' '}
            {id === 'demo' ? 'sample records' : 'an empty workspace'}. Export your records first.
          </p>
          <Input full label="Type RESET to continue" pattern="RESET" />
        </Form>
      )
    case 'formula':
      return (
        <Modal title="How ROI is calculated">
          <div className="explain">
            <b>Operating ROI = net profit ÷ operating costs × 100</b>
            <p>
              Revenue is the approved distance or engine hours multiplied by the revenue rate saved when
              each run began.
            </p>
            <p>
              Costs include company fuel, hire after company fuel deductions, completed service and stock
              issued to vehicles. Tank deliveries and owner-paid fuel are excluded.
            </p>
            <p>
              Net profit is revenue less these costs. ROI is blank when costs are zero. Comparisons use
              the preceding period of the same number of months or days.
            </p>
            <p>
              All amounts are in Sri Lankan rupees. Current fleet status is independent of the financial
              period.
            </p>
          </div>
        </Modal>
      )
    case 'alerts':
      return (
        <Modal title="Notifications">
          <div className="results">
            <button onClick={() => go('approvals')}>
              <ListChecks />
              {db.runs.filter((x) => eligible(x)).length} runs ready for approval
            </button>
            <button onClick={() => go('maintenance')}>
              <Wrench />
              {db.jobs.filter((x) => !x.done && x.due <= day()).length} services due
            </button>
            <button onClick={() => go('inventory')}>
              <Boxes />
              {db.stores.reduce(
                (n, x) => n + db.parts.filter((p) => stock(db, p.id, x.id) <= p.min).length,
                0,
              )}{' '}
              items at or below minimum
            </button>
            <button onClick={() => go('fuel')}>
              <Fuel />
              {db.projects.flatMap((p) => storage(db, p).tanks).filter((t) => t.low).length} tanks below
              threshold
            </button>
          </div>
        </Modal>
      )
    default:
      return null
  }
}
function Finder() {
  const { db, go } = useApp(),
    [q, set] = useState('')
  const rows = [
    ...db.vehicles.map((v) => ['vehicles', v.id, v.assetLabel! + ' • ' + v.model]),
    ...directory.map(([id, label, route]) => {
      const [page, arg = ''] = route.split('/')
      return [page, arg, id + ' · ' + label]
    }),
    ...db.drivers.map((d) => ['drivers', d.id, d.name]),
    ...db.projects.map((p) => ['projects', p.id, p.name]),
    ...suppliers(db).map((o) => ['suppliers', o.id, o.name]),
    ...db.stores.map((s) => ['inventory', s.id, s.name]),
  ]
  const matches = uniquePaths(
    rows.filter((x) => hit(q, x[2], x[0])).map((row) => ({ row, path: row[0] + '/' + row[1] })),
  ).map((x) => x.row)
  return (
    <Modal title="Search workspace">
      <input
        aria-label="Search"
        autoFocus
        type="search"
        placeholder="Workflow, A001–A128, vehicle or person"
        value={q}
        onChange={(e) => set(e.target.value)}
      />
      <div className="results">
        {matches.slice(0, 12).map(([page, id, name]) => (
          <button key={page + id + name} onClick={() => go(page, id)}>
            {name}
            <small>{page}</small>
          </button>
        ))}
        {!matches.length && <p>No results found</p>}
      </div>
    </Modal>
  )
}
function Preferences() {
  const { db, open } = useApp()
  function backup() {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(db)], { type: 'application/json' }))
    a.download = 'FleetOps-' + day() + '.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 500)
  }
  return (
    <>
      <Heading title="Settings" />
      <ProjectShortcut />
      <Patterns />
      <Rules />
      <Backup />
      <Checks />
      <div className="card">
        <CardHead title="Workspace" />
        <div className="details">
          <div>
            Supervisor
            <button className="link" onClick={() => open('manager')}>
              {db.manager}
            </button>
          </div>
          <div>
            <CalendarDays /> Time zone<b>Asia / Colombo</b>
          </div>
          <div>
            Currency<b>LKR</b>
          </div>
          <div>
            Calculation method
            <button className="link" onClick={() => open('formula')}>
              Operating ROI
            </button>
          </div>
        </div>
      </div>
      <div className="card tile">
        <Database />
        <h2>Browser data</h2>
        <p>
          FleetOps starts with sample data. Changes stay in this browser profile on this site. Export
          before clearing data or changing devices.
        </p>
        <div className="actions">
          <button className="primary" onClick={backup}>
            <Download />
            Export JSON
          </button>
          {!field && (
            <>
              <button className="outline" onClick={() => open('reset', 'demo')}>
                Reload sample data
              </button>
              <button className="outline" onClick={() => open('reset', 'blank')}>
                Start empty
              </button>
            </>
          )}
        </div>
      </div>
    </>
  )
}
const initial = load()
launchPreview(initial)
createRoot(document.getElementById('root')!).render(<App initial={initial} />)
