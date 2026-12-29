import test from 'node:test'
import assert from 'node:assert/strict'
import { demo } from '../src/seed.ts'
import { day, stats, status, beginJob } from '../src/domain.ts'
import { actors, records } from '../src/enterprise/access.ts'
import { post, advance } from '../src/enterprise/workflow.ts'
import { features } from '../src/enterprise/registry.ts'
import { usage } from '../src/enterprise/sites.ts'
function seed() {
  const d = demo(),
    a = actors(d)[0],
    b = actors(d).find((x) => x.role === 'Storekeeper')
  const f = (k) => features.find((x) => x.key === k)
  const add = (k, p, user = b) => post(d, f(k), p, user)
  const decide = (row, user = a) => advance(d, f(row.kind), row.id, user, 'Checked')
  const r = d.runs.find((x) => x.owner)
  const voucher = {
    run: r.id,
    ref: 'V',
    payer: 'Station',
    station: 'P',
    grade: 'Diesel',
    litres: '120',
    price: '300',
    meter: '100',
    full: 'Yes',
    capacity: '100',
    receipt: 'data:image/jpeg;base64,/9j/2Q==',
  }
  return { d, a, b, r, add, decide, voucher }
}
test('G07 receipts required for owner and station before posting or changing hire', () => {
  const { d, add, voucher } = seed(),
    before = stats(d)
  for (const payer of ['Station', 'Owner']) {
    assert.throws(() => add('voucher', { ...voucher, litres: '30', payer, receipt: '' }), /receipt/)
  }
  assert.deepEqual(stats(d), before)
  assert.equal(records(d, 'voucher').length, 0)
})
test('G08 held fills affect neither efficiency nor money until independent approval, then post once', () => {
  const { d, add, voucher, b, r, decide } = seed(),
    before = stats(d),
    v = d.vehicles.find((x) => x.id === r.vehicle),
    eff = usage(d, v)
  const x = add('voucher', voucher)
  assert.equal(x.state, 'Held')
  assert.deepEqual(stats(d), before)
  assert.deepEqual(usage(d, v), eff)
  assert.throws(() => decide(x, b), /different/)
  decide(x)
  assert.equal(stats(d).deduction - before.deduction, 36000)
  assert.throws(() => decide(x), /further/)
})
test('G08 cancelling a held site fill leaves original stock untouched', () => {
  const { d, add, voucher, r, decide } = seed()
  const t = add('tank', {
    project: r.project,
    name: 'Aux',
    grade: 'Diesel',
    capacity: '500',
    level: '200',
    price: '300',
  })
  const v = add('voucher', { ...voucher, tank: t.id, payer: 'Site', receipt: '' })
  assert.equal(t.level, '200')
  add('reverse', { voucher: v.id, reason: 'keying error' })
  assert.equal(t.level, '200')
  assert.throws(() => decide(v), /further/)
  assert.ok(!d.fuel.some((x) => x.voucher === v.id))
})
test('G10 partial matching allocates delivery once and holds excess claims with different references', () => {
  const { add, decide } = seed()
  const pr = add('pr', {
    project: 'p0',
    ref: 'PR',
    part: 'a0',
    store: 's0',
    qty: '10',
    budget: '2000',
    reason: 'Maintenance',
  })
  decide(pr)
  const q = add('quote', {
    request: pr.id,
    vendor: add('supplier', { ref: 'S', name: 'Vendor', address: 'Town' }).id,
    ref: 'Q',
    price: '100',
    delivery: '10',
    days: '1',
    warranty: '1',
  })
  const o = add('order', { quote: q.id, ref: 'O', due: day(), reason: 'Cost' })
  decide(o)
  add('receiptNote', { order: o.id, ref: 'R', date: day(), accepted: '10', rejected: '0' })
  const invoice = (ref, qty, amount) => add('match', { order: o.id, ref, qty, amount })
  assert.equal(invoice('A', '4', '410').state, 'Matched')
  assert.equal(invoice('B', '6', '610').state, 'Investigate')
  assert.equal(invoice('C', '6', '600').state, 'Matched')
  assert.equal(invoice('D', '10', '1010').state, 'Investigate')
})
test('G11 late parts and outside costs refresh approval twice before closing at the correct cost', () => {
  const { d, a, add, decide } = seed(),
    v = d.vehicles.find((v) => status(d, v) === 'Available')
  const job = {
    vehicle: v.id,
    id: 'j',
    project: v.project,
    status: 'Scheduled',
    due: day(),
    title: 'Repair',
    cost: 0,
  }
  d.jobs.push(job)
  beginJob(d, job.id)
  const tech = actors(d).find((x) => x.role === 'Technician')
  const card = add(
    'card',
    {
      job: 'j',
      fault: 'wear',
      cause: 'use',
      repair: 'fix',
      estimate: '200',
      labourHours: '1',
      hourlyRate: '100',
      other: '0',
    },
    tech,
  )
  const line = add('reservation', { job: 'j', part: 'a0', store: 's0', qty: '1' })
  decide(line)
  decide(card)
  assert.equal(card.cost, '2800')
  assert.equal(card.state, 'Quoted')
  assert.equal(card.variance, '2600')
  decide(card)
  assert.equal(card.state, 'Approved')
  add(
    'garage',
    { job: 'j', supplier: 'AC', estimate: '50', invoice: '50', ref: 'garage', due: day() },
    a,
  )
  decide(card)
  assert.equal(card.state, 'Quoted')
  assert.equal(card.cost, '2850')
  assert.ok(!job.done)
  decide(card)
  decide(card)
  assert.equal(job.cost, 150)
  assert.equal(job.status, 'Completed')
})
