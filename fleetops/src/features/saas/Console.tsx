import { loadTenant } from './tenant'
import { username } from './company'
import { Login } from './Login'

import { useEffect, useState } from 'react'
import { Building2, Layers3, LogOut } from 'lucide-react'
import {
  initial,
  signIn,
  memberships,
  type Session,
  validSession,
  effective,
  type Platform,
  type Company,
  check,
} from './model'
import { readDirectory, saveDirectory, remember } from '../../services/storage/tenants'
import * as pages from './panels'
import type { Panel } from './common'
import './saas.css'
const panels: Record<string, Panel> = pages
export function Console() {
  const [data, set] = useState<Platform>(() => {
    const raw = readDirectory()
    if (raw) return JSON.parse(raw)
    const seed = initial()
    saveDirectory(JSON.stringify(seed), null)
    return seed
  })
  const session: Session | null = JSON.parse(remember() || 'null')
  const [target, select] = useState(session?.id || data.companies[0].id)
  useEffect(() => {
    function sync(e: StorageEvent) {
      if (e.key === 'fleetops.platform.v1') location.reload()
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  const [page, show] = useState('Overview')
  const [notice, notify] = useState('')
  const [problem, fail] = useState('')
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick((x) => x + 1), 15000)
    return () => clearInterval(id)
  }, [])

  const login = session?.login || ''
  const platform = login === 'platform'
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
            location.reload()
          }}
        >
          Sign out
        </button>
      </main>
    ) : (
      <main>Checking membership…</main>
    )
  const admin = member?.role === 'Administrator'
  const menu = Object.entries(panels).filter(([, v]) =>
    platform ? v.scope !== 'owner' : v.scope === 'all' || (admin && v.scope !== 'platform'),
  )
  function switchCompany(id: string) {
    remember(JSON.stringify(signIn(data, login, id)))
    location.reload()
  }
  function go(next: string, id = target) {
    select(id)
    show(next)
    fail('')
    notify('')
    window.scrollTo(0, 0)
  }
  function save(action: string, fn: (t: Company, d: Platform) => void) {
    try {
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
      d.events.unshift({ action, login, company: t.id, at: new Date().toISOString() })
      saveDirectory(JSON.stringify(d), JSON.stringify(data))
      set(d)
      fail('')
      notify(action)
    } catch (e) {
      fail((e as Error).message)
      notify('')
    }
  }
  const current = menu.find(([key]) => key === page)?.[1] || panels.Overview
  const View = current.view
  return (
    <div className="sa" style={{ '--accent': c.color } as React.CSSProperties}>
      <section className="saRail">
        <h2>
          <Layers3 /> FleetOps
        </h2>
        <small>SAAS · PREVIEW</small>
        {Array.from(new Set(menu.map(([, v]) => v.section))).map((group) => (
          <div key={group}>
            <small>{group}</small>
            {menu
              .filter(([, v]) => v.section === group)
              .map(([key, v]) => (
                <button className={v === current ? 'chosen' : ''} key={key} onClick={() => go(key)}>
                  {v.title}
                </button>
              ))}
          </div>
        ))}
        <button
          onClick={() => {
            remember('')
            location.reload()
          }}
        >
          <LogOut size={16} /> Sign out
        </button>
      </section>
      <main>
        <div className="saTop">
          {!platform && (
            <button className="saPrimary" onClick={() => location.assign('?saas=erp')}>
              Open FleetOps ERP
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
        <small>FleetOps / {current.section}</small>
        <h1>{current.title}</h1>
        {problem && <p role="alert">{problem}</p>}
        {notice && <p role="status">{notice}</p>}
        <View key={page + c.id + data.rev} {...{ data, c, platform, member, login, go, save, fail }} />
        <footer>{c.profile.footer} · Frontend preview · Synthetic data in this browser only</footer>
      </main>
    </div>
  )
}
