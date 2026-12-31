import test from 'node:test'
import assert from 'node:assert/strict'
import { initial, makeMember, today, future } from '../src/features/saas/model.ts'
import { catalog } from '../src/features/saas/controls/catalog.ts'
import { state, fields, submit, review, evaluate, canUse } from '../src/features/saas/controls/core.ts'
const def = (id) => catalog.find((x) => x.id === 'M' + id)
function sample(role = 'Supervisor') {
  const d = initial(),
    c = d.companies[0]
  c.members.push(makeMember('checker', role))
  const s = state(c, d, c.members[0].login),
    r = state(c, d, 'checker')
  return {
    s,
    r,
    c,
    d,
    run: (id, v) => evaluate(def(id), v, s).result,
    post: (id, v) => {
      submit(def(id), v, s)
      review(def(id), c.items[0].id, true, 'Verified', r)
    },
  }
}
test('all registered P0 forms have unique ids, fields and resolvable dependencies', () => {
  assert.equal(new Set(catalog.map((x) => x.id)).size, catalog.length)
  for (const x of catalog) {
    assert.equal(typeof x.run, 'function', x.id)
    const input = fields(x.schema)
    assert.equal(new Set(input.map((x) => x.key)).size, input.length, x.id)
    for (const f of input)
      if (f.type.startsWith('M') && /^M\d/.test(f.type))
        assert.ok(
          catalog.some((x) => x.id === f.type),
          x.id,
        )
  }
})
test('P0 independent approval, revisions and tenant isolation', () => {
  const { c, s, r, d } = sample()
  const v = { ref: 'policy', process: 'Fuel', lower: '0', upper: '500', reviewer: 'checker' }
  const w = def('04.01')
  submit(w, v, s)
  const id = c.items[0].id
  assert.throws(() => review(w, id, true, 'Self', s))
  review(w, id, false, 'Amend', r)
  submit(w, v, s)
  assert.throws(() => review(w, id, true, 'Stale', r))
  review(w, c.items[0].id, true, 'Reviewed', r)
  assert.equal(c.items[0].rev, '2')
  assert.equal(state(d.companies[1], d, 'checker').rows(w.id).length, 0)
  assert.throws(() => submit(w, { ...v, ref: 'other' }, s))
  assert.throws(() =>
    submit(def('04.02'), { ref: 'A', process: 'Fuel', amount: '500', evidence: 'receipt' }, s),
  )
  assert.equal(canUse(d, c, 'driver@abc', w.id, 'approve'), false)
})
test('P0 identity and delegation check conflicting duties, cycles and issuer', () => {
  const { post, s, run } = sample()
  post('02.04', { ref: 'maker', member: 'checker', account: 'A', duty: 'Maker' })
  assert.throws(() => run('02.04', { member: 'checker', account: 'A', duty: 'Releaser' }))
  const v = { principal: s.login, deputy: 'checker', ceiling: '10', start: today(), end: future(1) }
  post('04.03', { ...v, ref: 'cover' })
  assert.throws(() => run('04.03', { ...v, principal: v.deputy, deputy: v.principal }))
  assert.throws(() => run('02.01', { member: 'checker', issuer: 'a', trustedIssuer: 'b' }))
})
test('Journal, independent reversal, month lock and final installment', () => {
  const { s, post, run } = sample('Accountant')
  for (const account of ['Bank', 'Fees']) post('08.01', { ref: account, account, category: 'Posting' })
  const x = {
    ref: 'j1',
    postingDate: today(),
    debit: 'BANK',
    credit: 'FEES',
    amount: '20',
    source: 'Sales',
    evidence: 'memo',
  }
  post('08.02', x)
  assert.throws(() => run('08.02', { ...x, reversal: 'J1' }))
  post('08.02', { ...x, ref: 'j2', reversal: 'J1', debit: 'FEES', credit: 'BANK' })
  post('08.08', {
    ref: 'close',
    month: today().slice(0, 7),
    action: 'Close',
    unresolved: '0',
    reason: 'reviewed',
  })
  assert.throws(() => run('08.02', x), /closed/)
  assert.equal(s.rows('M08.02').length, 2)
  assert.match(run('08.05', { type: 'Accrual', amount: '10', periods: '3', start: today() }), /3.34/)
})
test('VAT held without current rules, excess held, timeout needs enquiry', () => {
  const { post, run } = sample('Accountant')
  post('09.01', {
    ref: 'vat',
    tax: 'VAT',
    start: today(),
    end: future(5),
    decision: 'Applicable',
    authority: 'test',
    reviewReference: 'demo',
  })
  assert.throws(() =>
    run('09.02', {
      registration: 'VAT',
      invoiceDate: future(6),
      document: 'Invoice',
      eligible: '20',
      recoverable: '20',
    }),
  )
  assert.match(
    run('08.03', { customer: 'sample', invoice: 'test', receipt: 'r', gross: '20', received: '23.45' }),
    /unapplied 3.45/,
  )
  post('10.01', {
    ref: 'pay',
    party: 'Demo',
    lastFour: '1234',
    verification: 'Verified',
    evidence: 'review',
  })
  const v = {
    ref: 'tx',
    beneficiary: 'PAY',
    line: 'A',
    amount: '10',
    action: 'Send',
    outcome: 'Timeout',
  }
  post('10.03', v)
  assert.throws(() => run('10.03', v))
  post('10.03', { ...v, ref: 'check', action: 'Enquiry', outcome: 'Settled' })
  assert.throws(() => run('10.03', v))
})
import { advice } from '../src/features/saas/controls/payroll.ts'
test('Payroll locks fund amounts, restricts released advice and prevents duplicate payments', () => {
  const { s, r, c, d, post, run } = sample('HR Manager')
  const employee = 'staff-d0',
    month = today().slice(0, 7)
  s.db = r.db = { hr: { people: [{ id: employee, status: 'Active' }] } }
  post('16.01', {
    ref: 'salary',
    employee,
    contract: 'A',
    component: 'Base',
    start: today(),
    end: future(60),
    cash: '100',
    benefit: '10',
  })
  post('16.05', {
    ref: 'fund',
    employee,
    month,
    employeeEPF: '8',
    employerEPF: '12',
    employerETF: '3',
    epfTotal: '20',
    etfTotal: '3',
  })
  post('16.04', {
    ref: 'tax',
    ...tables.find((t) => t.category === 'Regular' && t.start <= today() && t.end >= today()),
    paymentDate: today(),
    category: 'Regular',
    taxable: '100',
    reviewedTax: '3',
    authorityEvidence: 'sample',
  })
  const v = {
    ref: 'run',
    employee,
    month,
    salary: 'SALARY',
    cash: '100',
    variable: '0',
    taxReview: 'TAX',
    apit: '3',
    funds: 'FUND',
    employeeFund: '8',
    other: '0',
    bank: 'Verified',
  }
  assert.throws(() => run('16.06', { ...v, employeeFund: '20' }))
  assert.throws(() => run('16.06', { ...v, bank: 'Changed' }))
  post('16.06', v)
  assert.throws(() => run('16.06', v))
  post('16.07', { ref: 'advice', result: 'RUN', status: 'Released' })
  assert.equal(advice(s).length, 0)
  assert.equal(advice(state(c, d, 'driver@abc', s.db))[0].net, '89.00')
  const pay = { ref: 'payment', result: 'RUN', status: 'Paid', paymentReference: 'sample' }
  post('16.07', pay)
  assert.throws(() => run('16.07', pay))
})
import { attach } from '../src/features/saas/controls/operations.ts'
import { status } from '../src/domain.ts'
import { free } from '../src/enterprise/supply.ts'
test('Operational holds update ERP availability and do not clear with an unfinished job', () => {
  const { s, r, post, run } = sample('Technician')
  const p = { id: 'p', project: 'x', meter: 234 }
  s.db = r.db = { vehicles: [p], jobs: [], runs: [] }
  const v = {
    ref: 'block',
    plant: 'p',
    action: 'Block',
    inspection: 'Failed',
    evidence: 'E',
    shutdown: 'site',
    remainingJobs: '2',
  }
  post('25.05', v)
  attach(s, s.db)
  assert.equal(status(s.db, p), 'Maintenance')
  const release = { ...v, action: 'Release', ref: 'clear', release: 'BLOCK', inspection: 'Passed' }
  assert.throws(() => run('25.05', release))
  post('25.05', { ...release, remainingJobs: '0' })
  attach(s, s.db)
  assert.equal(status(s.db, p), 'Available')
  post('25.01', {
    ref: 'replacement',
    plant: 'p',
    previous: '234',
    reading: '0',
    serial: 'X',
    reason: 'fault',
  })
  attach(s, s.db)
  assert.equal(s.db.controlState.meters[0].old, 234)
})
test('Stock 10 less 7 blocks four more, release restores ERP free quantity', () => {
  const { s, r, post, run } = sample('Storekeeper')
  const v = { part: 'p', store: 's', qty: '7', purpose: 'test', action: 'Reserve', ref: 'hold' }
  s.db = r.db = {
    parts: [{ id: 'p' }],
    stores: [{ id: 's' }],
    moves: [{ part: 'p', store: 's', qty: 10, action: 'Receive' }],
  }
  post('22.03', v)
  assert.throws(() => run('22.03', { ...v, qty: '4' }))
  attach(s, s.db)
  assert.equal(free(s.db, 'p', 's'), 3)
  post('22.03', { ...v, ref: 'release', action: 'Release', release: 'HOLD' })
  attach(s, s.db)
  assert.equal(free(s.db, 'p', 's'), 10)
})
test('Stop-by-stop remaining capacity and POD split', () => {
  const { s, r, post, run } = sample()
  const v = {
    ref: 'leg',
    route: 'x',
    sequence: '1',
    opening: '10',
    delivered: '3',
    collected: '2',
    returned: '0',
    capacity: '10',
  }
  post('24.10', v)
  assert.throws(() => run('24.10', { ...v, sequence: '2', opening: '9', delivered: '0' }))
  s.db = r.db = { vehicles: [{ id: 'v', project: 'a' }], drivers: [{ id: 'd' }], runs: [], jobs: [] }
  post('24.04', {
    ref: 'trip',
    plant: 'v',
    driver: 'd',
    start: today(),
    end: today(),
    packageId: 'p',
    units: '20',
    weight: '50',
    volume: '10',
    maxWeight: '50',
    maxVolume: '10',
  })
  const proof = {
    manifest: 'TRIP',
    accepted: '17',
    refused: '2',
    damaged: '1',
    recipient: 'site',
    receipt: 'sample',
  }
  assert.throws(() => run('24.05', proof))
  assert.match(run('24.05', { ...proof, quarantineBin: 'Q1' }), /quarantine 1/)
})
test('P0 assurance: 93 controls, CSV, replay, retention and recovery', () => {
  assert.equal(catalog.length, 93)
  const { run, post } = sample()
  const csv = { ref: 'a', source: 'test', keyColumn: 'id', csv: 'id,name\n1,sample' }
  assert.throws(() => run('33.03', { ...csv, csv: csv.csv + '\n1,duplicate' }), /Row 3/)
  post('33.03', csv)
  assert.throws(() => run('33.03', csv), /imported/)
  assert.throws(() =>
    run('31.05', {
      action: 'Erase',
      thirdParty: 'Excluded',
      retention: 'Hold',
      requestCode: 'r',
      decision: 'review',
    }),
  )
  assert.match(
    run('31.07', {
      exercise: 'a',
      targetMinutes: '60',
      actualMinutes: '30',
      allowedLossMinutes: '5',
      lostMinutes: '6',
      isolation: 'Passed',
      evidence: 'test',
    }),
    /time pass · loss fail/,
  )
  const v = { ref: 'evt', key: 'event', fingerprint: 'v1', operation: 'Attempt', outcome: 'Unknown' }
  post('33.05', v)
  assert.throws(() => run('33.05', v))
  assert.throws(() => run('33.05', { ...v, fingerprint: 'v2', operation: 'Enquiry' }))
  post('33.05', { ...v, ref: 'q', operation: 'Enquiry', outcome: 'Settled' })
  assert.throws(() => run('33.05', v))
})
import { canDecide, decide, enabled } from '../src/features/saas/policy.ts'
test('Approved cover is capped, expires and cannot approve twice across stages', () => {
  const { c, s, post } = sample()
  const deputy = c.members.find((x) => x.login === 'checker')
  post('04.03', {
    ref: 'COVER',
    principal: s.login,
    deputy: 'checker',
    ceiling: '10',
    start: today(),
    end: future(2),
  })
  const request = {
    kind: 'Request',
    id: 'r',
    status: 'Pending',
    steps: s.login + ',hr@abc',
    by: 'driver@abc',
    project: 'p0',
    amount: '11',
  }
  c.items.push(request)
  assert.equal(canDecide(c, deputy, request), false)
  request.amount = '10'
  assert.equal(canDecide(c, deputy, request), true)
  c.members[0].limit = 5
  assert.equal(canDecide(c, deputy, request), false)
  c.members[0].limit = 0
  decide(c, deputy, 'r', true)
  assert.equal(request.steps, 'hr@abc')
  assert.equal(canDecide(c, deputy, request), false)
})
test('Module windows narrow plan access and expired grants cannot expand it', () => {
  const { c, s, d } = sample()
  const w = def('01.02')
  submit(w, { ref: 'Window', module: 'Fuel', start: future(2), end: future(5) }, s)
  assert.ok(enabled(d, c).includes('Fuel'))
  review(w, c.items[0].id, true, 'Plan approved', state(c, d, 'platform'))
  assert.ok(!enabled(d, c).includes('Fuel'))
  assert.ok(enabled(d, c).includes('Inventory'))
})
test('Payment release must respect assigned and revoked account duties', () => {
  const { c, s, r, post } = sample('Accountant')
  post('10.01', {
    ref: 'bank',
    party: 'Demo',
    lastFour: '3456',
    verification: 'Verified',
    evidence: 'Test',
  })
  c.members.push(makeMember('super', 'Supervisor'))
  const grant = (member, duty, ref) => {
    const w = def('02.04')
    submit(w, { member, duty, ref, account: 'BANK' }, s)
    review(w, c.items[0].id, true, 'Checked', state(c, s.data, 'super'))
  }
  grant(s.login, 'Maker', 'A')
  const w = def('10.03')
  submit(
    w,
    { ref: 'pay', beneficiary: 'BANK', line: '1', amount: '20', action: 'Send', outcome: 'Settled' },
    s,
  )
  const id = c.items[0].id
  assert.throws(() => review(w, id, true, 'Check', r), /Releaser/)
  grant(r.login, 'Releaser', 'B')
  review(w, id, true, 'Check', r)
  assert.equal(c.items.find((x) => x.id === id).status, 'Approved')
})

