import { applyPaid, dateOK } from './coverage'
import { Form, Checks, Grid, type Panel } from './common'
import { seats, modules, capacity, effective, check, money } from './model'
export default {
  title: 'Plans & subscriptions',
  section: 'Commercial',
  view: ({ c, platform, data, save }) => {
    const plan = data.plans.find((p) => p.name === c.plan)!
    return (
      <>
        <Grid
          stats={[
            [c.plan, money(plan.price)],
            ['Status', effective(c)],
            ['Plant', c.size + ' / ' + plan.fleet],
            ['Seats', seats(c) + ' / ' + plan.users],
          ]}
        />
        <article>
          <h2>Renewal · {c.renew}</h2>
          {platform && c.status !== 'Draft' && (
            <Form
              values={{ plan: c.plan, status: c.status, renew: c.renew, days: String(c.days) }}
              fields={{
                'plan|Package': data.plans.map((p) => p.name),
                'status|Lifecycle': ['Trial', 'Active', 'Grace', 'Read only', 'Suspended', 'Archived'],
                'renew|Renewal': 'date',
                'days|Grace days': 'number',
              }}
              submit={(v) =>
                save('Subscription updated', (t) => {
                  check(
                    dateOK(v.renew) && v.renew >= t.renew,
                    'Renewal cannot shorten coverage. Use a hold to pause access.',
                  )
                  capacity(t, data.plans.find((p) => p.name === v.plan)!)
                  check(Number.isSafeInteger(+v.days) && +v.days >= 0, 'Invalid grace period')
                  if (
                    t.status !== v.status ||
                    t.plan !== v.plan ||
                    t.renew !== v.renew ||
                    t.days !== +v.days
                  )
                    t.members.forEach((m) => m.epoch++)
                  Object.assign(t, v, { days: +v.days })
                  applyPaid(t)
                })
              }
            />
          )}
        </article>
        {platform &&
          [...data.plans, null].map((p) => (
            <article key={p?.name || 'new'}>
              <details>
                <summary>{p ? p.name + ' · ' + money(p.price) + '/mo' : 'Add plan'}</summary>
                <Form
                  fields={{
                    ...(!p ? { 'name|Package name': 'text' } : {}),
                    'price|Monthly LKR': 'number',
                    'users|Seats': 'number',
                    'fleet|Plant limit': 'number',
                  }}
                  values={{
                    price: String(p?.price ?? 0),
                    users: String(p?.users ?? 1),
                    fleet: String(p?.fleet ?? 1),
                  }}
                  submit={(v) =>
                    save('Plan saved', (_, d) => {
                      const name = p?.name || v.name
                      check(
                        p || !d.plans.some((x) => x.name.toLowerCase() === name.toLowerCase()),
                        'Duplicate plan',
                      )
                      const next = {
                        name,
                        price: +v.price,
                        users: +v.users,
                        fleet: +v.fleet,
                        modules: v.Modules.split(',').filter(Boolean),
                      }
                      check(
                        Number.isSafeInteger(next.price) &&
                          next.price >= 0 &&
                          Number.isSafeInteger(next.users) &&
                          next.users > 0 &&
                          Number.isSafeInteger(next.fleet) &&
                          next.fleet > 0 &&
                          next.modules.length,
                        'Select modules and positive limits',
                      )
                      d.companies
                        .filter((t) => t.plan === name)
                        .forEach((t) => {
                          capacity(t, next)
                          if (p && [...p.modules].sort().join() !== [...next.modules].sort().join())
                            t.members.forEach((m) => m.epoch++)
                        })
                      d.plans = [...d.plans.filter((x) => x.name !== name), next]
                    })
                  }
                >
                  <Checks name="Modules" items={Object.keys(modules)} selected={p?.modules || []} />
                </Form>
              </details>
            </article>
          ))}
      </>
    )
  },
} satisfies Panel
