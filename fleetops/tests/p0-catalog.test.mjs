// Exercise an independent input for each rule. Linked approved records below
// are fixture inputs, not authorization shortcuts in the application.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { catalog } from '../src/features/saas/controls/catalog.ts'
import { initial, today, future, makeMember } from '../src/features/saas/model.ts'
import { fields, evaluate, state } from '../src/features/saas/controls/core.ts'
const day = today(),
  month = day.slice(0, 7)
const variants = {
  '01.03': { ticket: 'ticket' },
  '02.02': { member: 'checker', branch: 'unit' },
  '02.03': { fields: 'read', restriction: 'bank' },
  '02.07': { assignment: 'test' },
  '04.01': { lower: '0' },
  '04.02': { process: 'Fuel' },
  '04.03': { deputy: 'checker' },
  '04.04': { task: 'task' },
  '04.05': { task: 'task', substitute: 'checker' },
  '08.02': { debit: 'one', credit: 'two' },
  '08.04': { withheld: '0' },
  '08.06': { settled: '0' },
  '08.07': { partnerCode: 'metro' },
  '08.08': { unresolved: '0' },
  '08.12': { destination: 'B' },
  '09.04': { liability: '0' },
  '09.05': { snapshot: 'test' },
  10.01: { lastFour: '4321' },
  10.04: { destination: 'B' },
  16.04: {
    tableReference: 'DEMO-2026-REGULAR-V1',
    start: '2026-01-01',
    end: '2026-12-31',
    paymentDate: '2026-05-01',
  },
  16.03: { revised: '2' },
  16.05: { epfTotal: '2' },
  16.06: { other: '0' },
  16.08: { advances: '0' },
  '16.10': { year: day.slice(0, 4), employerCode: 'abc', expectedNet: '8' },
  22.04: { destination: 'second' },
  22.07: { target: '20' },
  22.09: { component: 'another' },
  24.05: { accepted: '1', refused: '0', damaged: '0' },
  24.07: { cashRefunds: '0' },
  '24.10': { returned: '0' },
  25.03: { toHour: '2' },
  25.04: { inspection: 'Passed' },
  31.02: { evidence: 'test' },
  31.04: { owner: 'checker' },
  33.01: { companyCode: 'abc' },
  33.03: { csv: 'key,name\n1,test', keyColumn: 'key' },
  33.06: { sourceRef: 'M08.01/A' },
  33.07: { version: 'new' },
}
for (const def of catalog)
  test(def.id + ' · ' + def.name + ' validates input and required fields', () => {
    const data = initial(),
      c = data.companies[0],
      id = def.id.slice(1)
    c.profile.registration = 'demo'
    c.members.push(makeMember('checker', 'Supervisor'))
    data.companies[1].members.push(makeMember('owner@abc', 'Administrator'))
    c.units = [{ type: 'Branch', id: 'unit' }]
    c.items = [
      { kind: 'Ticket', id: 'ticket', status: 'Granted', expires: String(Date.now() + 60000) },
      { kind: 'Request', id: 'task', steps: 'hr@abc', by: 'owner@abc', status: 'Pending' },
    ]
    const db = {
      parts: [{ id: 'test' }, { id: 'another' }],
      stores: [{ id: 'test' }, { id: 'second' }],
      transfers: [
        {
          id: 'test',
          kind: 'Stock',
          from: 'test',
          to: 'second',
          part: 'test',
          qty: 1,
          received: 1,
          state: 'Received',
        },
      ],
      moves: [
        ...(id === '22.04'
          ? [
              { store: 'test', part: 'test', qty: -1, transfer: 'test' },
              { store: 'second', part: 'test', qty: 1, transfer: 'test' },
            ]
          : []),
        { store: 'test', part: 'test', action: 'Receive', qty: 10 },
      ],
      vehicles: [{ id: 'test', meter: 1, project: 'x' }],
      drivers: [{ id: 'test' }],
      jobs: [],
      runs: [],
      hr: { people: [{ id: 'test', status: 'Active' }] },
    }
    const add = (code, payload, ref = 'test') =>
      c.items.push({
        kind: 'Control',
        code: 'M' + code,
        ref,
        status: 'Approved',
        payload: JSON.stringify(payload),
      })
    add('08.01', { account: 'Account' }, 'A')
    add('08.01', { account: 'First' }, 'one')
    add('08.01', { account: 'Second' }, 'two')
    if (id === '04.02') add('04.01', { lower: '0', upper: '10', process: 'Fuel', reviewer: 'checker' })
    if (['08.09', '08.10', '10.08'].includes(id))
      add('08.03', { invoice: 'i', received: '1', gross: '10' })
    if (id === '09.02') add('09.01', { start: day, end: day, decision: 'Applicable', tax: 'VAT' })
    if (id === '09.04') add('08.04', { withheld: '0', net: '1' })
    if (id === '09.05') add('08.08', { action: 'Close' })
    if (id === '09.07') add('09.06', { status: 'Filed' })
    if (id === '10.03') add('10.01', { party: 'demo', verification: 'Verified' })
    if (id === '16.06') {
      add('16.01', { employee: 'test', start: day, end: day, cash: '1' })
      add('16.04', { paymentDate: day, reviewedTax: '1' })
      add('16.05', { employee: 'test', month, employeeEPF: '1' })
    }
    if (['16.07', '16.08', '16.10'].includes(id))
      add('16.06', { month, cash: '10', variable: '0', apit: '1', employeeFund: '1', other: '0' })
    if (['24.05', '24.07'].includes(id)) add('24.04', { units: '1' })
    if (['33.01', '33.02'].includes(id))
      add('02.06', { owner: 'checker', scopes: 'GET,POST', expiry: future(1) })
    if (id === '33.02') add('33.01', { grant: 'test', method: 'POST' })
    if (id === '02.07') add('02.04', { duty: 'Maker' })
    const s = state(c, data, id === '01.05' ? 'platform' : 'owner@abc', db)
    const input = Object.fromEntries(
      fields(def.schema).map(({ key, type, optional }) => [
        key,
        optional
          ? ''
          : key === 'month'
            ? month
            : type === 'member'
              ? 'owner@abc'
              : type === 'date'
                ? day
                : type === 'int' || type === 'amount'
                  ? '1'
                  : type.includes('|')
                    ? type.split('|')[0]
                    : 'test',
      ]),
    )
    assert.throws(() => evaluate(def, {}, s))
    assert.ok(evaluate(def, { ...input, ...variants[id] }, s).result)
  })
