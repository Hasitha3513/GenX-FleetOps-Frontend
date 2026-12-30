import { Form, List, Grid, type Panel } from './common'
import { SeatBilling } from './SeatBilling'
import { coverage, applyPaid, tomorrow, dateOK } from './coverage'
import { money, today } from './model'
import { balance, record, issue, resolveAttempt } from './settlement'
const lkr = (n: number) =>
  'LKR ' + (n / 100).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export default {
  title: 'Invoices & payments',
  section: 'Commercial',
  scope: 'platform',
  view: ({ c, save, data, platform }) => {
    if (!platform) return null
    const price = data.plans.find((p) => p.name === c.plan)!.price
    const bills = c.items.filter((x) => x.kind === 'Invoice')
    const until = coverage(c)
    const next = bills.reduce(
      (d, b) => (b.status !== 'Void' && dateOK(b.end) && b.end > d ? b.end : d),
      c.renew,
    )
    const start = dateOK(next) && next >= today() ? tomorrow(next) : today()
    const balances = bills.map((b) => balance(c, b))
    const sum = (k: 'outstanding' | 'exposure' | 'held' | 'available') =>
      lkr(balances.reduce((s, b) => s + b[k], 0))
    return (
      <>
        <Grid
          stats={[
            ['Outstanding', sum('outstanding')],
            ['Unconfirmed', sum('exposure')],
            ['Held or excess', sum('held')],
            ['Electronic availability', sum('available')],
          ]}
        />
        <article>
          <h2>
            {c.name} · {c.plan}
          </h2>
          <p>
            {money(price)} per month · Local finance simulation. No money is transferred. Paid periods
            extend coverage when adjacent or already started. Holds and employee expiry dates remain in
            place.
          </p>
          <p>
            Subscription through {c.renew}.{' '}
            {until > c.renew && (
              <button onClick={() => save('Paid coverage applied through ' + until, applyPaid)}>
                Apply paid coverage through {until}
              </button>
            )}
          </p>
          <Form
            label="Issue invoice"
            key={c.id + start}
            values={{ discount: '0', due: c.renew >= today() ? c.renew : today(), start }}
            fields={{
              'cycle|Billing cycle': ['Monthly', 'Annual'],
              'discount|Discount %': 'number',
              'start|Service start': 'date',
              'due|Due date': 'date',
            }}
            submit={(v) => save('Invoice issued', (t) => issue(t, price, v))}
          />
        </article>
        <SeatBilling key={c.id} {...{ c, data, save }} />
        <article>
          <h2>Subscription ledger</h2>
          <List
            labels="Invoice|Due|Gross|Applied|Outstanding|Available|State"
            rows={bills.map((b, i) => {
              const n = balances[i]
              return [
                b.number,
                b.due,
                lkr(n.gross),
                lkr(n.applied),
                lkr(n.outstanding),
                lkr(n.available),
                n.exposure ? 'Reconciliation required' : b.status,
              ]
            })}
          />
          <button onClick={() => window.print()}>Print ledger</button>
        </article>
        {bills.map((b, i) => {
          const n = balances[i],
            entries = c.items.filter((x) => x.kind === 'Settlement' && x.invoice === b.id)
          return (
            <article key={b.id}>
              <h2>
                {b.number} · {b.cycle} · {b.status}
              </h2>
              {b.start && (
                <p>
                  {b.companyName} · {b.plan} · {b.start} – {b.end}{' '}
                  {b.status === 'Paid' && b.end > c.renew ? '· Awaiting coverage' : ''}
                </p>
              )}
              {b.forecast && (
                <p>
                  {b.full} full seats at LKR {b.rate} · {b.extra} additions for {b.active}/{b.days} days
                  ({lkr(+b.partial)}) · Extras LKR {b.addon} · Next full month {lkr(+b.forecast)}
                </p>
              )}
              {n.exposure > 0 && (
                <p role="alert">
                  Pending provider outcome · {lkr(n.exposure)}. Do not retry collection. Bank evidence
                  stays on hold until all attempts are resolved.
                </p>
              )}
              {n.held > 0 && (
                <p role="status">
                  {lkr(n.held)} ·{' '}
                  {n.exposure ? 'Held for reconciliation' : 'Excess for credit or refund review'}
                </p>
              )}
              {b.receipt && <p>Receipt · {b.receipt}</p>}
              {b.status === 'Open' && (
                <Form
                  label="Record evidence"
                  fields={{
                    'status|Evidence': [
                      'Bank|Verified bank deposit',
                      'Unknown|Previously dispatched debit with unknown outcome',
                    ],
                    'account|Provider account': 'text',
                    'ref|Settlement reference': 'text',
                  }}
                  submit={(v) =>
                    save('Settlement evidence · ' + b.number, (t, d) => record(d, t, b.id, v))
                  }
                >
                  <label>
                    Amount (LKR)
                    <input name="amount" type="number" step="0.01" min="0.01" required />
                  </label>
                </Form>
              )}
              {!!entries.length && (
                <List
                  labels="Date|Account|Reference|Amount|Outcome|Review"
                  rows={entries.map((x) => [
                    x.date,
                    x.account,
                    x.ref,
                    lkr(Math.round(+x.amount * 100)),
                    x.status,
                    x.status === 'Unknown' ? (
                      <>
                        {[true, false].map((ok) => (
                          <button
                            key={String(ok)}
                            onClick={() => {
                              const outcome = ok ? 'Confirmed' : 'Failed'
                              if (
                                window.confirm(
                                  'Record verified ' + outcome + ' outcome for ' + x.ref + '?',
                                )
                              )
                                save('Provider outcome · ' + outcome + ' · ' + b.number, (t) =>
                                  resolveAttempt(t, x.id, ok),
                                )
                            }}
                          >
                            {ok ? 'Confirm receipt' : 'Confirm failure'}
                          </button>
                        ))}
                      </>
                    ) : (
                      x.resolved || 'Recorded'
                    ),
                  ])}
                />
              )}
            </article>
          )
        })}
      </>
    )
  },
} satisfies Panel
