import { useState } from 'react'
import { Building2, Pencil } from 'lucide-react'
import { Form, FieldGrid, type Panel } from './common'
import { effective, today } from './model'
import { updateBusiness, principal } from './company'
const groups: Record<string, Record<string, string | string[]>> = {
  'Business details': {
    'name|Legal name': 'text',
    'trade|Trading name?': 'text',
    'sector|Industry': 'text',
    'entity|Business type?': [
      'Private limited',
      'Public limited',
      'Sole proprietor',
      'Partnership',
      'State enterprise',
      'Other',
    ],
    'registration|Registration number?': 'text',
    'formed|Incorporation date?': 'date',
    'tax|Tax reference?': 'text',
    'vat|VAT number?': 'text',
  },
  'Registered office': {
    'address|Street address?': 'text',
    'city|City?': 'text',
    'region|Province or state?': 'text',
    'postal|Postal code?': 'text',
    'country|Country': 'text',
    'phone|Phone?': 'tel',
    'email|Business email?': 'email',
    'web|Website?': 'url',
  },
  'Primary contact': {
    'contact|Contact name?': 'text',
    'position|Designation?': 'text',
    'contactPhone|Direct phone?': 'tel',
    'contactEmail|Contact email?': 'email',
  },
  'Billing & preferences': {
    'billing|Billing email?': 'email',
    'billingName|Invoice recipient?': 'text',
    'billingAddress|Billing address?': 'text',
    'currency|Currency': ['LKR'],
    'timezone|Timezone': ['Asia/Colombo'],
  },
  'Registration documents': { 'docs|Document references?': 'text', 'expiry|Document expiry?': 'date' },
}
export default {
  title: 'Business profile',
  section: 'Workspace',
  view: function Business({ c, platform, go, save }) {
    const [edit, set] = useState(false)
    const v: Record<string, string> = { ...c.profile, name: c.name, sector: c.sector }
    const status = effective(c)
    const owner = c.owners[0]
    return (
      <>
        <article className="saProfile">
          <header>
            <Building2 size={28} />
            <div>
              <small>
                {c.code.toUpperCase()} · {status}
              </small>
              <h2>{c.name}</h2>
              <span>
                {c.sector} · {c.plan}
              </span>
            </div>
            {!edit && (platform || status !== 'Read only') && (
              <button className="saPrimary" onClick={() => set(true)}>
                <Pencil size={15} />
                Edit profile
              </button>
            )}
          </header>
          <p>
            {owner
              ? 'Principal owner · ' + owner.name + ' · ' + principal(c)
              : 'Principal owner pending'}
          </p>
          <div className="saRelated">
            {(
              [
                ['Owners', 'Owners & directors'],
                ['Units', 'Organization'],
                ['Brand', 'Branding'],
                ['Subscriptions', 'Subscription'],
                ['Modules', 'Module access'],
              ] as const
            ).map(([key, text]) => (
              <button key={key} onClick={() => go(key)}>
                {text}
              </button>
            ))}
            {platform && c.status === 'Draft' && (
              <button onClick={() => go('Provision')}>Provisioning checklist</button>
            )}
          </div>
        </article>
        {v.expiry && v.expiry < today() && (
          <p role="alert">Registration document expired on {v.expiry}.</p>
        )}
        <article className="saBusiness">
          {edit ? (
            <Form
              fields={{}}
              label="Save profile"
              submit={(fields) =>
                save('Business profile updated', (t, d) => updateBusiness(d, t, fields))
              }
            >
              {Object.entries(groups).map(([title, fields]) => (
                <section key={title}>
                  <h2>{title}</h2>
                  <FieldGrid fields={fields} values={v} />
                </section>
              ))}
              <button type="button" onClick={() => set(false)}>
                Cancel
              </button>
            </Form>
          ) : (
            Object.entries(groups).map(([title, fields]) => (
              <section key={title}>
                <h2>{title}</h2>
                <dl>
                  {Object.keys(fields).map((spec) => {
                    const [key, label] = spec.split('|')
                    return (
                      <div key={key}>
                        <dt>{label.replace('?', '')}</dt>
                        <dd>{v[key] || '—'}</dd>
                      </div>
                    )
                  })}
                </dl>
              </section>
            ))
          )}
        </article>
      </>
    )
  },
} satisfies Panel
