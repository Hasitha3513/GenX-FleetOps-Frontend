import { spec, identity, active, check, today, money, fmt, noCycle, type F, type State } from './core.ts'
const sum = (rows: F[], k: string) => rows.reduce((v, x) => v + money(x[k]), 0)
function once(s: State, id: string, key: string, value: string) {
  check(!s.rows(id).some((x) => x[key] === value), 'Reference already processed.')
}
function schedule(total: number, n: number) {
  check(total > 0 && n > 0 && n <= 600, 'Choose 1–600 periods and positive capital.')
  const slice = Math.floor(total / n)
  return n - 1 + ' × ' + fmt(slice) + ' · final ' + fmt(total - (n - 1) * slice)
}
function journal(v: F, s: State) {
  const a = s.one('M08.01', v.debit),
    b = s.one('M08.01', v.credit)
  check(v.debit !== v.credit && money(v.amount) > 0, 'Choose distinct accounts and a positive amount.')
  for (const x of [a, b])
    check(
      x.category !== 'Summary' && (x.category !== 'Control' || x.source === v.source),
      'Account not open to this source.',
    )
  const lock = s.rows('M08.08').find((x) => x.month === v.postingDate.slice(0, 7))
  check(lock?.action !== 'Close', 'Period closed.')
  if (v.reversal) {
    const old = s.one('M08.02', v.reversal)
    check(
      !old.reversal &&
        old.credit === v.debit &&
        old.debit === v.credit &&
        money(old.amount) === money(v.amount),
      'Reverse the exact original entry.',
    )
    once(s, 'M08.02', 'reversal', v.reversal)
  }
  return 'Dr ' + a.account + ' · Cr ' + b.account + ' · LKR ' + fmt(money(v.amount))
}
export function trial(s: State) {
  const rows = s.rows('M08.02')
  return s.rows('M08.01').map((a) => {
    const debit = sum(
        rows.filter((r) => r.debit === a.ref),
        'amount',
      ),
      credit = sum(
        rows.filter((r) => r.credit === a.ref),
        'amount',
      )
    return [a.ref, a.account, fmt(debit), fmt(credit), fmt(debit - credit)]
  })
}
function debt(s: State, a: F) {
  const allocations = s.rows('M08.03').filter((x) => identity(x.invoice) === identity(a.invoice))
  const refs = new Set(allocations.map((x) => x.ref))
  const events = s.rows('M08.10').filter((x) => refs.has(x.allocation))
  const written = sum(
    events.filter((x) => x.event === 'WriteOff'),
    'amount',
  )
  const recovered = sum(
    events.filter((x) => x.event === 'Recovery'),
    'amount',
  )
  return {
    allocations,
    open: Math.max(0, money(a.gross) - sum(allocations, 'received') - written),
    recoverable: written - recovered,
  }
}
function ar(v: F, s: State) {
  const { allocations: prev, open } = debt(s, v)
  check(
    !prev.some((x) => money(x.gross) !== money(v.gross) || x.customer !== v.customer),
    'Invoice terms changed.',
  )
  once(s, 'M08.03', 'receipt', v.receipt)

  check(open > 0 && money(v.received) > 0, 'No open amount or empty receipt.')
  const delta = open - money(v.received)
  return 'Due ' + fmt(Math.max(delta, 0)) + ' · unapplied ' + fmt(Math.max(-delta, 0))
}
function duty(v: F, s: State, role: string) {
  const assignments = s.rows('M02.04').filter((x) => identity(x.account) === identity(v.beneficiary))
  const revoked = s.rows('M02.07').filter((x) => x.outcome === 'Revoke')
  if (assignments.length) {
    const current = assignments.filter(
      (x) => x.member === s.login && !revoked.some((y) => y.assignment === x.ref),
    )
    check(!current.some((x) => x.duty !== role), 'Resolve conflicting account duties.')
    check(
      current.some((x) => x.duty === role),
      'Missing active ' + role + ' duty for this beneficiary.',
    )
  }
  const limit = active(s.c, s.login).limit
  check(+v.amount > 0 && (!limit || +v.amount <= limit), 'Above payment limit or empty amount.')
}
function batch(v: F, s: State) {
  duty(v, s, 'Maker')
  const bank = s.one('M10.01', v.beneficiary)
  const latest = s.rows('M10.01').find((x) => x.party === bank.party)
  check(
    latest?.ref === bank.ref && bank.verification === 'Verified',
    'Reverify the current beneficiary.',
  )
  const prev = s.rows('M10.03').find((x) => x.line === v.line)
  check(
    !prev ||
      (prev.outcome !== 'Settled' &&
        prev.beneficiary === v.beneficiary &&
        money(prev.amount) === money(v.amount) &&
        (!['Timeout', 'Unknown'].includes(prev.outcome) || v.action === 'Enquiry')),
    'Resolve unknown status by enquiry. Never repeat settled lines.',
  )
  check(
    v.action === 'Enquiry'
      ? prev && ['Timeout', 'Unknown'].includes(prev.outcome)
      : !prev || prev.outcome === 'Failed',
    'Only confirmed failures can be retried.',
  )
  return v.line + ' · ' + v.outcome
}
const validMonth = (v: string) => /^\d{4}-(0[1-9]|1[012])$/.test(v)
export const finance = {
  'M08.01': spec('account category:Posting|Summary|Control parent?:M08.01 source?', (v, s) => {
    once(s, 'M08.01', 'account', v.account)
    if (v.parent)
      check(s.one('M08.01', v.parent).category === 'Summary', 'Parent must be a summary account.')
    check(v.category !== 'Control' || v.source, 'Specify authorized source.')
    return v.account + ' · ' + v.category
  }),
  'M08.02': spec(
    'postingDate:date debit:M08.01 credit:M08.01 amount:amount source reversal?:M08.02 evidence',
    journal,
  ),
  'M08.03': spec('customer invoice gross:amount received:amount receipt', ar),
  'M08.04': spec('supplier supplierInvoice gross:amount withheld:amount net:amount', (v, s) => {
    check(
      !s
        .rows('M08.04')
        .some(
          (x) =>
            x.supplier === v.supplier &&
            x.supplierInvoice.toLowerCase() === v.supplierInvoice.toLowerCase(),
        ),
      'Duplicate supplier bill.',
    )
    check(
      money(v.gross) > 0 && money(v.net) + money(v.withheld) === money(v.gross),
      'Net plus withholding must clear gross.',
    )
    return 'Payable ' + fmt(money(v.net))
  }),
  'M08.05': spec('type:Accrual|Prepayment start:date amount:amount periods:int', (v) =>
    schedule(money(v.amount), +v.periods),
  ),
  'M08.06': spec(
    'item month gross:amount settled:amount priorRate:amount newRate:amount adjustment?',
    (v, s) => {
      check(
        validMonth(v.month) && +v.gross > +v.settled && +v.newRate > 0 && +v.priorRate > 0,
        'Check open amount, rates and YYYY-MM.',
      )
      const prior = s.rows('M08.06').find((x) => x.month === v.month && x.item === v.item)
      check(
        !prior || (v.adjustment && +prior.newRate === +v.priorRate),
        'Document incremental adjustment from prior rate.',
      )
      return (
        'FX movement ' +
        fmt(
          Math.round(
            ((money(v.gross) - money(v.settled)) * (money(v.newRate) - money(v.priorRate))) / 100,
          ),
        )
      )
    },
  ),
  'M08.07': spec(
    'partnerCode ourEntry:amount reciprocal:amount evidence',
    (v, s) => {
      const other = s.data.companies.find(
        (x) => x.code === v.partnerCode.toLowerCase() && x.id !== s.c.id,
      )
      check(other, 'Unknown partner company.')
      active(other, s.login)
      check(money(v.ourEntry) === money(v.reciprocal), 'Reciprocal amounts differ.')
      return 'Matched ' + v.partnerCode + ' · ' + fmt(money(v.ourEntry))
    },
    (v, s) => {
      active(s.data.companies.find((x) => x.code === v.partnerCode.toLowerCase())!, s.login)
    },
  ),
  'M08.08': spec('month action:Close|Reopen unresolved:int reason', (v, s) => {
    const old = s.rows('M08.08').filter((x) => x.month === v.month)
    check(
      validMonth(v.month) && (old[0]?.action === 'Close') === (v.action === 'Reopen'),
      'Check YYYY-MM and current period state.',
    )
    check(
      v.action === 'Reopen' ||
        (+v.unresolved === 0 &&
          !s.c.items.some(
            (x) =>
              x.code === 'M08.02' &&
              x.status === 'Pending' &&
              JSON.parse(x.payload).postingDate.startsWith(v.month),
          )),
      'Resolve pending items first.',
    )
    return v.month + ' · ' + v.action + ' v' + (old.length + 1)
  }),
  'M08.09': spec('allocation:M08.03 promised:amount due:date', (v, s) => {
    const { open } = debt(s, s.one('M08.03', v.allocation))
    check(+v.promised > 0 && money(v.promised) <= open, 'Check current collectible balance.')
    return 'Collectible ' + fmt(open)
  }),
  'M08.10': spec('allocation:M08.03 event:Estimate|WriteOff|Recovery amount:amount reason', (v, s) => {
    const { open, recoverable } = debt(s, s.one('M08.03', v.allocation))
    const limit = v.event === 'Recovery' ? recoverable : open
    check(+v.amount > 0 && money(v.amount) <= limit, 'Exceeds remaining debt or recovery.')
    return v.event + ' · ' + fmt(money(v.amount))
  }),
  'M08.11': spec(
    'contract framework milestone completionEvidence contractValue:amount earned:amount',
    (v, s) => {
      const list = s.rows('M08.11').filter((x) => x.contract === v.contract)
      check(
        !list.some((x) => x.milestone === v.milestone || +x.contractValue !== +v.contractValue) &&
          sum(list, 'earned') + money(v.earned) <= money(v.contractValue),
        'Duplicate or excess recognition.',
      )
      return 'Earned ' + fmt(money(v.earned))
    },
  ),
  'M08.12': spec('pool destination cost:amount driver:int totalDriver:int', (v, s) => {
    noCycle(s.rows('M08.12'), 'pool', 'destination', v.pool, v.destination)
    const prior = s.rows('M08.12').filter((x) => x.pool === v.pool)
    check(
      +v.totalDriver > 0 &&
        prior.every(
          (x) =>
            +x.totalDriver === +v.totalDriver && +x.cost === +v.cost && x.destination !== v.destination,
        ),
      'Check driver basis.',
    )
    const before = prior.reduce((n, x) => n + Number(x.driver), 0),
      after = before + Number(v.driver)
    check(after <= +v.totalDriver, 'Allocation exceeds basis.')
    const share = (n: number) => Math.round(money(v.cost) * (n / +v.totalDriver))
    return 'Allocated ' + fmt(share(after) - share(before))
  }),
  'M09.01': spec(
    'tax start:date end:date decision:Applicable|Not_applicable authority reviewReference',
    (v, s) => {
      check(
        !s.rows('M09.01').some((x) => x.tax === v.tax && x.start <= v.end && x.end >= v.start),
        'Overlapping tax rule.',
      )
      return v.tax + ' · ' + v.decision
    },
  ),
  'M09.02': spec(
    'registration:M09.01 invoiceDate:date document:Invoice|Credit original?:M09.02 eligible:amount recoverable:amount',
    (v, s) => {
      const r = s.one('M09.01', v.registration)
      check(
        r.start <= v.invoiceDate &&
          r.end >= v.invoiceDate &&
          r.decision === 'Applicable' &&
          r.tax.toUpperCase() === 'VAT',
        'Select an approved applicable VAT rule for this date.',
      )
      check(
        v.document === 'Invoice'
          ? !v.original
          : v.original && s.one('M09.02', v.original).document === 'Invoice',
        'Credit requires original invoice.',
      )
      check(money(v.recoverable) <= money(v.eligible), 'Excess recoverable input.')
      return v.document + ' · ' + v.recoverable
    },
  ),
  'M09.03': spec('turnoverLine activity gross:amount excluded:amount evidence', (v, s) => {
    once(s, 'M09.03', 'turnoverLine', v.turnoverLine)
    check(+v.gross >= +v.excluded, 'Exclusion above gross.')
    return 'Assessable base ' + fmt(money(v.gross) - money(v.excluded))
  }),
  'M09.04': spec(
    'bill:M08.04 certificate event:Issue|Cancel liability:amount payment:amount',
    (v, s) => {
      const b = s.one('M08.04', v.bill),
        prev = s.rows('M09.04').find((x) => x.certificate === v.certificate)
      check(
        v.event === 'Cancel' ? prev?.event === 'Issue' && prev.bill === v.bill : !prev,
        'Invalid certificate history.',
      )
      check(
        money(v.liability) === money(b.withheld) && money(v.payment) === money(b.net),
        'Reconcile payment and liability.',
      )
      return v.event + ' · ' + v.certificate
    },
  ),
  'M09.05': spec(
    'snapshot:M08.08 profit:amount additions:amount deductions:amount override?:amount evidence?',
    (v, s) => {
      check(
        s.one('M08.08', v.snapshot).action === 'Close' && (!v.override || v.evidence),
        'Closed snapshot and override evidence required.',
      )
      return (
        'Adjusted result ' +
        fmt(money(v.override || v.profit) + money(v.additions) - money(v.deductions))
      )
    },
  ),
  'M09.06': spec('tax period status:Generated|Filed receipt? prior?:M09.06 paid:amount', (v, s) => {
    check(v.status !== 'Filed' || v.receipt, 'Filing acknowledgement required.')
    const prev = s
      .rows('M09.06')
      .find((x) => x.tax === v.tax && x.period === v.period && x.status === 'Filed')
    check((prev?.ref || '') === v.prior, 'Reference the last filed return.')
    return v.status + ' · ' + v.period
  }),
  'M09.07': spec('filing:M09.06 authority reviewDate:date correction reason', (v, s) => {
    check(
      s.one('M09.06', v.filing).status === 'Filed' && v.reviewDate <= today(),
      'Check filing and source review.',
    )
    return 'Separate amendment · ' + v.filing
  }),
  'M10.01': spec('party lastFour verification:Changed|Verified evidence', (v) => {
    check(/^\d{4}$/.test(v.lastFour), 'Enter only the last four digits.')
    return v.party + ' · •••• ' + v.lastFour + ' · ' + v.verification
  }),
  'M10.02': spec('cashbook event:Fund|Spend|Shortage amount:amount evidence', (v, s) => {
    const cash =
      s
        .rows('M10.02')
        .filter((x) => x.cashbook === v.cashbook)
        .reduce((n, x) => n + (x.event === 'Fund' ? 1 : -1) * money(x.amount), 0) +
      (v.event === 'Fund' ? 1 : -1) * money(v.amount)
    check(cash >= 0, 'Insufficient petty cash.')
    return 'Remaining ' + fmt(cash)
  }),
  'M10.03': spec(
    'beneficiary:M10.01 line amount:amount action:Send|Enquiry outcome:Settled|Failed|Timeout|Unknown',
    batch,
    (v, s) => duty(v, s, 'Releaser'),
  ),
  'M10.04': spec('source destination cheque event:Issue|Bounce amount:amount', (v, s) => {
    const old = s.rows('M10.04').find((x) => x.cheque === v.cheque)
    check(
      v.source !== v.destination &&
        (v.event === 'Issue'
          ? !old
          : old?.event === 'Issue' &&
            old.source === v.source &&
            old.destination === v.destination &&
            +old.amount === +v.amount),
      'Duplicate, identical or unmatched cheque.',
    )
    return (v.event === 'Bounce' ? 'Restore ' : 'Transfer ') + v.amount
  }),
  'M10.05': spec(
    'statement opening:amount incoming:amount outgoing:amount closing:amount bookLine bookAmount:amount matched:amount',
    (v, s) => {
      check(
        money(v.opening) + money(v.incoming) - money(v.outgoing) === money(v.closing),
        'Statement does not reconcile.',
      )
      const p = s.rows('M10.05')
      for (const [key, max] of [
        ['statement', money(v.incoming) + money(v.outgoing)],
        ['bookLine', money(v.bookAmount)],
      ] as const) {
        const prior = p.filter((x) => identity(x[key]) === identity(v[key]))
        const terms =
          key === 'statement' ? ['opening', 'incoming', 'outgoing', 'closing'] : ['bookAmount']
        check(
          prior.every((x) => terms.every((k) => money(x[k]) === money(v[k]))),
          'Source amounts differ from the approved reconciliation.',
        )
        check(money(v.matched) > 0, 'Choose a positive match.')
        check(sum(prior, 'matched') + money(v.matched) <= max, 'Split exceeds unmatched amount.')
      }
      return 'Matched ' + v.matched
    },
  ),
  'M10.06': spec(
    'facility principal:amount periods:int fee:amount',
    (v) => schedule(money(v.principal), +v.periods) + ' · fee ' + v.fee,
  ),
  'M10.07': spec('source event:Forecast|Actual amount:amount', (v, s) => {
    const latest = new Map<string, string>()
    for (const x of s.rows('M10.07').reverse()) latest.set(x.source, x.amount)
    check(
      !s.rows('M10.07').some((x) => x.source === v.source && x.event === 'Actual'),
      'Already realized.',
    )
    latest.set(v.source, v.amount)
    return 'Revised cash ' + fmt([...latest.values()].reduce((n, x) => n + money(x), 0))
  }),
  'M10.08': spec('allocation:M08.03 channel:Cash|Bank|Card amount:amount', (v, s) => {
    once(s, 'M10.08', 'allocation', v.allocation)
    check(money(s.one('M08.03', v.allocation).received) === money(v.amount), 'Match original receipt.')
    return 'Confirmed · no second receipt'
  }),
  'M10.09': spec('guarantee amount:amount expiry:date event:Open|Release evidence?', (v, s) => {
    const old = s.rows('M10.09').find((x) => x.guarantee === v.guarantee)
    check(
      v.event === 'Open' ? !old : old?.event === 'Open' && +old.amount === +v.amount && v.evidence,
      'Check guarantee and release evidence.',
    )
    return v.event === 'Release'
      ? 'Released'
      : (v.expiry <= today() ? 'Expired · still exposed ' : 'Contingent ') + v.amount
  }),
}
