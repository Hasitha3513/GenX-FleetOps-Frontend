import { useState } from 'react'
import { Layers3 } from 'lucide-react'
import { type Platform, signIn, memberships } from './model'
import { remember } from '../../services/storage/tenants'
export function Login({ data }: { data: Platform }) {
  const [name, set] = useState(''),
    [error, fail] = useState('')
  const [pick, choose] = useState('')
  function enter(username: string, id?: string) {
    if (!id && memberships(data, username.trim().toLowerCase()).length > 1) {
      choose(username.trim().toLowerCase())
      fail('')
      return
    }
    try {
      remember(JSON.stringify(signIn(data, username, id)))
      location.reload()
    } catch (e) {
      fail((e as Error).message)
    }
  }
  return (
    <div className="sa saLogin">
      <section>
        <Layers3 size={43} />
        <b>FleetOps</b>
        <h1>One workspace for your entire fleet.</h1>
        <p>Plant, people and projects across five sample companies.</p>
      </section>
      <article>
        <small>FLEETOPS · LOCAL PREVIEW</small>
        <h2>Choose your workspace</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            enter(name)
          }}
        >
          <label>
            Demo username
            <input
              autoComplete="off"
              value={name}
              onChange={(e) => set(e.target.value)}
              required
              placeholder="owner@abc"
            />
          </label>
          <button className="saPrimary">Continue</button>
        </form>
        {pick && (
          <div>
            <h3>Select company</h3>
            {memberships(data, pick).map((t) => (
              <button key={t.id} onClick={() => enter(pick, t.id)}>
                {t.name}
              </button>
            ))}
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        <p>Try a demo profile</p>
        {['platform', 'owner@abc', 'hr@abc', 'driver@abc', 'stores@metro', 'director'].map((x) => (
          <button
            key={x}
            onClick={() => {
              set(x)
              enter(x)
            }}
          >
            {x}
          </button>
        ))}
        <p>Simulated sign-in only. No password required. Use sample data only.</p>
      </article>
    </div>
  )
}
