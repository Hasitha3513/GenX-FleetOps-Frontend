import { Form, type Panel } from './common'
import { requested, temporaryFor } from './recovery'
import { username } from './company'
import { check, today } from './model'
export default {
  title: 'Company password settings',
  scope: 'platform',
  section: 'Workspace',
  view: ({ c, platform, save, fail }) =>
    !platform ? null : (
      <article>
        <h2>
          {c.name} · {c.code.toUpperCase()}
        </h2>
        <p>
          Verify the requester before issuing a temporary password. Share it privately. The user must
          choose a new password before ERP access.
        </p>
        {!c.members.some((m) => requested(c, m)) && (
          <p>No pending password requests for this company.</p>
        )}
        {c.members.map((m) => {
          const at = requested(c, m)
          if (!at) return null
          const label = username(m.login, c)
          return (
            <section className="resetRow" key={m.login}>
              <h3>
                {label} · {m.role}
              </h3>
              <p>Requested {new Date(at).toLocaleString()}</p>
              <Form
                fields={{}}
                label="Reset password"
                submit={async (v) => {
                  try {
                    const credential = await temporaryFor(c, m, v.temporary, v.confirm)
                    save(
                      'Temporary password issued for ' +
                        label +
                        ' · Password change required on next sign-in.',
                      (t) => {
                        const user = t.members.find((x) => x.login === m.login)
                        check(
                          t.id === c.id &&
                            user?.active &&
                            (!user.until || user.until >= today()) &&
                            requested(t, user) === at,
                          'Account or request changed. Refresh to continue.',
                        )
                        user.adminLogin = credential
                        user.epoch++
                      },
                    )
                  } catch (e) {
                    fail((e as Error).message)
                  }
                }}
              >
                <div className="saFields">
                  <label>
                    Temporary password
                    <input
                      name="temporary"
                      type="password"
                      autoComplete="new-password"
                      required
                      minLength={10}
                      maxLength={128}
                      placeholder="10–128 characters"
                    />
                  </label>
                  <label>
                    Confirm temporary password
                    <input
                      name="confirm"
                      type="password"
                      autoComplete="new-password"
                      required
                      minLength={10}
                      maxLength={128}
                    />
                  </label>
                </div>
              </Form>
            </section>
          )
        })}
      </article>
    ),
} satisfies Panel
