import { username } from './company'
import { Form, List, type Panel } from './common'
export default {
  title: 'Security & audit',
  section: 'Identity',
  view: ({ c, data, save }) => (
    <>
      <article>
        <h2>Session lifetime</h2>
        <Form
          values={{ minutes: c.profile.minutes || '120' }}
          fields={{ 'minutes|Maximum minutes': ['15', '30', '60', '120', '480'] }}
          submit={(v) =>
            save('Lifetime saved', (t) => {
              t.profile.minutes = v.minutes
            })
          }
        />
        <List
          labels="Username|Role|Session|Action"
          rows={c.members.map((m) => [
            username(m.login, c),
            m.role,
            'Session generation ' + m.epoch,
            <button
              onClick={() =>
                save('Revoked sessions for ' + m.login, (t) => {
                  t.members.find((x) => x.login === m.login)!.epoch++
                })
              }
            >
              Revoke sessions
            </button>,
          ])}
        />
      </article>
      <article>
        <h2>Company audit trail</h2>
        <List
          labels="User|Event|Time"
          rows={data.events
            .filter((e) => e.company === c.id)
            .map((e) => [e.login, e.action, new Date(e.at).toLocaleString()])}
        />
      </article>
    </>
  ),
} satisfies Panel
