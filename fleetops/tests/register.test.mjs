import test from 'node:test'
import assert from 'node:assert/strict'
import { demo } from '../src/seed.ts'
import { stats, day, round } from '../src/domain.ts'
import { features, areas } from '../src/enterprise/registry.ts'
import { directory } from '../src/enterprise/directory.ts'
import { contractChecks, trace } from '../src/enterprise/integration.ts'
test('128 audit identifiers each link to a registered destination', () => {
  assert.equal(directory.length, 128)
  directory.forEach(([id, title, route], i) => {
    assert.equal(id, 'A' + String(i + 1).padStart(3, '0'))
    assert.ok(title)
    const [area, arg] = route.split('/')
    if (areas[area])
      assert.ok(
        features.some((f) => f.area === area && (!arg || arg === f.key)),
        route,
      )
    else
      assert.ok(['vehicles', 'settings', 'access', 'approvals', 'runs', 'boards'].includes(area), route)
  })
})
test('Dashboard drilldown exactly reproduces operating costs and charges', () => {
  const d = demo(),
    m = day().slice(0, 7)
  for (const site of ['', ...d.projects.map((p) => p.id)]) {
    const s = stats(d, { from: m + '-01', until: m + '-31', project: site })
    const r = trace(d, m, site, '')
    assert.equal(round(r.reduce((n, x) => n + x.income, 0)), s.revenue)
    assert.equal(round(r.reduce((n, x) => n + x.cost, 0)), s.cost)
  }
  assert.ok(contractChecks(d).every(([, v]) => v === 'Pass' || v === 'Deferred'))
})
