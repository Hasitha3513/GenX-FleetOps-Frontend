import { Form, List, type Panel } from './common'
import { request, decide, policy, canDecide } from './policy'
import { useDirectory } from './Accounts'
export default {
  title: 'Approvals',
  section: 'Workspace',
  scope: 'all',
  view: function Workflow({ c, save, member, platform }) {
    const { db } = useDirectory(c, !platform)
    const candidates = c.members
      .filter((m) => m.active && policy(c, m).actions.includes('approve'))
      .map((m) => m.login)
    if (platform || !member)
      return <article>Approval contents are available only to company members.</article>
    return (
      <>
        <article>
          <h2>Request routing</h2>
          <p>Local approval requests in LKR. Posted ERP transactions keep their original controls.</p>
          {member.role === 'Administrator' && (
            <Form
              label="Save route"
              fields={{
                'type|Process': ['Purchase', 'Repair', 'Fuel', 'Payroll', 'Transfer'],
                'first|First reviewer': candidates,
                'limit|Escalate above LKR': 'number',
                'second|Final reviewer': candidates,
              }}
              submit={(v) =>
                save('Route updated', (t) => {
                  t.rules = [v, ...t.rules.filter((x) => x.type !== v.type)]
                })
              }
            />
          )}
          <List
            labels="Process|First reviewer|Threshold|Final reviewer"
            rows={c.rules.map((r) => [r.type, r.first, 'Above ' + r.limit, r.second])}
          />
        </article>
        <article>
          <h2>Submit a request</h2>
          {c.rules.length > 0 ? (
            <Form
              label="Submit request"
              fields={{
                'type|Process': c.rules.map((r) => r.type),
                'project|Site': (db?.projects || [])
                  .filter((p) => !member.project || p.id === member.project)
                  .map((p) => p.id + '|' + p.name),
                'amount|LKR': 'number',
                'reason|Purpose': 'text',
              }}
              submit={(v) => save('Request submitted', (t) => request(t, member, v))}
            />
          ) : (
            <p>The company owner must configure a route.</p>
          )}
        </article>
        <article>
          <h2>Decision history</h2>
          <List
            labels="Request|Requester|Amount|History|Status|Next step"
            rows={c.items
              .filter(
                (x) =>
                  x.kind === 'Request' &&
                  (member.role === 'Administrator' ||
                    x.by === member.login ||
                    x.steps.split(',').includes(member.login) ||
                    canDecide(c, member, x)),
              )
              .map((x) => [
                x.type + ' · ' + x.reason,
                x.by,
                x.amount,
                x.history,
                x.status,
                canDecide(c, member, x) ? (
                  <>
                    {[true, false].map((ok) => (
                      <button
                        key={String(ok)}
                        onClick={() =>
                          save(ok ? 'Step approved' : 'Request rejected', (t) =>
                            decide(t, member, x.id, ok),
                          )
                        }
                      >
                        {ok ? 'Approve' : 'Reject'}
                      </button>
                    ))}
                  </>
                ) : (
                  x.steps
                ),
              ])}
          />
        </article>
      </>
    )
  },
} satisfies Panel
