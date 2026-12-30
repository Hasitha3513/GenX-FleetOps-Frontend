import { useState } from 'react'
import { Building2, Truck, Users, Wallet, CalendarDays } from 'lucide-react'
import { Bars, Cards, FleetInsights, Panel as Box, Ring, Toggle, num } from '../../components/Insights'
import { nice } from '../../domain'
import type { Panel } from './common'
import { useDirectory } from './Accounts'
import { username } from './company'
import { totals } from './metrics'
import { enabled } from './policy'
import { effective, money, today } from './model'
const panel: Panel = {
  title: 'Overview',
  section: 'Workspace',
  scope: 'all',
  view: function Overview({ data, c, go, platform, member }) {
    const [metric, set] = useState('Plant')
    const admin = member?.role === 'Administrator'
    const full =
      !platform &&
      admin &&
      ['Analytics', 'Fleet', 'Fuel', 'Maintenance'].every((k) => enabled(data, c).includes(k))
    const { db, error } = useDirectory(c, full)
    const list = platform ? data.companies : [c]
    const { mrr, open, paid, late } = totals(data, list)
    const users = list.flatMap((t) => t.members)
    const roles = new Map<string, number>()
    for (const m of users) roles.set(m.role, (roles.get(m.role) || 0) + 1)
    const usage = list.map((t) => ({
      name: t.code.toUpperCase(),
      value: metric === 'Plant' ? t.size : t.members.length,
    }))
    const active = list.filter((t) => effective(t) === 'Active').length
    return (
      <div className="foHome">
        <div className="foBanner">
          <div>
            <div className="foKicker">{platform ? 'Platform administration' : c.sector}</div>
            <h1>{platform ? 'GeneX FleetOps overview' : c.profile.brand || c.name}</h1>
            <div className="foSub">
              <CalendarDays size={16} />
              {nice(today())} · {platform ? active + ' active companies' : c.plan + ' · ' + effective(c)}
            </div>
          </div>
          <button
            className="foCta"
            onClick={() =>
              platform ? go('Companies') : admin ? go('Business') : location.assign('?saas=erp')
            }
          >
            {platform ? 'Manage companies' : admin ? 'Manage business profile' : 'Open workspace'}
          </button>
        </div>
        {!platform && !admin ? (
          <Box title={c.name}>
            <p>
              {member && username(member.login, c)} · {member?.role}
            </p>
            <button onClick={() => go('Workflow')}>Approvals</button>{' '}
            <button onClick={() => go('Inbox')}>Notifications</button>
          </Box>
        ) : (
          <>
            {full ? (
              db ? (
                <FleetInsights db={db} />
              ) : (
                <p role="status">{error || 'Loading company records…'}</p>
              )
            ) : (
              <>
                <Cards
                  items={[
                    [
                      Building2,
                      platform ? 'Companies' : 'Organization',
                      platform ? list.length : c.units.length,
                      platform ? active + ' active' : 'Business units',
                      () => go(platform ? 'Companies' : 'Units'),
                    ],
                    [
                      Truck,
                      'Registered plant',
                      num(list.reduce((s, t) => s + t.size, 0)),
                      platform ? 'Across all companies' : c.sector,
                      () => go('Analytics'),
                    ],
                    [
                      Users,
                      'User accounts',
                      users.length,
                      users.filter((m) => m.active).length + ' enabled',
                      () => go(platform ? 'Modules' : 'Accounts'),
                    ],
                    [
                      Wallet,
                      platform ? 'Monthly revenue' : 'Plan rate',
                      money(mrr),
                      'Active plans · List price',
                      () => go('Analytics'),
                    ],
                  ]}
                />
                <div className="foCharts">
                  <Box
                    title={platform ? 'Company comparison' : 'Company usage'}
                    extra={<Toggle labels={['Plant', 'Users']} value={metric} set={set} />}
                  >
                    <div className="foSeries">
                      <span>
                        <i />
                        {metric === 'Plant' ? 'Registered plant' : 'User accounts'}
                      </span>
                      <span>{num(usage.reduce((s, r) => s + r.value, 0))} total</span>
                    </div>
                    <Bars rows={usage} unit={metric} />
                  </Box>
                  <Box title="Accounts by role">
                    <Ring
                      rows={Array.from(roles, ([name, value]) => ({ name, value }))}
                      label="accounts"
                    />
                  </Box>
                </div>
              </>
            )}
            <div className="foCharts">
              <Box
                title={platform ? 'Company directory' : 'Company details'}
                extra={
                  <button className="foText" onClick={() => go(platform ? 'Companies' : 'Business')}>
                    {platform ? 'All companies' : 'Edit profile'}
                  </button>
                }
              >
                <div className="foScroll">
                  {list.map((t) => (
                    <button className="foRow" key={t.id} onClick={() => go('Business', t.id)}>
                      <div>
                        <b>{t.name}</b>
                        <span>
                          {t.code.toUpperCase()} · {t.plan} · {t.size} units
                        </span>
                      </div>
                      <em className={effective(t) === 'Active' ? '' : 'late'}>{effective(t)}</em>
                    </button>
                  ))}
                </div>
              </Box>
              <Box
                title="Subscription billing"
                extra={
                  <button className="foText" onClick={() => go('Analytics')}>
                    Analytics
                  </button>
                }
              >
                {[
                  ['Annualized', mrr * 12],
                  ['Payments received', paid],
                  ['Outstanding', open],
                  ['Overdue', late],
                ].map(([label, val]) => (
                  <div key={label} className="foRow">
                    <span>{label}</span>
                    <b>{money(+val)}</b>
                  </div>
                ))}
              </Box>
            </div>
            <Box title="Recent activity">
              {data.events
                .filter((e) => platform || e.company === c.id)
                .slice(0, 6)
                .map((e, i) => (
                  <div className="foRow" key={i}>
                    <div>
                      <b>{e.action}</b>
                      <span>
                        {data.companies.find((t) => t.id === e.company)?.name} · {e.login}
                      </span>
                    </div>
                    <span>{new Date(e.at).toLocaleString()}</span>
                  </div>
                ))}
              {!data.events.some((e) => platform || e.company === c.id) && (
                <p>No changes recorded yet.</p>
              )}
            </Box>
          </>
        )}
      </div>
    )
  },
}
export default panel
