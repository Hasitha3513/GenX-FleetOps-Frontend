import { Form, List, type Panel } from './common'
import { uid, money, payment, today, check } from './model'
export default {
  title: 'Invoices & payments',
  section: 'Commercial',
  view: ({ c, save, data, platform }) => {
    const price = data.plans.find((p) => p.name === c.plan)!.price
    const bills = c.items.filter((x) => x.kind === 'Invoice')
    return (
      <article>
        <h2>Subscription invoices · {c.code}</h2>
        {platform && (
          <Form
            label="Issue invoice"
            values={{ discount: '0', due: c.renew }}
            fields={{
              'cycle|Billing cycle': ['Monthly', 'Annual'],
              'discount|Discount %': 'number',
              'due|Due date': 'date',
            }}
            submit={(v) =>
              save('Invoice issued', (t) => {
                check(
                  +v.discount <= 100 && !bills.some((x) => x.due === v.due),
                  'Check discount or duplicate billing date',
                )
                t.items.unshift({
                  ...v,
                  kind: 'Invoice',
                  status: 'Open',
                  id: uid(),
                  date: today(),
                  number: c.code.toUpperCase() + '-' + (bills.length + 1),
                  total: String(
                    Math.round(price * (v.cycle === 'Annual' ? 12 : 1) * (1 - +v.discount / 100)),
                  ),
                })
              })
            }
          />
        )}
        <List
          labels="Invoice|Cycle|Due date|Amount|Status|Payment"
          rows={bills.map((x) => [
            x.number,
            x.cycle,
            x.due,
            money(+x.total),
            x.status,
            platform && x.status === 'Open' ? (
              <Form
                label="Record payment"
                fields={{ 'ref|Reference': 'text' }}
                submit={(v) => save('Demo payment recorded', (t) => payment(t, x.id, v.ref))}
              />
            ) : (
              x.receipt
            ),
          ])}
        />
        <button onClick={() => window.print()}>Print ledger</button>
        <p>Local payment records only. Renewal dates are managed in subscriptions.</p>
      </article>
    )
  },
} satisfies Panel
