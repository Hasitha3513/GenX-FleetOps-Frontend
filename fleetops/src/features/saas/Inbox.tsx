import { Form, List, type Panel } from './common'
import { uid } from './model'
export default {
  title: 'Notifications',
  section: 'Workspace',
  scope: 'all',
  view: ({ c, platform, member, save, login }) => (
    <article>
      {(platform || member?.role === 'Administrator') && (
        <Form
          label="Post notice"
          fields={{
            'target|Recipient': ['All', ...c.members.map((x) => x.login)],
            'message|Message': 'text',
            'channel|Channel': ['In app', 'Email preview', 'SMS preview'],
          }}
          submit={(v) =>
            save('Local notice posted', (t) => {
              t.items.unshift({ ...v, kind: 'Notice', id: uid(), by: login, seen: '' })
            })
          }
        />
      )}
      <p>Delivery stays inside this browser. Email and SMS show previews only.</p>
      <List
        rows={c.items
          .filter(
            (x) => x.kind === 'Notice' && (x.target === 'All' || x.by === login || x.target === login),
          )
          .map((x) => [
            x.message,
            x.channel,
            x.by,
            x.target,
            x.seen.split(',').includes(login) ? (
              'Read'
            ) : (
              <button
                onClick={() =>
                  save('Notice read', (t) => {
                    t.items.find((y) => y.id === x.id)!.seen += ',' + login
                  })
                }
              >
                Mark read
              </button>
            ),
          ])}
      />
    </article>
  ),
} satisfies Panel
