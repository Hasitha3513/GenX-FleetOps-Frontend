import { Bars, Panel as Chart, Ring } from '../../components/Insights'
import { useState } from 'react'
import { Grid, List, type Panel } from './common'
import { money, effective } from './model'
import { totals } from './metrics'
export default {
  title: 'Subscription analytics',
  section: 'Commercial',
  view: function Analytics({ data, c, platform }) {
    const [plan, set] = useState('')
    const list = platform ? data.companies.filter((t) => !plan || t.plan === plan) : [c]
    const v = totals(data, list)
    return (
      <>
        {platform && (
          <label>
            Plan filter
            <select value={plan} onChange={(e) => set(e.target.value)}>
              <option value="">All plans</option>
              {data.plans.map((p) => (
                <option key={p.name}>{p.name}</option>
              ))}
            </select>
          </label>
        )}
        <Grid
          stats={[
            [platform ? 'Monthly recurring revenue' : 'Monthly rate', money(v.mrr)],
            ['Annualized', money(v.arr)],
            ['Outstanding', money(v.open)],
            ['Overdue', money(v.late)],
            ['Payments recorded', money(v.paid)],
          ]}
        />
        {list.length > 0 && (
          <div className="foHome">
            <div className="foCharts">
              <Chart title="Registered fleet by company">
                <Bars
                  rows={list.map((t) => ({ name: t.code.toUpperCase(), value: t.size }))}
                  unit="Registered assets"
                />
              </Chart>
              <Chart title="Subscription status">
                <Ring
                  rows={Array.from(new Set(list.map((t) => effective(t)))).map((name) => ({
                    name,
                    value: list.filter((t) => effective(t) === name).length,
                  }))}
                  label="Companies"
                />
              </Chart>
            </div>
          </div>
        )}
        <p>Recurring amounts use active plans at list price. Invoice balances include discounts.</p>
        <article>
          <h2>Fleet and user limits</h2>
          <List
            labels="Company|Plan|Status|Renewal|Fleet|Users"
            rows={list
              .slice()
              .sort((a, b) => a.renew.localeCompare(b.renew))
              .map((t) => {
                const p = data.plans.find((x) => x.name === t.plan)!
                return [
                  t.name,
                  t.plan,
                  effective(t),
                  'Renewal ' + t.renew,
                  ...(
                    [
                      [t.size, p.fleet, 'plant'],
                      [t.members.length, p.users, 'users'],
                    ] as const
                  ).map(([n, max, k]) => (
                    <label key={k}>
                      {n} / {max} {k}
                      <progress max={max} value={n} />
                    </label>
                  )),
                ]
              })}
          />
        </article>
      </>
    )
  },
} satisfies Panel
