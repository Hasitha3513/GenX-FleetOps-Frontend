import { advice } from './payroll'
import type { State } from './core'
export function Advice({ s }: { s: State }) {
  if (s.login === 'platform') return null
  const slips = advice(s)
  if (!slips.length) return null
  return (
    <article>
      <h2>My released payslips</h2>
      {slips.map((x) => (
        <p key={x.reference}>
          {x.period} · LKR {x.net} net{' '}
          <a
            download={'advice-' + x.period + '.txt'}
            href={
              'data:text/plain;charset=utf-8,' +
              encodeURIComponent(
                [
                  s.c.name,
                  'Preview · ' + x.period,
                  'Gross ' + x.gross,
                  'Deductions ' + x.deductions,
                  'Net LKR ' + x.net,
                  x.reference,
                ].join('\n'),
              )
            }
          >
            Download advice
          </a>
        </p>
      ))}
    </article>
  )
}
