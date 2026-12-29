import test from 'node:test'
import assert from 'node:assert/strict'
import { demo } from '../src/seed.ts'
import { actors, mayReview, record, records } from '../src/enterprise/access.ts'
import { post, advance } from '../src/enterprise/workflow.ts'
import { features } from '../src/enterprise/registry.ts'
import { day, first, shift, stock, status, move, startRun, stats, get } from '../src/domain.ts'
const f = (k) => features.find((x) => x.key === k)
function fixture() {
  const d = demo(),
    list = actors(d),
    a = list[0],
    user = (role) => list.find((x) => x.role === role),
    s = user('Supervisor'),
    b = user('Storekeeper'),
    tech = user('Technician')
  const add = (key, values, actor = a) => post(d, f(key), values, actor)
  const next = (e, actor = a, reason = 'checked', values = {}) =>
    advance(d, f(e.kind), e.id, actor, reason, values)
  return { d, a, s, b, tech, user, add, next }
}

import {
  openSignals,
  reportURL,
  reportView,
  reportRoutes,
  safeCell,
} from '../src/enterprise/reporting.ts'
import { scoped, canAct } from '../src/enterprise/access.ts'
import { tr } from '../src/enterprise/lang.ts'
test('G12 one source closes exactly once even for identical flags on one vehicle', () => {
  const { d, a, add } = fixture()
  const create = () =>
    record(d, a, 'position', {
      vehicle: 'v0',
      project: 'p0',
      flags: 'Speed',
      timestamp: day() + 'T10:00',
    })
  const x = create(),
    y = create()
  const review = () =>
    add('event', { source: x.id, result: 'Confirmed', notes: 'test', action: 'Coach' })
  assert.equal(review().source, x.id)
  assert.ok(openSignals(d).some((e) => e.id === y.id) && !openSignals(d).some((e) => e.id === x.id))
  assert.throws(review, /Invalid Source/)
})
test('G35 restrict locations and attachment data in report and CSV projections', () => {
  const { d, a, add, user } = fixture()
  const x = record(d, a, 'position', {
    vehicle: 'v0',
    project: 'p0',
    flags: 'Speed',
    lat: '22',
    timestamp: day() + 'T10:00',
  })
  add('privacy', { audience: 'Supervisor', resource: 'Location', retention: '7', export: 'Deny' })
  const who = user('Analyst'),
    view = scoped(d, who)
  assert.ok(!openSignals(view).some((r) => r.id === x.id))
  assert.ok(!canAct(who, view, 'export'))
  assert.equal(safeCell('image=data:image/jpeg;base64,AABB'), '[attachment]')
})
test('G41 every legacy destination maps to a registered report with identical filters', () => {
  const { d } = fixture()
  for (const [path, key] of Object.entries(reportRoutes)) {
    assert.ok(f(key)?.analysis)
    assert.equal(
      reportURL(path, '?project=p0&date=' + day() + '&preview=super-admin'),
      '/fleetops/?project=p0&date=' + day() + '#reports/' + key,
    )
    const view = reportView(d, 'p0', day())
    assert.ok(view.runs.every((r) => r.project === 'p0' && day(r.start) === day()))
    assert.ok(f(key).analysis(view).length)
  }
})
test('G42 both field languages cover inspection, validation, end and correction', () => {
  const phrases = [
    'Shift inspection',
    'End run',
    'End reading must exceed the start reading.',
    'Correction notes',
    'Resubmit',
    'Low data · smaller photos',
  ]
  for (const lang of ['සිංහල', 'தமிழ்']) {
    Object.defineProperty(globalThis, 'localStorage', {
      value: { getItem: () => lang },
      configurable: true,
    })
    try {
      for (const p of phrases) assert.notEqual(tr(p), p)
    } finally {
      delete globalThis.localStorage
    }
  }
})
