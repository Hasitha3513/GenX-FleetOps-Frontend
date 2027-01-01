import { useState, type FormEvent } from 'react'
import { directoryApi } from './directory'
import { denied, type Identity, type Membership } from './membership'

type DirectoryData = Awaited<ReturnType<ReturnType<typeof directoryApi>['load']>>
type Props = { base: string; identity: Identity; member: Membership; onDenied: () => void }

export function Directory({ base, identity, member, onDenied }: Props) {
  const api = directoryApi(base, identity, member)
  const [data, setData] = useState<DirectoryData>()
  const [selected, setSelected] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [issued, setIssued] = useState<{ login: string; temporaryPassword: string }>()
  const pending = data?.invitations.find((item) => item.userId === selected)
  const user = data?.users.find((u) => u.user_id === selected)
  const grants = data?.assignments.filter((a) => a.user_id === selected) ?? []
  const choices =
    data?.permissions.filter((p) => !grants.some((g) => g.permission_id === p.permission_id)) ?? []

  async function load(write?: () => Promise<string>) {
    setIssued(undefined)
    setBusy(true)
    setMessage('')
    let saved = false
    try {
      if (write) {
        const target = await write()
        saved = true
        setSelected(target)
      }
      setData(await api.load())
      if (saved) setMessage('Saved. Directory refreshed.')
    } catch (error) {
      if (denied(error)) {
        onDenied()
        return
      }
      setData(undefined)
      setMessage(
        saved
          ? 'Saved. Reload the directory to see the change.'
          : write
            ? 'Could not confirm the change. Reload and check the directory before retrying.'
            : 'Directory unavailable. Try again.',
      )
    } finally {
      setBusy(false)
    }
  }

  function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    event.currentTarget.reset()
    void load(async () => {
      const invitation = await api.invite(String(fields.get('employee')), String(fields.get('username')))
      setIssued(invitation)
      return invitation.userId
    })
  }

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    const password = String(fields.get('password'))
    if (password.trim() !== password || new TextEncoder().encode(password).length > 72) {
      setMessage('Use up to 72 UTF-8 bytes with no leading or trailing spaces.')
      return
    }
    form.reset()
    void load(
      async () =>
        (await api.create(String(fields.get('username')), String(fields.get('email')), password))
          .user_id,
    )
  }

  function assign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    void load(async () => {
      await api.assign(
        selected,
        String(fields.get('permission')),
        fields.get('decision') === 'DENY' ? 'DENY' : 'GRANT',
      )
      return selected
    })
  }

  return (
    <div className="fleetDirectory">
      <button disabled={busy} onClick={() => load()}>
        {busy ? 'Loading…' : data ? 'Refresh directory' : 'Open user directory'}
      </button>
      {message && <p role="status">{message}</p>}
      {issued && (
        <div role="status">
          <p>
            Share these details privately with the employee. The temporary password expires in seven days
            and is shown once.
          </p>
          <p>{issued.login}</p>
          <code>{issued.temporaryPassword}</code>
          <button onClick={() => setIssued(undefined)}>Hide credentials</button>
        </div>
      )}
      {data && (
        <fieldset disabled={busy}>
          <legend>Company users ({data.users.length})</legend>
          <details>
            <summary>Invite an HR employee</summary>
            {data.employees.length === 0 ? (
              <p>No unlinked active employees with work email.</p>
            ) : (
              <form onSubmit={invite}>
                <label>
                  HR employee
                  <select name="employee" required defaultValue="">
                    <option value="">Select employee</option>
                    {data.employees.map((person) => (
                      <option key={person.employeeId} value={person.employeeId}>
                        {person.code} · {person.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Sign-in name
                  <input name="username" required maxLength={50} pattern="[^@ ]+" autoComplete="off" />
                </label>
                <button>Issue invitation</button>
              </form>
            )}
          </details>
          <details>
            <summary>Add a named user</summary>
            <p>Direct setup creates an active account without an HR invitation.</p>
            <form onSubmit={create}>
              <label>
                Username
                <input name="username" required pattern="[^@ ]+" autoComplete="off" />
              </label>
              <label>
                Email
                <input name="email" type="email" required />
              </label>
              <label>
                Initial password
                <input
                  type="password"
                  name="password"
                  minLength={8}
                  autoComplete="new-password"
                  required
                />
              </label>
              <button>Create active member</button>
            </form>
          </details>
          <label>
            Company account
            <select
              value={selected}
              onChange={(event) => {
                setIssued(undefined)
                setSelected(event.target.value)
                setMessage('')
              }}
            >
              <option value="">Select a user</option>
              {data.users.map((u) => (
                <option key={u.user_id} value={u.user_id}>
                  {u.username} · {u.email}
                </option>
              ))}
            </select>
          </label>
          {pending && <p>Invitation · {pending.state}</p>}
          {pending && pending.state !== 'ACCEPTED' && (
            <button
              onClick={() => {
                if (
                  window.confirm(
                    'Invalidate the old password and issue a new invitation for ' + user?.username + '?',
                  )
                ) {
                  setIssued(undefined)
                  void load(async () => {
                    const next = await api.reissue(selected)
                    setIssued(next)
                    return selected
                  })
                }
              }}
            >
              Reissue invitation
            </button>
          )}
          {pending?.state === 'ACCEPTED' && (
            <button
              onClick={() =>
                load(async () => {
                  await api.activate(selected)
                  return selected
                })
              }
            >
              Activate {user?.username}
            </button>
          )}
          {user && !pending && (
            <>
              <p>
                {user.is_locked ? 'Locked' : user.is_active ? 'Active' : 'Inactive'} ·{' '}
                {user.is_company_admin ? 'Administrator' : 'Member'}
              </p>
              <h2>Direct permissions</h2>
              <p>
                Removing an entry leaves role permissions in place. Removing a denial may restore access.
              </p>
              {grants.length === 0 && <p>No direct permissions.</p>}
              {grants.map((g) => (
                <div key={g.user_permission_id}>
                  {g.permission_code} · {g.grant_type}
                  <button
                    onClick={() => {
                      if (
                        window.confirm(
                          'Remove ' +
                            g.grant_type +
                            ' for ' +
                            user.username +
                            ' on ' +
                            g.permission_code +
                            '?',
                        )
                      )
                        void load(async () => {
                          await api.revoke(g.user_permission_id)
                          return selected
                        })
                    }}
                  >
                    Remove {g.grant_type.toLowerCase()}
                  </button>
                </div>
              ))}
              {user.is_active && !user.is_locked && choices.length > 0 && (
                <form key={selected} onSubmit={assign}>
                  <label>
                    Permission
                    <select name="permission" required defaultValue="">
                      <option value="">Choose permission</option>
                      {choices.map((p) => (
                        <option key={p.permission_id} value={p.permission_id}>
                          {p.permission_code}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Decision
                    <select name="decision">
                      <option value="GRANT">Grant</option>
                      <option value="DENY">Deny</option>
                    </select>
                  </label>
                  <button>Apply to {user.username}</button>
                </form>
              )}
            </>
          )}
        </fieldset>
      )}
    </div>
  )
}
