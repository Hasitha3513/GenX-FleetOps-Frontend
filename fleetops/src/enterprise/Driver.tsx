import { FieldTasks } from './FieldTasks'
import { tr } from './lang'
import { useState } from 'react'
import { ScanLine } from 'lucide-react'
import { useApp, Select } from '../ui'
import { canAct, can } from './access'
import { flush } from './running'
export function Driver() {
  const { save, open, actor, db } = useApp(),
    [lang, set] = useState(localStorage.getItem('driver-lang') || 'English')
  const msg =
    lang === 'සිංහල'
      ? ['ධාවනය ආරම්භ කරන්න හෝ අවසන් කරන්න', 'කේතය කියවන්න', 'නැවත උත්සාහ කරන්න']
      : lang === 'தமிழ்'
        ? ['பயணத்தை தொடங்கவும் அல்லது முடிக்கவும்', 'குறியீட்டை ஸ்கேன் செய்யவும்', 'மீண்டும் முயற்சி']
        : ['Start or finish your run', 'Scan QR', 'Retry queue']
  return (
    <section lang={lang === 'සිංහල' ? 'si' : lang === 'தமிழ்' ? 'ta' : 'en'} className="card block">
      <div className="workspaceTitle">
        <h2>{msg[0]}</h2>
        <Select
          label="Language"
          value={lang}
          onChange={(e) => {
            set(e.target.value)
            localStorage.setItem('driver-lang', e.target.value)
          }}
        >
          <option>English</option>
          <option>සිංහල</option>
          <option>தமிழ்</option>
        </Select>
      </div>
      <p className="muted">
        {actor.name} · {tr(navigator.onLine ? 'Online' : 'Offline')} · {tr('Browser only')}
      </p>
      {canAct(actor, db, 'post') && can(actor, db, 'scan') && (
        <div className="actions">
          <button className="primary" style={{ minHeight: 52 }} onClick={() => open('scan')}>
            <ScanLine />
            {msg[1]}
          </button>
          <button
            className="outline"
            onClick={() =>
              save((d) => {
                if (!navigator.onLine) throw Error('Reconnect to retry')
                flush(d, actor)
              }, 'Queue checked locally')
            }
          >
            {msg[2]}
          </button>
          {actor.person && (
            <button className="outline" onClick={() => open('code', actor.person, 'driver')}>
              {tr('My QR')}
            </button>
          )}
        </div>
      )}
      {actor.role === 'Driver' && canAct(actor, db, 'post') && <FieldTasks />}
      <p>
        {db.runs
          .filter((r) => r.state === 'Running')
          .map((x) => db.vehicles.find((v) => v.id === x.vehicle)?.assetLabel!)
          .join(' · ')}
      </p>
    </section>
  )
}
