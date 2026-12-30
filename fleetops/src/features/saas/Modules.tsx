import { username } from './company'
import { Checks, Form, List, type Panel } from './common'
import { enabled, grants } from './policy'
import { check } from './model'
export default {
  title: 'Module access',
  section: 'Commercial',
  view: ({ data, c, save, platform }) => {
    const plan = data.plans.find((x) => x.name === c.plan)!
    return (
      <>
        <article>
          <h2>Purchased modules · {plan.name}</h2>
          {platform ? (
            <Form
              fields={{}}
              submit={(v) =>
                save('Entitlements saved', (t) => {
                  check(v.Enabled, 'Enable at least one module')
                  t.disabled = plan.modules.filter((k) => !v.Enabled.split(',').includes(k))
                })
              }
            >
              <Checks items={plan.modules} name="Enabled" selected={enabled(data, c)} />
            </Form>
          ) : (
            enabled(data, c).join(' · ')
          )}
        </article>
        <article>
          <h2>Effective workspace permissions</h2>
          <List
            rows={c.members.map((m) => [
              username(m.login, c),
              m.role,
              m.active ? grants(data, c, m).pages.join(', ') : 'Disabled',
            ])}
          />
        </article>
      </>
    )
  },
} satisfies Panel
