import { Grid, List, type Panel } from './common'
import { username } from './company'
import { totals } from './metrics'
import { effective, money } from './model'
const panel: Panel = {
  title: 'Overview',
  section: 'Workspace',
  scope: 'all',
  view: ({ data, c, go, platform, member }) => {
    if (!platform && member?.role !== 'Administrator')
      return (
        <article>
          <h2>{c.name}</h2>
          <p>
            {member && username(member.login, c)} · {member?.role} · {effective(c)}
          </p>
          <p>Open FleetOps ERP to use your assigned workspaces.</p>
          <button onClick={() => go('Workflow')}>Approvals</button>
          <button onClick={() => go('Inbox')}>Notifications</button>
        </article>
      )
    const list = platform ? data.companies : [c]
    const fleet = list.reduce((s, t) => s + t.size, 0)
    const { mrr } = totals(data, list)
    return (
      <>
        {!platform && (
          <article>
            <h2>{c.name}</h2>
            <button className="saPrimary" onClick={() => go('Business')}>
              Manage business profile
            </button>
          </article>
        )}
        <Grid
          stats={[
            [platform ? 'Companies' : 'Workspace', platform ? list.length : c.code.toUpperCase()],
            ['Registered plant', fleet],
            ['Memberships', list.reduce((s, t) => s + t.members.length, 0)],
            ['Monthly plan value', money(mrr)],
          ]}
        />
        <article>
          <h2>{platform ? 'Fleet distribution' : 'Company summary'}</h2>
          <List
            rows={list.map((t) => [
              <button className="saLink" onClick={() => go('Business', t.id)}>
                {t.name}
              </button>,
              t.sector,
              <meter aria-label={t.name} value={t.size} max={Math.max(1, ...list.map((x) => x.size))} />,
              t.size + ' units',
              effective(t),
            ])}
          />
        </article>
        <article>
          <h2>Latest activity</h2>
          <List
            rows={data.events
              .filter((e) => platform || e.company === c.id)
              .slice(0, 6)
              .map((e) => [e.action, e.login, new Date(e.at).toLocaleString()])}
          />
        </article>
      </>
    )
  },
}
export default panel
