import { Form, List, type Panel } from './common'
import { check, uid } from './model'
export default {
  title: 'Support tickets',
  section: 'Operations',
  view: ({ c, save, platform }) => (
    <article>
      <h2>Diagnostic access</h2>
      <p>
        Owner approval shares a diagnostic summary for 30 minutes. No employee, financial or vehicle
        records are shared.
      </p>
      {!platform && (
        <Form
          fields={{ 'issue|Issue summary': 'text', 'priority|Priority': ['Normal', 'High', 'Urgent'] }}
          label="Open ticket"
          submit={(v) =>
            save('Ticket opened', (t) => {
              t.items.unshift({ ...v, kind: 'Ticket', id: uid(), status: 'Open' })
            })
          }
        />
      )}
      <List
        labels="Issue|Priority|Status|Diagnostics|Actions"
        rows={c.items
          .filter((x) => x.kind === 'Ticket')
          .map((x) => {
            const active = x.status === 'Granted' && +x.expires > Date.now()
            const state = x.status === 'Granted' && !active ? 'Expired' : x.status
            const act = (status: string) =>
              save('Support · ' + status, (t) => {
                const item = t.items.find((i) => i.id === x.id)!
                item.status = status
                item.expires = String(Date.now() + 1800000)
              })
            return [
              x.issue,
              x.priority,
              state,
              active && platform ? (
                <button
                  onClick={() =>
                    save('Diagnostic read · ' + x.id, (t) => {
                      const grant = t.items.find((i) => i.kind === 'Ticket' && i.id === x.id)
                      check(grant?.status === 'Granted' && +grant.expires > Date.now(), 'Grant expired')
                      window.alert(t.name + ' · ' + t.plan + ' · ' + t.members.length + ' accounts')
                    })
                  }
                >
                  Read diagnostics
                </button>
              ) : active ? (
                'GeneX FleetOps · ' +
                c.members.length +
                ' accounts · ' +
                c.plan +
                ' · access ends ' +
                new Date(+x.expires).toLocaleTimeString()
              ) : (
                ''
              ),
              state !== 'Closed' && (
                <>
                  {platform && !active && state !== 'Requested' && (
                    <button onClick={() => act('Requested')}>Request access</button>
                  )}
                  {!platform && state === 'Requested' && (
                    <button onClick={() => act('Granted')}>Allow 30 minutes</button>
                  )}
                  {!platform && (active || state === 'Requested') && (
                    <button onClick={() => act('Revoked')}>Revoke</button>
                  )}
                  <button onClick={() => act('Closed')}>Close</button>
                </>
              ),
            ]
          })}
      />
    </article>
  ),
} satisfies Panel
