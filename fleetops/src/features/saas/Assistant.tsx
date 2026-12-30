import { useState } from 'react'
import { useDirectory } from './Accounts'
import { Form, type Panel } from './common'
import { insights, alertOwner } from './insights'
import { check } from './model'
export default {
  title: 'Fleet assistant',
  scope: 'owner',
  section: 'Workspace',
  view: function Assistant({ c, save, login, go }) {
    const { db, error } = useDirectory(c)
    const [q, set] = useState('')
    if (!db) return <p>{error || 'Reading fleet…'}</p>
    const matches = insights(c, db).filter(
      (x) =>
        !q.trim() ||
        q
          .toLowerCase()
          .split(/\W+/)
          .some(
            (word) =>
              word.length > 2 && [x.key, x.detail, x.action].join(' ').toLowerCase().includes(word),
          ),
    )
    return (
      <>
        <article>
          <p>Local rule-based suggestions from this company’s records. No external AI connection.</p>
          <label>
            Search findings
            <input
              placeholder="Which fuel tanks are low?"
              value={q}
              onChange={(e) => set(e.target.value)}
            />
          </label>
          {!matches.length && <p>Try fuel, workshop, running or billing.</p>}
          {matches.map((r) => (
            <section key={r.key}>
              <h3>
                {r.key} · {r.count}
              </h3>
              <p>{r.detail}</p>
              {r.count > 0 && <strong>{r.action}</strong>}
            </section>
          ))}
          <button
            onClick={() =>
              save('Findings checked. One reminder per topic each day.', (t) => alertOwner(t, db, login))
            }
          >
            Send findings to my inbox
          </button>
          <button onClick={() => go('Inbox')}>Notifications</button>
        </article>
        <article>
          <h2>Automatic checks</h2>
          <Form
            label="Save automation"
            values={{
              threshold: c.profile.threshold || '20',
              automation: c.profile.automation || 'Off',
            }}
            fields={{
              'threshold|Low tank %': 'number',
              'automation|Check after ERP saves': ['Off', 'On'],
            }}
            submit={(v) =>
              save('Alert policy saved', (t) => {
                check(+v.threshold > 0 && +v.threshold <= 100, 'Choose 1–100%')
                Object.assign(t.profile, v)
              })
            }
          />
        </article>
      </>
    )
  },
} satisfies Panel