import { tables, sourceFields } from '../src/features/saas/controls/sources.ts'
import { beginJob, finishJob, allocate } from '../src/domain.ts'
test('M02.04 shares account identity across assignments and approval', () => {
  const { s, r, c, post } = sample()
  const v = { account: ' bank ', member: 'checker', duty: 'Releaser', ref: 'R' }
  submit(def('02.04'), v, s)
  const id = c.items[0].id
  post('02.04', { ...v, ref: 'M', duty: 'Maker', account: 'BANK' })
  assert.throws(() => review(def('02.04'), id, true, 'check', r), /Conflicting/)
  assert.throws(() => submit(def('02.04'), { ...v, account: 'BaNk', ref: 'Z' }, s), /Conflicting/)
})
test('M08 write-offs reduce collectible debt across allocations and recovery stays separate', () => {
  const { post, run } = sample('Accountant')
  const a = { customer: 'X', invoice: 'I', gross: '100', received: '10', receipt: 'r1' }
  post('08.03', { ...a, ref: 'A' })
  const w = { allocation: 'A', event: 'WriteOff', reason: 'fixture', amount: '60' }
  post('08.10', { ...w, ref: 'W' })
  post('08.03', { ...a, ref: 'B', receipt: 'r2', invoice: 'i' })
  const reminder = { allocation: 'B', due: today(), promised: '20' }
  assert.match(run('08.09', reminder), /20.00/)
  post('08.10', { ...w, ref: 'X', amount: '20' })
  post('08.10', { ...w, ref: 'Y', event: 'Recovery', amount: '10' })
  assert.throws(() => run('08.09', reminder), /collectible/)
  assert.throws(() => run('08.03', { ...a, receipt: 'r3' }), /open amount/)
  assert.throws(() => run('08.10', { ...w, event: 'Recovery', amount: '71' }), /remaining/)
})
test('M10.05 freezes both sides independently and preserves legitimate split matches', () => {
  const { post, run } = sample('Accountant')
  const v = {
    statement: 'S',
    bookLine: 'B',
    opening: '0',
    incoming: '100',
    outgoing: '0',
    closing: '100',
    bookAmount: '100',
    matched: '80',
  }
  post('10.05', { ...v, ref: 'A' })
  assert.throws(
    () => run('10.05', { ...v, statement: 's', bookLine: 'C', incoming: '200', closing: '200' }),
    /Source/,
  )
  assert.throws(() => run('10.05', { ...v, statement: 'T', bookLine: 'b', bookAmount: '200' }), /Source/)
  post('10.05', { ...v, matched: '20', bookAmount: '100.00', ref: 'B' })
  assert.throws(() => run('10.05', { ...v, matched: '1' }), /Split/)
})
test('M16.04 restricts category, dates and table ID to versioned demo sources', () => {
  const { run } = sample('HR Manager')
  for (const t of tables) {
    const v = { ...t, taxable: '100', reviewedTax: '1', authorityEvidence: 'demo', paymentDate: t.end }
    assert.match(run('16.04', v), /Reviewed/)
    for (const patch of [
      { tableReference: 'NO-SUCH-TABLE' },
      { end: '2099-12-31' },
      { paymentDate: '2020-01-01' },
      { category: t.category === 'Regular' ? 'Final' : 'Regular' },
    ])
      assert.throws(() => run('16.04', { ...v, ...patch }), /table/)
  }
})
test('M22.04 requires actual dispatch, cumulative receipts and fresh approval', () => {
  const { s, r, c, post, run } = sample('Storekeeper')
  const t = {
    id: 't',
    ref: 'TR1',
    kind: 'Stock',
    state: 'In transit',
    from: 's',
    to: 'b',
    part: 'p',
    qty: 12,
    received: 11,
  }
  const db =
    (s.db =
    r.db =
      { parts: [{ id: 'p' }], stores: [{ id: 's' }, { id: 'b' }], transfers: [t], moves: [] })
  const v = sourceFields('transfer', 't', db)
  assert.throws(() => run('22.04', { ...v, transfer: 'absent' }), /dispatched/)
  assert.throws(() => run('22.04', v), /movements/)
  db.moves.push(
    { store: 's', part: 'p', qty: -12, transfer: 't' },
    { store: 'b', part: 'p', qty: 11, transfer: 't' },
  )
  assert.throws(() => run('22.04', { ...v, received: '12' }), /changed/)
  assert.match(run('22.04', v), /^1 in transit/)
  submit(def('22.04'), { ...v, ref: 'A' }, s)
  const id = c.items[0].id
  t.received = 12
  t.state = 'Received'
  db.moves.push({ store: 'b', part: 'p', qty: 1, transfer: 't' })
  assert.throws(() => review(def('22.04'), id, true, 'check', r), /changed/)
  const final = sourceFields('transfer', 't', db)
  post('22.04', { ...final, ref: 'B' })
  assert.throws(() => run('22.04', final), /cumulative/)
  assert.equal(db.moves.length, 3)
})
test('M25.05 held plant can be serviced but needs matching handback and all window jobs complete', () => {
  const { s, r, post, run } = sample('Technician')
  const p = { id: 'v', typeId: 't', plantNo: 'DT 001', project: 'site' }
  const db =
    (s.db =
    r.db =
      {
        vehicles: [p],
        runs: [],
        plantTypes: [{ id: 't' }],
        jobs: ['1', '2'].map((id) => ({ id, vehicle: 'v', due: future(1), status: 'Scheduled' })),
      })
  const block = {
    plant: 'v',
    action: 'Block',
    inspection: 'Failed',
    shutdown: 'A',
    windowEnd: future(2),
    remainingJobs: '2',
    evidence: 'test',
  }
  post('25.05', { ...block, ref: 'H' })
  attach(s, db)
  const clear = { ...block, action: 'Release', inspection: 'Passed', remainingJobs: '0', release: 'H' }
  beginJob(db, '1')
  assert.throws(() => beginJob(db, '2'), /service/)
  finishJob(db, '1', 0)
  assert.throws(() => run('25.05', { ...clear, windowEnd: today() }), /remain/)
  beginJob(db, '2')
  finishJob(db, '2', 0)
  assert.throws(() => run('25.05', { ...clear, shutdown: 'B' }), /shutdown/)
  assert.throws(() => allocate(db, 'v', 'elsewhere'), /hold/)
  post('25.05', { ...clear, ref: 'OK' })
  attach(s, db)
  assert.equal(status(db, p), 'Available')
})

import { demo } from '../src/seed.ts'
import { createRequest, processRequest, who } from './transfer-fixture.mjs'
import { act } from '../src/enterprise/exchange.ts'
test('M22.04 follows actual Stores dispatch and partial then final receipt without double posting', () => {
  const { s, r, post, run } = sample('Storekeeper')
  const db = demo()
  s.db = r.db = db
  const t = createRequest(db)
  processRequest(db, t, 1)
  const record = () => sourceFields('transfer', t.id, db)
  assert.match(run('22.04', record()), /^3 in transit/)
  post('22.04', { ...record(), ref: 'PARTIAL' })
  act(db, who(db, 'Technician'), t.id, 'Receive', 'balance', 3)
  const before = structuredClone(db.moves)
  assert.match(run('22.04', record()), /^0 in transit/)
  post('22.04', { ...record(), ref: 'FINAL' })
  assert.deepEqual(db.moves, before)
})
