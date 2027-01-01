import { ProjectPicker } from './ProjectPicker'
import { Directory } from './Directory'
import { useState, type FormEvent } from 'react'
import { membershipApi, denied, type Identity, type Membership } from './membership'
import './live.css'

export function Live({ base }: { base: string }) {
  const [invited, setInvited] = useState(false)
  const [notice, setNotice] = useState('')
  const [identity, setIdentity] = useState<Identity>()
  const [member, setMember] = useState<Membership>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const api = membershipApi(base)
  async function refresh(current: Identity) {
    setBusy(true)
    setMember(undefined)
    setError('')
    try {
      setMember(await api.current(current))
    } catch (failure) {
      if (denied(failure)) {
        setIdentity(undefined)
        setError('Business access expired or was denied. Sign in again.')
      } else setError('Unable to load your business. Check the connection and retry.')
    } finally {
      setBusy(false)
    }
  }

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const values = new FormData(form)
    const username = String(values.get('username')).trim()
    const password = String(values.get('password'))
    setNotice('')
    const separator = username.lastIndexOf('.')
    if (separator < 1 || separator === username.length - 1 || username.includes('@')) {
      setError('Enter your username followed by a dot and your company code.')
      return
    }
    setBusy(true)
    setError('')
    try {
      if (invited) {
        const replacement = String(values.get('replacement'))
        if (
          replacement === password ||
          replacement !== values.get('confirm') ||
          new TextEncoder().encode(replacement).length > 72
        ) {
          setError('Choose a different password of up to 72 UTF-8 bytes and confirm it.')
          return
        }
        await api.accept(username, password, replacement)
        form.reset()
        setInvited(false)
        setNotice('Password changed. Wait for company administrator activation before signing in.')
        return
      }
      const current = await api.signIn(username, password)
      form.reset()
      setIdentity(current)
      if (current.companyCode.toLowerCase() !== username.slice(separator + 1).toLowerCase()) {
        await logout(current)
        setError('The account does not match that company code.')
        return
      }
      await refresh(current)
    } catch (failure) {
      if (invited) {
        setError(
          'Could not confirm acceptance. Check your invitation details or ask the administrator to check its status.',
        )
        return
      }
      setError(
        denied(failure)
          ? 'Check your sign-in details and company code.'
          : 'Unable to sign in. Check the live service and try again.',
      )
    } finally {
      setBusy(false)
    }
  }

  async function logout(current: Identity) {
    setBusy(true)
    setMember(undefined)
    setError('')
    try {
      await api.signOut(current)
    } catch {
      setError('Signed out locally. The server could not confirm session closure.')
    } finally {
      setIdentity(undefined)
      setBusy(false)
    }
  }

  return (
    <main className="fleetLive">
      <section aria-busy={busy}>
        <strong>FleetOps · Live</strong>
        {identity ? (
          <>
            <h1>{member?.companyName || 'Business membership'}</h1>
            {member && (
              <p>
                {member.username} · {member.companyCode} ·{' '}
                {member.companyAdmin ? 'Company administrator' : 'Member'}
              </p>
            )}
            {member && <ProjectPicker base={base} identity={identity} member={member} />}
            {member?.companyAdmin && (
              <Directory
                base={base}
                identity={identity}
                member={member}
                onDenied={() => {
                  setMember(undefined)
                  setIdentity(undefined)
                  setError('Directory access denied. Sign in again.')
                }}
              />
            )}
            <button disabled={busy} onClick={() => refresh(identity)}>
              {busy ? 'Connecting…' : 'Refresh membership'}
            </button>
            <button disabled={busy} onClick={() => logout(identity)}>
              Sign out
            </button>
          </>
        ) : (
          <form onSubmit={login}>
            <h1>{invited ? 'First sign-in' : 'Sign in to your business'}</h1>
            <label>
              Username.CompanyCode
              <input name="username" autoComplete="username" required />
            </label>
            <label>
              {invited ? 'Temporary password' : 'Password'}
              <input name="password" type="password" autoComplete="current-password" required />
            </label>
            {invited && (
              <>
                <label>
                  New password
                  <input
                    name="replacement"
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                  />
                </label>
                <label>
                  Confirm new password
                  <input
                    name="confirm"
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                  />
                </label>
              </>
            )}
            <button disabled={busy}>
              {busy ? 'Please wait…' : invited ? 'Accept invitation' : 'Sign in'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={(event) => {
                event.currentTarget.form?.reset()
                setInvited(!invited)
                setError('')
                setNotice('')
              }}
            >
              {invited ? 'Back to sign in' : 'First sign-in with invitation'}
            </button>
          </form>
        )}
        {notice && <p role="status">{notice}</p>}
        {error && <p role="alert">{error}</p>}
      </section>
    </main>
  )
}
