import { Form, List, type Panel } from './common'
import { check, company } from './model'
export default {
  title: 'Companies',
  section: 'Workspace',
  view: ({ data, platform, c, go, save }) => (
    <>
      {platform && (
        <article>
          <h2>Company directory</h2>
          <List
            rows={data.companies.map((t) => [
              <button className="saLink" onClick={() => go('Companies', t.id)}>
                {t.name}
              </button>,
              t.code,
              t.status,
              t.plan,
            ])}
          />
          <details>
            <summary>New company</summary>
            <Form
              label="Create draft"
              fields={{
                'code|Company code': 'text',
                'name|Business name': 'text',
                'sector|Industry': 'text',
              }}
              submit={(v) =>
                save('Draft created. Select it to finish setup.', (_, d) => {
                  const code = v.code.toLowerCase()
                  check(
                    /^[a-z][a-z0-9-]{1,20}$/.test(code) && !d.companies.some((x) => x.code === code),
                    'Use a unique code with letters, digits or hyphens.',
                  )
                  d.companies.push({
                    ...company(code, v.name, v.sector),
                    status: 'Draft',
                    owners: [],
                    members: [],
                  })
                })
              }
            />
          </details>
        </article>
      )}
      <article>
        <h2>
          {c.name} · {c.code}
        </h2>
        <Form
          values={{ ...c.profile, name: c.name, sector: c.sector }}
          fields={{
            'name|Legal name': 'text',
            'sector|Industry': 'text',
            'trade|Trading name?': 'text',
            'registration|Registration number?': 'text',
            'tax|Tax reference?': 'text',
            'address|Address?': 'text',
            'city|City?': 'text',
            'country|Country': 'text',
            'phone|Phone?': 'tel',
            'email|Business email?': 'email',
            'billing|Billing contact?': 'email',
            'web|Website?': 'url',
            'formed|Incorporation date?': 'date',
            'docs|Document references?': 'text',
            'expiry|Document expiry?': 'date',
            'currency|Currency': ['LKR'],
            'timezone|Timezone': ['Asia/Colombo'],
          }}
          submit={(v) =>
            save('Company profile updated', (t) => {
              t.name = v.name
              t.sector = v.sector
              Object.assign(t.profile, v)
            })
          }
        />
      </article>
    </>
  ),
} satisfies Panel
