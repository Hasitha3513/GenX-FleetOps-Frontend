import { Form, List, type Panel } from './common'
import { check, company } from './model'
export default {
  title: 'Companies',
  scope: 'platform',
  section: 'Workspace',
  view: ({ data, platform, go, save }) => (
    <>
      {platform && (
        <article>
          <h2>Company directory</h2>
          <List
            rows={data.companies.map((t) => [
              <button className="saLink" onClick={() => go('Business', t.id)}>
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
    </>
  ),
} satisfies Panel
