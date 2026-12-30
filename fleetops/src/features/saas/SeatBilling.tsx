import { useState } from 'react'
import { seats, today } from './model'
import { monthly, issueSeats } from './settlement'
import type { Context } from './common'

const amount = (n: number) =>
  'LKR ' + (n / 100).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export function SeatBilling({ c, data, save }: Pick<Context, 'c' | 'data' | 'save'>) {
  const max = data.plans.find((p) => p.name === c.plan)!.users
  const [v, set] = useState({
    month: today().slice(0, 7),
    due: today(),
    full: String(seats(c)),
    extra: '0',
    active: '0',
    rate: '',
    addon: '0',
  })
  const quote = () => {
    try {
      return monthly(v, max)
    } catch (e) {
      return (e as Error).message
    }
  }
  const result = quote()
  const fields = {
    month: 'Service month',
    due: 'Payment due',
    full: 'Full-month seats',
    rate: 'Monthly rate per seat (LKR)',
    extra: 'Seats added',
    active: 'Days active per addition',
    addon: 'Recurring extras (LKR)',
  }
  return (
    <article>
      <details>
        <summary>Monthly seats and add-ons</summary>
        <p>
          Alternative to a flat invoice. Check the manual counts before issue. The initial count includes
          reserved seats. Plan limit {max}.
        </p>
        <form
          className="saEdit"
          onSubmit={(e) => {
            e.preventDefault()
            if (typeof result !== 'string')
              save('Monthly seat invoice · ' + v.month, (t, d) => issueSeats(d, t, v))
          }}
        >
          <div className="saFields">
            {(Object.keys(fields) as (keyof typeof fields)[]).map((k) => (
              <label key={k}>
                {fields[k]}
                <input
                  name={k}
                  required
                  type={k === 'month' ? 'month' : k === 'due' ? 'date' : 'number'}
                  min={k === 'due' ? today() : k === 'month' ? undefined : 0}
                  step={['rate', 'addon'].includes(k) ? '0.01' : 1}
                  value={v[k]}
                  onChange={(e) => set({ ...v, [k]: e.target.value })}
                />
              </label>
            ))}
          </div>
          <p aria-live="polite">
            {typeof result === 'string' ? (
              v.rate ? (
                result
              ) : (
                'Enter a per-seat rate for a preview.'
              )
            ) : (
              <>
                Additional seats {amount(+result.terms.partial)} ·{' '}
                <strong>Invoice {amount(result.gross)}</strong> · Next full month{' '}
                {amount(+result.terms.forecast)}
              </>
            )}
          </p>
          <button className="saPrimary" disabled={typeof result === 'string'}>
            Issue seat invoice
          </button>
        </form>
      </details>
    </article>
  )
}
