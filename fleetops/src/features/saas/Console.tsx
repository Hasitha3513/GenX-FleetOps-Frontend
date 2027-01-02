import { recoveryPrefix, requests } from './recovery'
import { loadTenant } from './tenant'
import { username } from './company'
import { Login } from './Login'

import { useEffect, useState } from 'react'
import {
  Building2,
  LogOut,
  LayoutDashboard,
  BadgeCheck,
  Network,
  Landmark,
  UserRoundCog,
  KeyRound,
  ShieldCheck,
  CreditCard,
  Boxes,
  Receipt,
  ClipboardCheck,
  Server,
  Database,
  LockKeyhole,
  Headphones,
  Bell,
  Palette,
  ChartColumn,
  Sparkles,
  type LucideIcon,
} from 'lucide-react'
import {
  memberships,
  type Session,
  validSession,
  effective,
  type Platform,
  type Company,
  check,
} from './model'
import { saveDirectory, remember } from '../../services/storage/tenants'
import * as pages from './panels'
import type { Panel } from './common'
import './saas.css'
const navIcons: Record<string, LucideIcon> = {
  Overview: LayoutDashboard,
  Companies: Building2,
  Business: Landmark,
  Owners: BadgeCheck,
  PasswordSettings: KeyRound,
  Units: Network,
  Accounts: UserRoundCog,
  Roles: KeyRound,
  Policies: ShieldCheck,
  Subscriptions: CreditCard,
  Modules: Boxes,
  Billing: Receipt,
  Workflow: ClipboardCheck,
  Controls: ShieldCheck,
  Provision: Server,
  Operations: Database,
  Security: LockKeyhole,
  Support: Headphones,
  Inbox: Bell,
  Brand: Palette,
  Analytics: ChartColumn,
  Assistant: Sparkles,
}
const panels: Record<string, Panel> = pages
function readSession(): Session | null {
  const raw = remember()
  if (!raw) return null
  try {
    const s = JSON.parse(raw)
    if (
      typeof s?.login === 'string' &&
      typeof s.id === 'string' &&
      Number.isFinite(s.started) &&
      Number.isInteger(s.epoch)
    )
      return s
  } catch {
    // Keep the company directory intact when this tab's session is damaged.
  }
  remember('')
  return null
}
export function Console({ directory }: { directory: Platform }) {
  const [data, set] = useState<Platform>(directory)
  const session = readSession()
  const [target, select] = useState(session?.id || data.companies[0].id)
  useEffect(() => {
    function sync(e: StorageEvent) {
      if (e.key?.startsWith(recoveryPrefix)) tick((x) => x + 1)
      if (e.key === 'fleetops.platform.v1') location.reload()
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  const [page, show] = useState(
    new URLSearchParams(location.search).get('recovery') === '1' ? 'Operations' : 'Overview',
  )
  const [notice, notify] = useState('')
  const [problem, fail] = useState('')
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick((x) => x + 1), 15000)
    return () => clearInterval(id)
  }, [])

  const login = session?.login || ''
  const platform =
    login === 'platform' &&
    session?.id === '' &&
    session.epoch === 0 &&
    Date.now() >= session.started &&
    Date.now() - session.started < 7200000
  const count = platform ? requests(data).length : 0
  const choices = platform ? data.companies : memberships(data, login)
  const c = choices.find((t) => t.id === target)!
  const member = c?.members.find((m) => m.login === login)
  const [verified, verify] = useState('')
  useEffect(() => {
    if (!member?.employee || !c) return
    let active = true
    loadTenant(c)
      .then(({ db }) => {
        const e = db.hr?.people.find((x) => x.id === member.employee)
        if (active)
          verify(
            e?.status === 'Active' && (member.role !== 'Driver' || (e.driver && e.operator !== 'no'))
              ? c.id
              : 'denied',
          )
      })
      .catch(() => {
        if (active) verify('denied')
      })
    return () => {
      active = false
    }
  }, [member, c])
  if (!session || !c || (!platform && !validSession(c, session))) return <Login data={data} />
  if (member?.employee && verified !== c.id)
    return verified === 'denied' ? (
      <main>
        HR membership unavailable.{' '}
        <button
          onClick={() => {
            remember('')
            location.replace('?saas=1')
          }}
        >
          Sign out
        </button>
      </main>
    ) : (
      <main>Checking membership…</main>
    )
  const admin = member?.role === 'Administrator'
  const menu = Object.keys(navIcons)
    .map((key): [string, Panel] => [key, panels[key]])
    .filter(([, v]) =>
      platform ? v.scope !== 'owner' : v.scope === 'all' || (admin && v.scope !== 'platform'),
    )
  function switchCompany(id: string) {
    const next = choices.find((t) => t.id === id)
    if (!next) return
    remember('')
    location.replace('?saas=1&switch=' + encodeURIComponent(username(login, next)))
  }
  function go(next: string, id = target) {
    select(id)
    show(next)
    fail('')
    notify('')
    window.scrollTo(0, 0)
  }
  function save(action: string, fn: (t: Company, d: Platform) => void, committed?: () => void) {
    try {
      check(
        session &&
          JSON.stringify(session) === remember() &&
          (!platform || Date.now() - session.started < 7200000),
        'Session changed. Sign in again.',
      )
      if (!platform) {
        check(session && validSession(c, session), 'Session expired')
        check(
          effective(c) !== 'Read only',
          'Subscription is read only. Contact your platform administrator.',
        )
      }
      const d = structuredClone(data)
      const t = d.companies.find((x) => x.id === c.id)!
      fn(t, d)
      check(t.name, 'Enter a business name')
      d.rev++
      const created = d.companies.find((x) => !data.companies.some((y) => y.id === x.id))
      d.events.unshift({ action, login, company: created?.id ?? t.id, at: new Date().toISOString() })
      saveDirectory(JSON.stringify(d), JSON.stringify(data))
      committed?.()
      set(d)
      if (created) go('Business', created.id)
      fail('')
      notify(action)
    } catch (e) {
      fail((e as Error).message)
      notify('')
    }
  }
  const current = menu.find(([key]) => key === page)?.[1] || panels.Overview
  const View = current.view
  const PageIcon = navIcons[page] || LayoutDashboard
  return (
    <div className="sa foConsole" style={{ '--accent': c.color } as React.CSSProperties}>
      <section className="saRail">
        <h2>
          <img src="/fleetops/mark.svg" alt="" /> GeneX FleetOps
        </h2>
        <small>{platform ? 'Platform admin' : 'Company workspace'}</small>
        {Array.from(new Set(menu.map(([, v]) => v.section))).map((group) => (
          <div key={group}>
            <small>{group}</small>
            {menu
              .filter(([, v]) => v.section === group)
              .map(([key, v]) => {
                const Icon = navIcons[key]
                return (
                  <button
                    aria-current={v === current ? 'page' : undefined}
                    className={v === current ? 'chosen' : ''}
                    key={key}
                    onClick={() => go(key)}
                  >
                    <Icon size={17} />
                    {v.title}
                    {key === 'Inbox' && count > 0 && <b className="resetCount">{count}</b>}
                  </button>
                )
              })}
          </div>
        ))}
        <button
          onClick={() => {
            remember('')
            location.replace('?saas=1')
          }}
        >
          <LogOut size={16} /> Sign out
        </button>
      </section>
      <main>
        <div className="saTop">
          {!platform && (
            <button className="saPrimary" onClick={() => location.assign('?saas=erp')}>
              Open GeneX FleetOps ERP
            </button>
          )}
          <span>
            <Building2 size={18} /> {username(login, c)} · {c.profile.brand || c.name}
          </span>
          {choices.length > 1 && (
            <select
              aria-label="Company context"
              value={c.id}
              onChange={(e) => (platform ? go(page, e.target.value) : switchCompany(e.target.value))}
            >
              {choices.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          )}
        </div>
        {current !== panels.Overview && (
          <div className="suiteTitle">
            <span className="suiteIcon">
              <PageIcon size={25} />
            </span>
            <div>
              <small>
                {current.section} / {c.code.toUpperCase()}
              </small>
              <h1>{current.title}</h1>
            </div>
            <button onClick={() => go('Overview')}>
              <LayoutDashboard size={16} />
              Overview
            </button>
          </div>
        )}
        {count > 0 && page !== 'Inbox' && page !== 'PasswordSettings' && (
          <button className="resetBanner" onClick={() => go('Inbox')}>
            <Bell size={17} /> GeneX Admin · {count} password reset{' '}
            {count === 1 ? 'request' : 'requests'} · View notifications
          </button>
        )}
        {problem && <p role="alert">{problem}</p>}
        {notice && <p role="status">{notice}</p>}
        <View
          key={page + c.id + (page === 'Controls' ? '' : data.rev)}
          {...{ data, c, platform, member, login, go, save, fail }}
        />
        <footer>{c.profile.footer} · Frontend preview · Synthetic data in this browser only</footer>
      </main>
    </div>
  )
}
