import test from 'node:test'
import assert from 'node:assert/strict'
import { demo } from '../src/seed.ts'
import { day, stats } from '../src/domain.ts'
import { actors } from '../src/enterprise/access.ts'
import { post, advance } from '../src/enterprise/workflow.ts'
import { features } from '../src/enterprise/registry.ts'
const f = (k) => features.find((x) => x.key === k)
test('Tank transfer conserves inventory and records loss', () => {
  const d = demo(),
    a = actors(d)[0],
    add = (name) =>
      post(
        d,
        f('tank'),
        { name, grade: 'Diesel', capacity: '500', price: '300', project: 'p0', level: '200' },
        a,
      )
  const x = add('A'),
    y = add('B'),
    t = post(d, f('tankMove'), { tank: x.id, target: y.id, sent: '50' }, a)
  assert.equal(+x.level, 150)
  advance(
    d,
    f('tankMove'),
    t.id,
    actors(d).find((a) => a.role === 'Storekeeper'),
    'dip',
    { received: '48' },
  )
  assert.equal(+y.level, 248)
  assert.equal(+t.loss, 2)
})
test('Voucher reduces hire only once and reversal restores prior results', () => {
  const d = demo(),
    a = actors(d)[0],
    r = d.runs.find((x) => x.owner),
    s = stats(d)
  const v = post(
    d,
    f('voucher'),
    {
      run: r.id,
      ref: 'R',
      payer: 'Station',
      receipt: 'data:image/jpeg;base64,/9j/2Q==',
      station: 'P',
      grade: 'Diesel',
      litres: '30',
      price: '300',
      meter: '100',
      full: 'Yes',
      capacity: '100',
    },
    a,
  )
  assert.equal(stats(d).deduction - s.deduction, 9000)
  post(d, f('reverse'), { voucher: v.id, reason: 'error' }, a)
  assert.deepEqual(stats(d), s)
})
test('Conflicting booking rejected', () => {
  const d = demo(),
    a = actors(d)[0],
    p = { vehicle: 'v1', driver: 'd3', task: 'site', start: day() + 'T08:00', end: day() + 'T10:00' }
  post(d, f('booking'), p, a)
  assert.throws(() => post(d, f('booking'), p, a), /Overlapping/)
})
