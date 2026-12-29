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
