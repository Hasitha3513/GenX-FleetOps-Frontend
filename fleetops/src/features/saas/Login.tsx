import { identify, requestReset, requested } from './recovery'
import { senuraLogin, samplePassword, senuraName } from './senura'
import '@fontsource-variable/dm-sans'
import { useState } from 'react'
import { Eye, EyeOff, UserRound, LockKeyhole, Users, ChevronDown, Check } from 'lucide-react'
import type { Platform } from './model'
import { FirstLogin, replaceTemporary } from './adminLogin'
import { loginDestination } from './tenant'
import { remember, readDirectory, saveDirectory } from '../../services/storage/tenants'
const samples = [
  'owner.ABC',
  'Hasitha3513.HMTP',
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
]
export function Login({ data }: { data: Platform }) {
  const accounts = [
    ...new Set([
      ...samples,
      ...data.companies
        .filter(
          (c) =>
            !c.members.some((m) => m.adminLogin && m.login === 'owner@' + c.code) &&
            !c.id.startsWith('fo-') &&
            ['Active', 'Trial', 'Grace', 'Read only'].includes(c.status) &&
            c.members.some((m) => m.active && m.login === 'owner@' + c.code),
        )
        .map((c) => 'owner.' + c.code.toUpperCase()),
    ]),
  ]
  const sce = senuraLogin(data)
  const direct = new URLSearchParams(window.location.search).get('company')?.toLowerCase() === 'sce'
  const [sent, setSent] = useState(false)
  const [changing, change] = useState(false)
  const [name, set] = useState(
      direct && sce ? sce.name : new URLSearchParams(window.location.search).get('switch') || '',
    ),
    [pass, password] = useState(direct && sce?.temporary ? samplePassword : ''),
    [error, fail] = useState(''),
    [visible, reveal] = useState(false),
    [list, expand] = useState(false),
    [busy, pending] = useState(false)
  function resolve(value: string) {
    try {
      return identify(data, value)
    } catch {
      return undefined
    }
  }
  const account = resolve(name)
  const company = account?.company,
    member = account?.member
  const waiting = company && member && requested(company, member)
  function fill(value: string, demo = true) {
    set(value)
    const match = resolve(value)
    password(
      demo && match && match.company
        ? match.member?.adminLogin
          ? sce?.temporary && sce.name === value
            ? samplePassword
            : ''
          : match.company.code.toUpperCase()
        : '',
    )
    reveal(false)
    fail('')
    expand(false)
    setSent(false)
  }
  return (
    <div className="sa saLogin">
      <section className="foPhoto">
        <img src="/fleetops/fleet-service.webp" alt="" fetchPriority="high" />
        <div className="foBrand">
          <svg width="38" height="34" viewBox="0 0 42 38" aria-hidden="true">
            <path fill="currentColor" d="M10 2h32l-4 8H6zm-5 12h26l-4 8H1zm0 12h13l-4 8H1z" />
          </svg>
          GeneX FleetOps
        </div>
        <div className="foCaption">
          <div className="foLabel">Fleet management</div>
          <h1>
            Every machine.
            <br />
            Every site.
          </h1>
          <p>Track equipment, fuel and maintenance across your projects.</p>
        </div>
      </section>
      <main className="foForm">
        <div className="foAccount">
          <div className="foLabel">Company sign in</div>
          {new URLSearchParams(location.search).get('restored') === '1' && (
            <p role="status">
              Restore complete. Sign in with the company password used when the backup was created.
            </p>
          )}
          {changing ? (
            <>
              <h2>Change password</h2>
              <p>{name} · Choose a different demo password with 10–128 characters to continue.</p>
              <form
                onSubmit={async (e) => {
                  e.preventDefault()
                  if (busy) return
                  const form = new FormData(e.currentTarget)
                  pending(true)
                  fail('')
                  try {
                    const original = JSON.stringify(data)
                    const next = String(form.get('next'))
                    const updated = await replaceTemporary(
                      data,
                      name,
                      pass,
                      next,
                      String(form.get('confirm')),
                    )
                    if (identify(updated, name).member?.invitation?.stage === 'Accepted') {
                      saveDirectory(JSON.stringify(updated), original)
                      remember('')
                      change(false)
                      password('')
                      pending(false)
                      fail(
                        'Invitation accepted. Your company administrator must activate access before you can sign in.',
                      )
                      return
                    }
                    const { session, url } = await loginDestination(updated, name, next)
                    saveDirectory(JSON.stringify(updated), original)
                    remember(JSON.stringify(session))
                    location.replace(url)
                  } catch (e) {
                    fail((e as Error).message)
                    pending(false)
                  }
                }}
              >
                {[
                  ['next', 'New password'],
                  ['confirm', 'Confirm new password'],
                ].map(([id, label]) => (
                  <div key={id}>
                    <label htmlFor={id}>{label}</label>
                    <div className="foField">
                      <LockKeyhole size={18} />
                      <input
                        type="password"
                        id={id}
                        name={id}
                        disabled={busy}
                        required
                        minLength={10}
                        maxLength={128}
                        autoComplete="new-password"
                      />
                    </div>
                  </div>
                ))}
                {error && <p role="alert">{error}</p>}
                <button className="foSubmit" disabled={busy}>
                  {busy ? 'Saving…' : 'Change password and sign in'}
                </button>
                <button
                  className="backToLogin"
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    change(false)
                    password('')
                    fail('')
                    reveal(false)
                  }}
                >
                  Back to sign in
                </button>
              </form>
              <p className="foHelp">Demo only. Do not reuse a real password.</p>
            </>
          ) : (
            <>
              <div aria-live="polite">
                <h2 className="foWelcome">{account ? 'Welcome to ' + account.name : 'Welcome back'}</h2>
                <p>
                  {company
                    ? 'Company code · ' +
                      company.code.toUpperCase() +
                      ' · Enter your password to continue.'
                    : account
                      ? 'Platform administrator sign in'
                      : 'Enter your username and company code to find your workspace.'}
                </p>
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault()
                  if (busy) return
                  pending(true)
                  fail('')
                  try {
                    identify(data, name)
                    const original = readDirectory()
                    const { session, url } = await loginDestination(data, name, pass)
                    if (original !== readDirectory() || original !== JSON.stringify(data))
                      throw Error('Company settings changed. Refresh before signing in.')
                    remember(JSON.stringify(session))
                    location.replace(url)
                  } catch (e) {
                    pending(false)
                    if (e instanceof FirstLogin) {
                      remember('')
                      change(true)
                      return
                    }
                    fail((e as Error).message)
                  }
                }}
              >
                <label htmlFor="foName">Username</label>
                <div className="foField">
                  <UserRound size={19} />
                  <input
                    id="foName"
                    name="username"
                    disabled={busy}
                    aria-label="Username.CompanyCode"
                    required
                    autoCapitalize="none"
                    autoComplete="off"
                    spellCheck={false}
                    value={name}
                    onChange={(e) => fill(e.target.value, false)}
                    placeholder="Hasitha3513.HMTP"
                  />
                </div>
                {account && (
                  <>
                    <label htmlFor="foPass">
                      {member?.adminLogin?.temporary ? 'Temporary password' : 'Password'}
                    </label>
                    <div className="foField">
                      <LockKeyhole size={18} />
                      <input
                        id="foPass"
                        name="password"
                        disabled={busy}
                        required
                        autoComplete="off"
                        type={visible ? 'text' : 'password'}
                        value={pass}
                        onChange={(e) => {
                          password(e.target.value)
                          fail('')
                        }}
                        placeholder="Enter password"
                      />
                      <button
                        type="button"
                        aria-label={visible ? 'Hide password' : 'Show password'}
                        onClick={() => reveal(!visible)}
                      >
                        {visible ? <EyeOff size={19} /> : <Eye size={19} />}
                      </button>
                    </div>
                    {company && member && (
                      <div className="resetLink">
                        <button
                          type="button"
                          disabled={busy || !!waiting || sent}
                          onClick={() => {
                            try {
                              requestReset(data, name)
                              setSent(true)
                              password('')
                              fail('')
                            } catch (e) {
                              fail((e as Error).message)
                            }
                          }}
                        >
                          {waiting || sent ? 'Reset requested' : 'Forgot password?'}
                        </button>
                        {member.adminLogin?.temporary && <small>Change required after sign-in</small>}
                      </div>
                    )}
                  </>
                )}
                {error && <p role="alert">{error}</p>}
                {company && (waiting || sent) && (
                  <div className="sceRecovery" role="status">
                    <b>Request sent to GeneX Admin</b>
                    <p>
                      {company.name} · {name.trim()}
                    </p>
                    <p>
                      Notifications are local to this browser profile. Ask your admin for a temporary
                      password. Refresh after the reset and sign in to set your new password.
                    </p>
                  </div>
                )}
                <button disabled={busy} className="foSubmit">
                  {busy ? 'Opening workspace…' : account ? 'Sign in' : 'Find company'}
                </button>
              </form>
              <div className="foBreak">Try the demo</div>
              <div className="foQuick" inert={busy}>
                <button onClick={() => fill('Hasitha3513.HMTP')}>
                  {name === 'Hasitha3513.HMTP' ? <Check size={17} /> : <Users size={17} />}Company owner
                </button>
                <button onClick={() => expand(!list)} aria-expanded={list}>
                  More accounts <ChevronDown size={17} />
                </button>
              </div>
              {sce && (
                <button
                  type="button"
                  disabled={busy}
                  className="sceAccount"
                  onClick={() => fill(sce.name)}
                >
                  <Users size={18} />
                  <span>
                    {senuraName}
                    <small>{sce.name}</small>
                  </span>
                  {name === sce.name && <Check size={18} />}
                </button>
              )}
              {list && (
                <div className="foOptions" inert={busy}>
                  {accounts.map((x) => (
                    <button key={x} onClick={() => fill(x)}>
                      {x}
                    </button>
                  ))}
                </div>
              )}
              <p className="foHelp">
                {sce?.temporary && name.trim().toLowerCase() === sce.name.toLowerCase()
                  ? 'Temporary demo password · ' + samplePassword
                  : account && !company
                    ? 'Platform admin · platform / FLEETOPS'
                    : member?.adminLogin
                      ? member.adminLogin.temporary
                        ? 'Use the temporary password issued by your admin.'
                        : 'Use your current password.'
                      : company
                        ? 'Demo password · ' + company.code.toUpperCase()
                        : 'Example · SenuraAdmin.SCE'}
                <br />
                This preview stores sample data in this browser only.
              </p>
            </>
          )}
        </div>
      </main>
    </div>
  )
}
