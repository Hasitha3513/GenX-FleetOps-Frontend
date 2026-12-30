import { useState } from 'react'
import { Building2, Layers3, LogOut } from 'lucide-react'
import { initial, type Platform, type Company, check } from './model'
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
  const [target, select] = useState(data.companies[0].id)
  const [page, show] = useState('Overview')
  const [notice, notify] = useState('')
  const [problem, fail] = useState('')
  const login = 'platform'
  const platform = true
  const c = data.companies.find((t) => t.id === target)!
  const menu = Object.entries(panels).filter(([, v]) => platform || v.scope !== 'platform')
  function go(next: string, id = target) {
    select(id)
    show(next)
    fail('')
    notify('')
    window.scrollTo(0, 0)
  }
  function save(action: string, fn: (t: Company, d: Platform) => void) {
    try {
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
    <div className="sa">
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
          <span>
            <Building2 size={18} /> {login}
          </span>
          <select aria-label="Company context" value={c.id} onChange={(e) => go(page, e.target.value)}>
            {data.companies.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
        <small>FleetOps / {current.section}</small>
        <h1>{current.title}</h1>
        {problem && <p role="alert">{problem}</p>}
        {notice && <p role="status">{notice}</p>}
        <View key={page + c.id + data.rev} {...{ data, c, platform, login, go, save, fail }} />
        <footer>Frontend preview · Synthetic data in this browser only</footer>
      </main>
    </div>
  )
}
