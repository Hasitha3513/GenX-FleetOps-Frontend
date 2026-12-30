import { Grid, List, type Panel } from './common'
import { money } from './model'
const panel: Panel = {
  title: 'Overview',
  section: 'Workspace',
  scope: 'all',
  view: ({ data, c, go, platform }) => {
    const list = platform ? data.companies : [c]
    const fleet = list.reduce((s, t) => s + t.size, 0)
    const mrr = list.reduce(
      (s, t) => s + (t.status === 'Active' ? data.plans.find((p) => p.name === t.plan)?.price || 0 : 0),
      0,
    )
    return (
      <>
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
              <button className="saLink" onClick={() => go('Companies', t.id)}>
                {t.name}
              </button>,
              t.sector,
              <meter aria-label={t.name} value={t.size} max={Math.max(1, ...list.map((x) => x.size))} />,
              t.size + ' units',
              t.status,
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
