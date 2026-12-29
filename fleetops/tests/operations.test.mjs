import { prepare } from '../src/enterprise/plants.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { QRCodeSVG } from 'qrcode.react'
import jsQR from 'jsqr'
import { demo, empty } from '../src/seed.ts'
import {
  at,
  day,
  first,
  shift,
  round,
  qrText,
  resolveCode,
  startRun,
  endRun,
  review,
  eligible,
  resubmit,
  status,
  allocate,
  amount,
  stats,
  move,
  stock,
  beginJob,
  finishJob,
  fuelEntry,
  setCapacity,
  meteredHours,
} from '../src/domain.ts'
const today = '2026-12-29',
  start = at(today, 6),
  end = at(today, 12),
  next = at('2026-12-30', 0)
function setup() {
  const d = empty()
  d.projects = [
    { id: 'P', name: 'Site', cap: 500, level: 100 },
    { id: 'Q', name: 'Other', cap: 500, level: 300 },
  ]
  d.drivers = [{ id: 'D' }, { id: 'E' }]
  d.owners = [{ id: 'Owner' }]
  d.vehicles = [
    {
      id: 'A',
      plate: 'ABC-1234',
      unit: 'KM',
      project: 'P',
      meter: 100,
      owner: 'Owner',
      charge: 250,
      hire: 150,
    },
    { id: 'B', plate: 'HR-02', unit: 'HR', meter: 20, project: 'P', owner: '', hire: 0, charge: 4000 },
  ]
  d.parts = [{ id: 'filter', price: 100 }]
  d.stores = [{ id: 'S' }, { id: 'T' }]
  prepare(d)
  d.jobs = [{ id: 'j', vehicle: 'A', project: 'P', status: 'Scheduled' }]
  return d
}
function closed() {
  const d = setup()
  startRun(d, 'A', 'D', 100, '', start)
  endRun(d, 'A', 'D', 200, '', end)
  return d
}
test('Colombo day and month boundaries', () => {
  assert.equal(day('2026-12-31T18:29:59Z'), '2026-12-31')
  assert.equal(day('2026-12-31T18:30:00Z'), '2027-01-01')
  assert.equal(first('2026-12-31', 1), '2027-01-01')
  assert.equal(shift('2028-03-01', -1), '2028-02-29')
})
test('both QR types decode from the rendered module pattern', () => {
  for (const [type, id] of [
    ['vehicle', 'A'],
    ['driver', 'D'],
  ]) {
    const value = qrText(type, id)
    const svg = renderToStaticMarkup(createElement(QRCodeSVG, { value, level: 'M', marginSize: 4 }))
    const size = Number(svg.match(/viewBox="0 0 (\d+)/)[1]) * 8
    const px = new Uint8ClampedArray(size * size * 4).fill(255)
    const path = svg.split('fill="#000000" d="')[1].split('"')[0]
    for (const [, x, y, w] of path.matchAll(/M(\d+)[ ,](\d+)\s*h(\d+)v1/g)) {
      for (let r = Number(y) * 8; r < (Number(y) + 1) * 8; r++)
        for (let c = Number(x) * 8; c < (Number(x) + Number(w)) * 8; c++) {
          const offset = (size * r + c) * 4
          px.fill(0, offset, offset + 3)
        }
    }
    assert.equal(jsQR(px, size, size)?.data, value)
  }
})
test('scan driver, then scan driver or plate again to find the same running vehicle', () => {
  const d = setup(),
    code = qrText('driver', 'D')
  assert.equal(resolveCode(d, code).vehicle, '')
  startRun(d, 'A', 'D', 100, '', start)
  for (const x of [code, 'abc-1234', qrText('vehicle', 'A')])
    assert.deepEqual(resolveCode(d, x), { driver: 'D', vehicle: 'A' })
  assert.throws(() => resolveCode(d, 'other'))
})
test('reject meter regression, double booking, mid-run allocation, wrong driver and repeat close', () => {
  const d = setup()
  assert.throws(() => startRun(d, 'A', 'D', 99, '', start))
  startRun(d, 'A', 'D', 100, '', start)
  assert.throws(() => startRun(d, 'A', 'E', 100, '', start))
  assert.throws(() => startRun(d, 'B', 'D', 20, '', start))
  assert.throws(() => allocate(d, 'A', 'Q'))
  assert.throws(() => endRun(d, 'A', 'E', 105, '', end))
  assert.throws(() => endRun(d, 'A', 'D', 99, '', end))
  endRun(d, 'A', 'D', 110.08, '', end)
  assert.equal(amount(d.runs[0]), 10.08)
  assert.throws(() => endRun(d, 'A', 'D', 120, '', end))
})
test('elapsed hours and hour meter remain distinct from distance', () => {
  const d = setup()
  startRun(d, 'B', 'D', 20, '', start)
  assert.equal(meteredHours(d.runs[0], end), 6)
  endRun(d, 'B', 'D', 25.5, '', end)
  review(d, d.runs[0].id, 'Approved', '', next)
  assert.equal(stats(d).km, 0)
  assert.equal(stats(d).hr, 5.5)
  assert.equal(stats(d).revenue, 22000)
})
test('same-day approval blocked, next-day once only, rate and project snapshotted', () => {
  const d = closed(),
    r = d.runs[0]
  assert.equal(stats(d).gross, 0)
  assert.equal(stats(d).revenue, 0)
  assert.throws(() => review(d, r.id, 'Approved', '', end))
  allocate(d, 'A', 'Q')
  d.vehicles[0].hire = 999
  review(d, r.id, 'Approved', '', next)
  assert.throws(() => review(d, r.id, 'Approved', '', next))
  assert.equal(stats(d, { project: 'P' }).gross, 15000)
  assert.equal(stats(d, { project: 'Q' }).gross, 0)
  assert.equal(stats(d, { from: '2026-12-30' }).gross, 0)
  assert.equal(stats(d, { vehicle: 'A' }).revenue, 25000)
})
test('overnight run eligible only after its closing day', () => {
  const d = setup()
  startRun(d, 'A', 'D', 100, '', start)
  endRun(d, 'A', 'D', 190, '', next)
  assert.equal(eligible(d.runs[0], '2026-12-30'), false)
  assert.equal(eligible(d.runs[0], '2026-12-31'), true)
})
test('return reason, corrected meter and resubmission', () => {
  const d = closed(),
    r = d.runs[0]
  assert.throws(() => review(d, r.id, 'Returned', '', next))
  review(d, r.id, 'Returned', 'Check', next)
  resubmit(d, r.id, 199, 'Fixed')
  assert.equal(d.vehicles[0].meter, 199)
  review(d, r.id, 'Approved', '', next)
  assert.equal(stats(d).km, 99)
})
test('historical correction cannot overlap next meter reading', () => {
  const d = closed(),
    r = d.runs[0]
  startRun(d, 'A', 'D', 200, '', next)
  review(d, r.id, 'Returned', 'Check', next)
  assert.throws(() => resubmit(d, r.id, 250, 'Wrong'))
  resubmit(d, r.id, 195, 'Rechecked')
  assert.equal(d.vehicles[0].meter, 200)
})
test('tank bounds, allocation check, refill does not book a cost', () => {
  const d = setup()
  assert.throws(() => setCapacity(d.projects[0], 90))
  assert.throws(() => fuelEntry(d, 'P', '', 'Refill', 401, 300))
  assert.throws(() => fuelEntry(d, 'P', 'A', 'Tank', 101, 300))
  assert.throws(() => fuelEntry(d, 'Q', 'A', 'Tank', 25, 300))
  fuelEntry(d, 'P', '', 'Refill', 400, 300)
  assert.equal(stats(d).fuel, 0)
  assert.equal(d.projects[0].level, 500)
  assert.equal(d.projects[1].level, 300)
  assert.throws(() => fuelEntry(d, 'P', 'B', 'Owner', 1, 300))
})
test('company-paid fuel deducted exactly once, owner-paid fuel unaffected', () => {
  const d = closed()
  review(d, d.runs[0].id, 'Approved', '', next)
  fuelEntry(d, 'P', 'A', 'Tank', 10, 300, today)
  fuelEntry(d, 'P', 'A', 'Station', 5, 300, today)
  fuelEntry(d, 'P', 'A', 'Owner', 9, 300, today)
  const s = stats(d, { owner: 'Owner' })
  assert.equal(s.deduction, 4500)
  assert.equal(s.payable, 10500)
  assert.equal(s.fuel, 4500)
  assert.equal(s.litres, 24)
  assert.equal(d.projects[0].level, 90)
  assert.equal(stats(d).cost, 15000)
  assert.equal(stats(d).profit, 10000)
  assert.equal(stats(d).roi, 66.67)
})
test('company vehicle charges fuel, negative hire is visible as balance due', () => {
  const d = setup()
  fuelEntry(d, 'P', 'A', 'Tank', 8, 300)
  fuelEntry(d, 'P', 'B', 'Tank', 20, 300)
  assert.equal(stats(d).payable, -2400)
  assert.equal(stats(d).cost, 6000)
  assert.equal(stats(d, { vehicle: 'B' }).deduction, 0)
})
test('receive, transfer, issue and reject overdraw or identical destination', () => {
  const d = setup()
  move(d, 'filter', 'S', 'Receive', 6)
  move(d, 'filter', 'S', 'Transfer', 4, 'T')
  assert.equal(stock(d, 'filter', 'S'), 2)
  assert.equal(stock(d, 'filter', 'T'), 4)
  assert.throws(() => move(d, 'filter', 'S', 'Transfer', 2, 'S'))
  assert.throws(() => move(d, 'filter', 'S', 'Issue', 3, '', 'A'))
  move(d, 'filter', 'T', 'Issue', 2, '', 'A')
  assert.equal(stock(d, 'filter', 'T'), 2)
  assert.equal(stats(d).parts, 200)
})
test('service locks running and completion records costs once', () => {
  const d = setup()
  beginJob(d, 'j')
  assert.equal(status(d, d.vehicles[0]), 'Maintenance')
  assert.throws(() => startRun(d, 'A', 'E', 100, ''))
  finishJob(d, 'j', 2500)
  assert.equal(stats(d).service, 2500)
  assert.throws(() => finishJob(d, 'j', 2500))
  assert.equal(status(d, d.vehicles[0]), 'Available')
})
test('seed data, tank balances and vehicle totals reconcile', () => {
  const d = demo()
  assert.equal(d.vehicles.length, 24)
  assert.equal(d.runs.filter((x) => eligible(x)).length, 5)
  for (const p of d.projects)
    assert.equal(
      p.level,
      d.fuel
        .filter((x) => x.project === p.id)
        .reduce((n, f) => n + (f.source === 'Tank' ? -f.qty : f.source === 'Refill' ? f.qty : 0), 0),
    )
  const summary = stats(d)
  for (const key of ['revenue', 'gross', 'deduction', 'profit', 'cost', 'km', 'hr']) {
    assert.equal(
      round(d.vehicles.reduce((n, v) => n + stats(d, { vehicle: v.id })[key], 0)),
      summary[key],
    )
  }
})
