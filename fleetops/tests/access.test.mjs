import test from 'node:test'
import assert from 'node:assert/strict'
import { demo } from '../src/seed.ts'
import { actors, can, allowed, scoped, track, setup } from '../src/enterprise/access.ts'
test('RBAC and ABAC deny cross-project, cross-company and foreign owner data', () => {
  const db = demo(),
    list = actors(db),
    owner = list.find((x) => x.role === 'Owner'),
    supervisor = { ...list.find((x) => x.role === 'Supervisor'), project: 'p0' }
  assert.ok(!can(owner, db, 'approvals') && can(supervisor, db, 'approvals'))
  assert.ok(
    !allowed(supervisor, { project: 'p1' }) &&
      !allowed(supervisor, { company: 'Another', project: 'p0' }),
  )
  assert.ok(scoped(db, owner).vehicles.every((x) => x.owner === owner.person))
  assert.ok(scoped(db, supervisor).runs.every((x) => x.project === 'p0'))
  setup(db).grants.Supervisor = []
  assert.ok(!can(supervisor, db, 'approvals'))
})
test('Audit captures before and after and rejects self approval', () => {
  const db = demo(),
    a = actors(db)[0],
    d = structuredClone(db)
  d.vehicles[0].meter += 1
  track(db, d, a, 'Change')
  assert.equal(d.office.log.length, 1)
  assert.notEqual(d.office.log[0].before, d.office.log[0].after)
  Object.assign(d.runs[0], { state: 'Approved', maker: a.id })
  assert.throws(() => track(db, d, a, 'Approve'), /independent/)
})
import {
  administrator,
  roleName,
  dashboardRoutes,
  categories,
  searchAdmin,
} from '../src/enterprise/admin.ts'
import { features } from '../src/enterprise/registry.ts'
import { boardsFor } from '../src/enterprise/boards.ts'
import { directory } from '../src/enterprise/directory.ts'
test('Super Admin reuses the unrestricted identity and can see every board, module and requirement', () => {
  const db = demo(),
    list = actors(db)
  const admin = administrator(list)
  assert.equal(admin.id, 'Administrator')
  assert.equal(roleName(admin), 'Super Admin')
  assert.equal(scoped(db, admin), db)
  assert.equal(dashboardRoutes.length, 12)
  assert.deepEqual(
    boardsFor(admin),
    dashboardRoutes.map((x) => x.name),
  )
  assert.equal(features.length, 116)
  const modules = categories.flatMap((c) => c.items)
  assert.ok(modules.every((m) => can(admin, db, m.key) && m.title))
  assert.deepEqual(new Set(modules.flatMap((m) => m.flows)), new Set(features))
  for (const [id, , route] of directory) {
    assert.equal(searchAdmin(id)[0].path, route)
    assert.ok(can(admin, db, route.split('/')[0]))
  }
  assert.equal(administrator(list.filter((x) => x.role !== 'Administrator')), undefined)
  assert.ok(list.filter((x) => x.role !== 'Administrator').every((x) => !can(x, db, 'overview')))
})
import { changes } from '../src/enterprise/p1.ts'
test('The detailed P1 index has 31 unique IDs with reachable routes across six phases', () => {
  assert.equal(new Set(changes.map((c) => c.group)).size, 31)
  assert.equal(new Set(changes.map((c) => c.phase)).size, 6)
  for (const c of changes) {
    assert.equal(searchAdmin(c.group)[0].path, c.path)
    const [area, key] = c.path.split('/')
    if (key)
      assert.ok(
        features.some((f) => f.area === area && f.key === key),
        c.group,
      )
    else assert.ok(categories.flatMap((c) => c.items).some((m) => m.key === area))
  }
})

import { moduleGroups, homeOf, visiblePages, workspaces } from '../src/enterprise/admin.ts'
test('Each workflow has one module and scoped tabs never expand grants', () => {
  const flows = moduleGroups.flatMap((c) => c.items.flatMap((x) => x.flows))
  assert.equal(flows.length, features.length)
  assert.deepEqual(new Set(flows), new Set(features))
  const db = demo()
  for (const actor of actors(db)) {
    for (const [home, w] of Object.entries(workspaces)) {
      const tabs = visiblePages(home, (k) => can(actor, db, k))
      for (const key of Object.keys(w.pages)) {
        assert.equal(homeOf(key), home)
        assert.equal(tabs.includes(key), can(actor, db, key))
      }
    }
  }
  assert.deepEqual(
    visiblePages('inventory', (x) => x === 'transfers'),
    ['transfers'],
  )
  for (const query of ['fuel', 'tank', 'transfer', 'project', 'owner', 'supplier']) {
    const paths = searchAdmin(query).map((x) => x.path)
    assert.equal(paths.length, new Set(paths).size)
  }
})
