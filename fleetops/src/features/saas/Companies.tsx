import { AdminFields } from './AdminFields'
import { prepareAdmin, installAdmin } from './adminLogin'
import { FeaturePicker } from './ModePicker'
import { configureERP, selected } from './modes'
import { useState } from 'react'
import { Search } from 'lucide-react'
import { directory } from './coverage'
import { Grid, Form, type Panel } from './common'
import { check, company, effective, seats } from './model'
export default {
  title: 'Companies',
  scope: 'platform',
  section: 'Workspace',
  view: function Companies({ data, platform, go, save }) {
    const [problem, fail] = useState('')
    const [query, set] = useState('')
    const [sector, choose] = useState('')
    const [status, filter] = useState('')
    const { rows: matches, total, count } = directory(data.companies, query, sector, status)
    return (
      <>
        {platform && (
          <article>
            <div className="directoryTools">
              <h2>Company directory · {matches.length}</h2>
              <label>
                <Search size={18} />
                <input
                  type="search"
                  aria-label="Search companies"
                  placeholder="Company, code, status or plan"
                  value={query}
                  onChange={(e) => set(e.target.value)}
                />
              </label>
            </div>
            <div className="saFields">
              <label>
                Industry filter
                <select value={sector} onChange={(e) => choose(e.target.value)}>
                  <option value="">All industries</option>
                  {[...new Set(data.companies.map((t) => t.sector))].sort().map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label>
                Company status
                <select value={status} onChange={(e) => filter(e.target.value)}>
                  <option value="">All statuses</option>
                  {[
                    'Active',
                    'Trial',
                    'Grace',
                    'Read only',
                    'Suspended',
                    'Draft',
                    'Archived',
                    'Due soon',
                  ].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                onClick={() => {
                  choose('')
                  filter('')
                  set('')
                }}
              >
                Clear filters
              </button>
            </div>
            <p>Search and industry totals before status filtering</p>
            <Grid
              stats={[
                ['Companies', total],
                ['Active', count('Active')],
                ['Suspended', count('Suspended')],
                ['Due within 30 days', count('Due soon')],
              ]}
            />
            <div className="tableWrap" role="region" aria-label="Companies" tabIndex={0}>
              <table>
                <thead>
                  <tr>
                    {['Business', 'Code', 'Status', 'Plan', 'Fleet', 'Seats', 'Renewal'].map((x) => (
                      <th key={x}>{x}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {matches.map((t) => (
                    <tr key={t.id}>
                      <td>
                        <button className="saLink" onClick={() => go('Business', t.id)}>
                          {t.name}
                        </button>
                        <small>
                          {t.sector} · {selected(t, data.plans.find((p) => p.name === t.plan)!).length}{' '}
                          features
                        </small>
                      </td>
                      <td>{t.code.toUpperCase()}</td>
                      <td>
                        <b className="statusTag" data-state={effective(t)}>
                          {effective(t)}
                        </b>
                      </td>
                      <td>{t.plan}</td>
                      <td>{t.size}</td>
                      <td>{seats(t)}</td>
                      <td>{t.renew}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!matches.length && <p role="status">No matching companies</p>}
            </div>
            <details>
              <summary>New company</summary>
              <Form
                label="Create draft"
                fields={{
                  'code|Company code': 'text',
                  'name|Business name': 'text',
                  'sector|Industry': 'text',
                }}
                submit={async (v) => {
                  fail('')
                  try {
                    const login = await prepareAdmin(v, v.code)
                    save(
                      'Draft created. Save a registration number, verify the owner, then open Provisioning.',
                      (_, d) => {
                        const code = v.code.toLowerCase()
                        check(
                          /^[a-z][a-z0-9-]{1,20}$/.test(code) &&
                            !d.companies.some((x) => x.code === code),
                          'Use a unique code with letters, digits or hyphens.',
                        )
                        const draft: import('./model').Company = {
                          ...company(code, v.name, v.sector),
                          status: 'Draft',
                          owners: [],
                          members: [],
                        }
                        configureERP(
                          draft,
                          v.visibleModules.split(','),
                          d.plans.find((x) => x.name === draft.plan)!,
                        )
                        installAdmin(draft, v, login)
                        d.companies.push(draft)
                      },
                    )
                  } catch (e) {
                    fail((e as Error).message)
                  }
                }}
              >
                <AdminFields />
                {problem && <p role="alert">{problem}</p>}
                <FeaturePicker plan={data.plans.find((p) => p.name === 'Enterprise')!} />
              </Form>
            </details>
          </article>
        )}
      </>
    )
  },
} satisfies Panel
