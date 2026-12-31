import { tables } from './sources.ts'
import { spec, check, money, fmt, today, active, type State, type F } from './core.ts'
function totals(v: F) {
  const gross = money(v.cash) + money(v.variable)
  const deductions = money(v.apit) + money(v.employeeFund) + money(v.other)
  check(gross >= deductions, 'Hold · negative net pay.')
  return { gross, deductions, net: gross - deductions }
}
export function advice(s: State) {
  const m = active(s.c, s.login)
  if (!m.employee || !s.db?.hr?.people.some((e) => e.id === m.employee && e.status === 'Active'))
    return []
  return s
    .rows('M16.07')
    .filter((x) => x.status === 'Released')
    .flatMap((x) => {
      const v = s.one('M16.06', x.result)
      if (v.employee !== m.employee) return []
      const t = totals(v)
      return [
        {
          period: v.month,
          reference: x.ref,
          gross: fmt(t.gross),
          deductions: fmt(t.deductions),
          net: fmt(t.net),
        },
      ]
    })
}
const member = 'employee:employee '
export const payroll = {
  'M16.01': spec(
    member + 'contract component start:date end:date cash:amount benefit:amount',
    (v, s) => {
      check(
        !s
          .rows('M16.01')
          .some(
            (x) =>
              x.employee === v.employee &&
              x.contract === v.contract &&
              x.component === v.component &&
              x.start <= v.end &&
              x.end >= v.start,
          ),
        'Overlapping salary component.',
      )
      return 'Cash ' + v.cash + ' · non-cash ' + v.benefit
    },
  ),
  'M16.02': spec(
    member + 'loan principal:amount charges:amount deduction:amount disputed:No|Yes',
    (v, s) => {
      const prev = s.rows('M16.02').filter((x) => x.employee === v.employee && x.loan === v.loan)
      check(
        prev.every((x) => +x.principal === +v.principal && +x.charges === +v.charges),
        'Use original approved loan terms.',
      )
      const remaining =
        money(v.principal) +
        money(v.charges) -
        money(v.deduction) -
        prev.reduce((a, b) => a + money(b.deduction), 0)
      check(remaining >= 0 && v.disputed === 'No', 'Disputed amount or excessive deduction.')
      return 'Outstanding ' + fmt(remaining)
    },
  ),
  'M16.03': spec(member + 'originalPayslip component previous:amount revised:amount reason', (v, s) => {
    check(
      +v.revised > +v.previous &&
        !s
          .rows('M16.03')
          .some(
            (x) =>
              x.employee === v.employee &&
              x.originalPayslip === v.originalPayslip &&
              x.component === v.component,
          ),
      'Duplicate or invalid arrears.',
    )
    return 'Difference only ' + fmt(money(v.revised) - money(v.previous))
  }),
  'M16.04': spec(
    'tableReference:taxTable start:date end:date paymentDate:date category:Regular|Lump_sum|Final taxable:amount reviewedTax:amount authorityEvidence',
    (v) => {
      check(
        tables.some(
          (t) =>
            t.tableReference === v.tableReference &&
            t.start === v.start &&
            t.end === v.end &&
            t.category === v.category,
        ) &&
          v.paymentDate >= v.start &&
          v.paymentDate <= v.end &&
          +v.reviewedTax <= +v.taxable,
        'Missing applicable APIT table or invalid amount.',
      )
      return 'Reviewed input · ' + v.category + ' · ' + v.reviewedTax
    },
  ),
  'M16.05': spec(
    member +
      'month employeeEPF:amount employerEPF:amount employerETF:amount epfTotal:amount etfTotal:amount',
    (v, s) => {
      check(
        !s.rows('M16.05').some((x) => x.employee === v.employee && x.month === v.month),
        'Duplicate contribution month.',
      )
      check(
        money(v.employeeEPF) + money(v.employerEPF) === money(v.epfTotal) &&
          money(v.employerETF) === money(v.etfTotal),
        'Fund totals differ.',
      )
      return (
        'Employee deduction ' +
        v.employeeEPF +
        ' · employer cost ' +
        fmt(money(v.employerEPF) + money(v.employerETF))
      )
    },
  ),
  'M16.06': spec(
    member +
      'month salary:M16.01 cash:amount variable:amount taxReview:M16.04 apit:amount funds:M16.05 employeeFund:amount other:amount bank:Verified|Changed',
    (v, s) => {
      const sal = s.one('M16.01', v.salary),
        fund = s.one('M16.05', v.funds),
        tax = s.one('M16.04', v.taxReview)
      check(
        sal.employee === v.employee &&
          sal.start.slice(0, 7) <= v.month &&
          sal.end.slice(0, 7) >= v.month &&
          +sal.cash === +v.cash,
        'Salary mismatch.',
      )
      check(
        fund.employee === v.employee && fund.month === v.month && +fund.employeeEPF === +v.employeeFund,
        'Only employee EPF may be deducted here.',
      )
      check(
        tax.paymentDate.slice(0, 7) === v.month && +v.apit === +tax.reviewedTax,
        'APIT input mismatch.',
      )
      check(
        v.bank === 'Verified' &&
          !s.rows('M16.06').some((x) => x.employee === v.employee && x.month === v.month),
        'Duplicate payroll or new bank details. Hold for review.',
      )
      return 'Net LKR ' + fmt(totals(v).net)
    },
  ),
  'M16.07': spec('result:M16.06 status:Released|Paid paymentReference?', (v, s) => {
    const old = s.rows('M16.07').find((x) => x.result === v.result)
    check(
      v.status === 'Released'
        ? !old
        : old?.status === 'Released' &&
            v.paymentReference &&
            !s.rows('M16.07').some((x) => x.paymentReference === v.paymentReference),
      'Release first. Do not duplicate payments.',
    )
    return v.status + ' · ' + fmt(totals(s.one('M16.06', v.result)).net)
  }),
  'M16.08': spec(
    'result:M16.06 eligibility:Eligible|Ineligible reason gratuity:amount advances:amount adjustments:amount',
    (v, s) => {
      check(
        !s.rows('M16.08').some((x) => x.result === v.result) &&
          (v.eligibility === 'Eligible' || !+v.gratuity),
        'Check final settlement and eligibility.',
      )
      const net =
        totals(s.one('M16.06', v.result)).net +
        money(v.gratuity) +
        money(v.adjustments) -
        money(v.advances)
      check(net >= 0, 'Hold negative final pay.')
      return 'Final settlement ' + fmt(net)
    },
  ),
  'M16.09': spec(
    'fund:EPF|ETF|APIT month batch amount:amount payment acknowledgement? correctionOf?:M16.09',
    (v, s) => {
      const old = s.rows('M16.09').find((x) => x.batch === v.batch)
      check(
        !old ||
          (!old.acknowledgement &&
            v.acknowledgement &&
            old.payment === v.payment &&
            old.month === v.month &&
            old.fund === v.fund &&
            +old.amount === +v.amount),
        'Duplicate remittance or changed confirmation.',
      )
      return v.acknowledgement ? 'Confirmed' : 'Pending confirmation'
    },
  ),
  'M16.10': spec('year employerCode rules expectedNet:amount', (v, s) => {
    const runs = s.rows('M16.06').filter((x) => x.month.startsWith(v.year + '-'))
    check(
      /^\d{4}$/.test(v.year) &&
        +v.year <= +today().slice(0, 4) &&
        v.employerCode.toLowerCase() === s.c.code.toLowerCase() &&
        runs.length > 0,
      'Verify employer, year and payroll results.',
    )
    check(runs.reduce((n, x) => n + totals(x).net, 0) === money(v.expectedNet), 'Annual net mismatch.')
    return runs.length + ' pay results · ' + v.expectedNet
  }),
}
