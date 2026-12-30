import { ownerMember } from './adminLogin'
import { selected } from './modes'
import { principal } from './company'
import { type Panel, List } from './common'
import { databaseName, snapshot } from '../../services/storage/tenants'
import { seed } from './tenant'
import { future } from './model'
export default {
  title: 'Provisioning',
  section: 'Operations',
  scope: 'platform',
  view: ({ data, c, save, fail, go }) => {
    const ready =
      ownerMember(c)?.active && c.profile.registration && c.owners[0]?.verified === 'Verified'
    return (
      <article>
        <h2>{c.name}</h2>
        <List
          labels="Requirement|Details"
          rows={[
            [
              c.profile.registration || 'Registration missing',
              <button onClick={() => go('Business')}>Business information</button>,
            ],
            [
              c.owners[0]?.verified || 'Owner review needed',
              <button onClick={() => go('Owners')}>Review owner</button>,
            ],
            [
              selected(c, data.plans.find((p) => p.name === c.plan)!).length + ' ERP features',
              <button onClick={() => go('Modules')}>Module access</button>,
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
                save('Workspace ready · ' + principal(c), (t) => {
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
          <p>
            Provisioned · {principal(c)}
            <br />
            {ownerMember(c)?.adminLogin
              ? 'Use the password set under Owners & directors.'
              : 'Demo password · ' + c.code.toUpperCase()}
            <br />
            Sign out and use these details in this browser.
          </p>
        )}
        <p>New companies receive an empty local database. Retrying setup preserves existing records.</p>
      </article>
    )
  },
} satisfies Panel
