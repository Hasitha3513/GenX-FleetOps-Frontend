import { useState } from 'react'
import { ArrowRight, Eye, EyeOff, Layers3, Truck, Building2, MapPin } from 'lucide-react'
import type { Platform } from './model'
import { companySession } from './company'
import { remember } from '../../services/storage/tenants'
export function Login({ data }: { data: Platform }) {
  const [name, set] = useState(''),
    [pass, password] = useState(''),
    [error, fail] = useState(''),
    [visible, reveal] = useState(false)
  return (
    <div className="sa saLogin">
      <section className="saHero">
        <div className="saWordmark">
          <Layers3 size={33} />
          FleetOps
        </div>
        <div>
          <small>FLEET MANAGEMENT</small>
          <h1>
            Your fleet.
            <br />
            One workspace.
          </h1>
          <p>Manage plant, people and projects across every site.</p>
        </div>
        <svg className="saRoute" viewBox="0 0 480 170" aria-hidden="true">
          <defs>
            <pattern id="grid" width="18" height="18" patternUnits="userSpaceOnUse">
              <circle cx="6" cy="6" r="1.4" fill="#bdeedf" opacity=".23" />
            </pattern>
          </defs>
          <rect width="480" height="170" fill="url(#grid)" />
          <path
            d="M36 116H98Q118 116 132 102L178 56Q190 44 208 44H256Q271 44 283 56L314 87Q326 99 346 99H379Q395 99 407 87L448 46"
            stroke="#76eac7"
            strokeWidth="3"
            fill="none"
            strokeDasharray="7 6"
          />
          {[
            [36, 116],
            [232, 44],
            [448, 46],
          ].map(([x, y], i) => (
            <g key={x} transform={'translate(' + x + ',' + y + ')'}>
              <circle r="24" fill="#144e4a" stroke="#76eac7" />
              {i === 0 ? (
                <Building2 x="-12" y="-12" />
              ) : i === 1 ? (
                <Truck x="-12" y="-12" />
              ) : (
                <MapPin x="-12" y="-12" />
              )}
            </g>
          ))}
        </svg>
      </section>
      <article>
        <small>FLEETOPS · LOCAL PREVIEW</small>
        <h2>Company sign in</h2>
        <p>Use your username followed by your company code.</p>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            try {
              const session = companySession(data, name, pass)
              remember(JSON.stringify(session))
              location.replace('?saas=1')
            } catch (e) {
              fail((e as Error).message)
            }
          }}
        >
          <label>
            Username.CompanyCode
            <input
              name="username"
              required
              autoCapitalize="none"
              autoComplete="off"
              spellCheck={false}
              value={name}
              onChange={(e) => {
                set(e.target.value)
                fail('')
              }}
              placeholder="owner.ABC"
            />
          </label>
          <label>
            Demo password
            <span className="saSecret">
              <input
                name="password"
                required
                autoComplete="off"
                type={visible ? 'text' : 'password'}
                value={pass}
                onChange={(e) => {
                  password(e.target.value)
                  fail('')
                }}
                placeholder="Company code in capitals"
              />
              <button
                type="button"
                aria-label={visible ? 'Hide password' : 'Show password'}
                onClick={() => reveal(!visible)}
              >
                {visible ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </span>
          </label>
          {error && <p role="alert">{error}</p>}
          <button className="saPrimary">
            Sign in <ArrowRight size={17} />
          </button>
        </form>
        <p>
          Try <b>owner.ABC</b> with <b>ABC</b>. Use sample data only.
        </p>
        <details>
          <summary>More demo accounts</summary>
          <p>Use the uppercase company code as the demo password. Select a username to fill the form.</p>
          {[
            'owner.ABC',
            'owner.METRO',
            'owner.XYZ',
            'owner.GREEN',
            'owner.CITY',
            'hr.ABC',
            'driver.ABC',
            'stores.METRO',
            'director.ABC',
            'director.METRO',
            'platform',
          ].map((x) => (
            <button
              key={x}
              type="button"
              onClick={() => {
                set(x)
                password(x.split('.')[1] || 'FLEETOPS')
                fail('')
              }}
            >
              {x}
            </button>
          ))}
          <p>Platform admin uses platform / FLEETOPS. This local demo does not verify real passwords.</p>
        </details>
      </article>
    </div>
  )
}
