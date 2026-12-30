import { useState } from 'react'
import { type Company, type Fields } from './model'
import { ownerMember, prepareAdmin, installAdmin } from './adminLogin'
import { principal } from './company'
import { Form, type Context } from './common'
export function AdminFields({ company }: { company?: Company }) {
  const account = company && ownerMember(company)
  return (
    <section className="adminSetup">
      <h3>Company admin login</h3>
      <p>Use a demo password only. The admin must change it on first sign-in.</p>
      <div className="saFields">
        {!company?.owners.length && (
          <>
            <label>
              Admin full name
              <input required name="adminName" maxLength={100} />
            </label>
            <label>
              Admin email
              <input type="email" name="adminEmail" required maxLength={180} />
            </label>
          </>
        )}
        <label>
          Admin username
          <input
            name="adminUsername"
            required
            autoComplete="off"
            placeholder="e.g. SenuraAdmin"
            defaultValue={account?.adminLogin?.prefix || account?.login.split('@')[0] || ''}
          />
        </label>
        <label>
          Temporary password
          <input
            name="temporaryPassword"
            required
            type="password"
            minLength={10}
            maxLength={128}
            autoComplete="new-password"
            placeholder="10–128 characters"
          />
        </label>
        <label>
          Confirm password
          <input
            name="confirmPassword"
            required
            type="password"
            minLength={10}
            maxLength={128}
            autoComplete="new-password"
          />
        </label>
      </div>
      <small>
        Enter the username prefix only. GeneX FleetOps adds{' '}
        {company ? '.' + company.code.toUpperCase() : '.CompanyCode'} automatically.
      </small>
    </section>
  )
}
export function OwnerAccess({ c, save }: Pick<Context, 'c' | 'save'>) {
  const [error, fail] = useState('')
  const member = ownerMember(c)
  const action = member?.adminLogin ? 'Reset admin login' : 'Set up admin login'
  async function submit(v: Fields) {
    try {
      const login = await prepareAdmin(v, c.code, member)
      save(
        'Admin login saved · ' +
          login.prefix +
          '.' +
          c.code.toUpperCase() +
          ' · Password change required on first sign-in.',
        (t) => installAdmin(t, v, login),
      )
    } catch (e) {
      fail((e as Error).message)
    }
  }
  return (
    <article>
      <h2>Owner access</h2>
      <p>
        {principal(c)} ·{' '}
        {!member
          ? 'Setup required'
          : !member.active
            ? 'Disabled'
            : member.adminLogin
              ? member.adminLogin.temporary
                ? 'Password change required'
                : 'Password changed'
              : 'Legacy demo login'}
      </p>
      {c.status === 'Draft' && (
        <p>Complete owner verification and provisioning to activate ERP access.</p>
      )}
      {member?.adminLogin && (
        <button
          type="button"
          onClick={() =>
            save(member.active ? 'Admin login disabled' : 'Admin login enabled', (t) => {
              const admin = ownerMember(t)!
              admin.active = !admin.active
              admin.epoch++
            })
          }
        >
          {member.active ? 'Disable admin login' : 'Enable admin login'}
        </button>
      )}
      <details open={!member}>
        <summary>{action}</summary>
        {member?.adminLogin && (
          <p>Saving a reset ends existing admin sessions and replaces the previous password.</p>
        )}
        <Form fields={{}} label="Save admin login" submit={submit}>
          <AdminFields company={c} />
          {error && <p role="alert">{error}</p>}
        </Form>
      </details>
    </article>
  )
}
