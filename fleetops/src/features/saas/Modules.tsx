import { FeaturePicker } from './ModePicker'
import { configureERP, selected, features } from './modes'
import { username } from './company'
import { Form, List, type Panel } from './common'
import { grants } from './policy'

export default {
  title: 'Module access',
  section: 'Commercial',
  view: ({ data, c, save, platform }) => {
    const plan = data.plans.find((x) => x.name === c.plan)!
    return (
      <>
        <article>
          <h2>GeneX FleetOps ERP · {plan.name}</h2>
          {platform ? (
            <Form
              fields={{}}
              submit={(v) =>
                save('Entitlements saved', (t) => {
                  configureERP(t, v.visibleModules.split(','), plan)
                })
              }
            >
              <FeaturePicker plan={plan} active={selected(c, plan)} />
            </Form>
          ) : (
            selected(c, plan)
              .map((k) => features[k])
              .join(' · ')
          )}
        </article>
        <article>
          <h2>Effective workspace permissions</h2>
          <List
            labels="Account|Role|Workspaces"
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
