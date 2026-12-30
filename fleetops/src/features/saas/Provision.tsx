import { type Panel, List } from './common'
import { databaseName, snapshot } from '../../services/storage/tenants'
import { seed } from './tenant'
import { future } from './model'
export default {
  title: 'Provisioning',
  section: 'Operations',
  scope: 'platform',
  view: ({ c, save, fail, go }) => {
    const ready = c.profile.registration && c.owners[0]?.verified === 'Verified'
    return (
      <article>
        <h2>{c.name}</h2>
        <List
          rows={[
            [
              c.profile.registration || 'Registration missing',
              <button onClick={() => go('Business')}>Business information</button>,
            ],
            [
              c.owners[0]?.verified || 'Owner review needed',
              <button onClick={() => go('Owners')}>Review owner</button>,
            ],
            [databaseName(c.id), c.status],
          ]}
        />
        {c.status === 'Draft' ? (
          <button
            className="saPrimary"
            disabled={!ready}
            onClick={async () => {
              try {
                await snapshot(c.id, (prev) => prev || { revision: 1, db: seed(c) })
                save('Workspace ready · owner.' + c.code.toUpperCase(), (t) => {
                  t.status = 'Trial'
                  t.renew = future(14)
                })
              } catch (e) {
                fail((e as Error).message)
              }
            }}
          >
            Provision 14-day trial
          </button>
        ) : (
          <p>Provisioned · owner.{c.code.toUpperCase()}</p>
        )}
        <p>New companies receive an empty local database. Retrying setup preserves existing records.</p>
      </article>
    )
  },
} satisfies Panel
