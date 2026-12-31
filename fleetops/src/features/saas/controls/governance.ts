import { identity, spec, check, active, today, money, noCycle } from './core.ts'
import { modules } from '../model.ts'
export const governance = {
  'M01.01': spec('stage:Registration|Owner|Storage|Ready evidence', (v, s) => {
    const list = ['Registration', 'Owner', 'Storage', 'Ready']
    check(list[s.rows('M01.01').length] === v.stage, 'Resume at the first incomplete checkpoint.')
    if (v.stage === 'Registration') check(s.c.profile.registration, 'Add registration first.')
    if (v.stage === 'Owner') check(s.c.owners[0]?.verified === 'Verified', 'Verify owner first.')
    if (v.stage === 'Ready') check(s.c.status !== 'Draft', 'Finish provisioning first.')
    return v.stage + ' verified'
  }),
  'M01.02': spec('module:' + Object.keys(modules).join('|') + ' start:date end:date', (v, s) => {
    check(
      !s.rows('M01.02').some((x) => x.module === v.module && x.start <= v.end && v.start <= x.end),
      'Overlapping entitlement.',
    )
    return v.module + ' · ' + v.start + ' through ' + v.end + ' · history retained'
  }),
  'M01.03': spec(
    'ticket operation:Read|Revoke',
    (v, s) => {
      const t = s.c.items.find((x) => x.kind === 'Ticket' && x.id === v.ticket)
      check(t?.status === 'Granted' && +t.expires > Date.now(), 'Ticket missing or expired.')
      return v.operation + ' · ' + v.ticket
    },
    (v, s) => {
      if (v.operation === 'Revoke') s.c.items.find((x) => x.id === v.ticket)!.status = 'Revoked'
    },
  ),
  'M01.04': spec(
    'operation:Suspend|Exit retention:Hold|Clear reason',
    (v) =>
      v.operation +
      ' · integrations revoked · ' +
      (v.retention === 'Hold' ? 'preservation required' : 'no automatic deletion'),
    (v, { c }) => {
      c.status = v.operation === 'Suspend' ? 'Suspended' : 'Archived'
      c.members.forEach((x) => x.epoch++)
      c.profile.integrations = 'Revoked'
      c.profile.retention = v.retention
    },
  ),
  'M01.05': spec(
    'version operation:Release|Rollback previous? consent',
    (v, s) => {
      check(s.login === 'platform', 'Provider must prepare a release for company consent.')
      if (v.operation === 'Rollback')
        check(
          s.rows('M01.05').some((x) => x.version === v.previous),
          'Unknown rollback target.',
        )
      return 'Configuration ' + (v.operation === 'Rollback' ? v.previous : v.version)
    },
    (v, { c }) => {
      c.profile.configVersion = v.operation === 'Rollback' ? v.previous : v.version
    },
  ),
  'M02.01': spec('member:member issuer trustedIssuer', (v) => {
    check(v.issuer === v.trustedIssuer, 'Issuer mismatch.')
    return 'Issuer matched · no credential stored'
  }),
  'M02.02': spec(
    'member:member action:Assign|Remove branch?',
    (v, s) => {
      check(v.member !== s.login, 'Cannot change own membership.')
      if (v.action === 'Assign')
        check(
          s.c.units.some((u) => u.id === v.branch && u.type === 'Branch'),
          'Choose a branch in this company.',
        )
      return v.action + ' · ' + v.member
    },
    (v, { c }) => {
      const m = active(c, v.member)
      if (v.action === 'Remove') {
        m.active = false
        m.epoch++
        c.items
          .filter((x) => x.by === m.login && x.status === 'Queued')
          .forEach((x) => (x.status = 'Revoked'))
      } else Object.assign(m, { branch: v.branch })
    },
  ),
  'M02.03': spec(
    'role resource fields restriction',
    (v) => {
      check(
        ![v.resource, v.fields].some((x) => x.includes('*')) &&
          !v.fields.split(',').some((x) => v.restriction.split(',').includes(x.trim())),
        'Restricted fields or wildcard.',
      )
      return 'Review all assignees · ' + v.role
    },
    (v, s) => s.c.members.filter((x) => x.role === v.role).forEach((x) => x.epoch++),
  ),
  'M02.04': spec('account member:member duty:Maker|Releaser', (v, s) => {
    v.account = identity(v.account)
    check(
      !s
        .rows('M02.04')
        .some(
          (x) =>
            identity(x.account) === identity(v.account) && x.member === v.member && x.duty !== v.duty,
        ),
      'Conflicting duties for this account.',
    )
    return v.duty + ' · ' + v.account
  }),
  'M02.05': spec(
    'member:member device reason',
    (v) => 'Revoke sessions · ' + v.member,
    (v, s) => {
      active(s.c, v.member).epoch++
    },
  ),
  'M02.06': spec('owner:member service scopes expiry:date', (v, s) => {
    check(
      v.expiry >= today() &&
        !v.scopes.includes('*') &&
        !s.rows('M02.06').some((x) => x.service === v.service && x.expiry >= today()),
      'Expired or duplicate grant. Use explicit scopes.',
    )
    return 'Metadata only · ' + v.service
  }),
  'M02.07': spec(
    'assignment?:M02.04 service?:M02.06 due:date outcome:Keep|Revoke|Unanswered rationale',
    (v) => {
      check(!!v.assignment !== !!v.service, 'Choose exactly one grant.')
      return v.outcome === 'Unanswered' && v.due <= today() ? 'Escalated' : v.outcome
    },
  ),
  'M04.01': spec('process lower:amount upper:amount reviewer:member', (v, s) => {
    check(
      money(v.lower) < money(v.upper) &&
        !s
          .rows('M04.01')
          .some((x) => x.process === v.process && +x.lower < +v.upper && +v.lower < +x.upper),
      'Overlapping or empty approval range.',
    )
    return v.process + ' · [' + v.lower + ', ' + v.upper + ')'
  }),
  'M04.02': spec(
    'process amount:amount evidence',
    (v, s) => {
      const route = s
        .rows('M04.01')
        .find((x) => x.process === v.process && +x.lower <= +v.amount && +v.amount < +x.upper)
      check(route && route.reviewer !== s.login, 'Hold · independent route not found.')
      const m = active(s.c, route.reviewer)
      check(!m.limit || m.limit >= +v.amount, 'Approval ceiling exceeded.')
      return 'Assigned to ' + m.login
    },
    (v, s) => {
      check(
        s
          .rows('M04.01')
          .some(
            (x) =>
              x.process === v.process &&
              +x.lower <= +v.amount &&
              +v.amount < +x.upper &&
              x.reviewer === s.login,
          ),
        'Wrong reviewer.',
      )
    },
  ),
  'M04.03': spec('principal:member deputy:member ceiling:amount start:date end:date', (v, s) => {
    noCycle(
      s.rows('M04.03').filter((x) => x.end >= v.start && x.start <= v.end),
      'principal',
      'deputy',
      v.principal,
      v.deputy,
    )
    const limit = active(s.c, v.principal).limit
    check(+v.ceiling > 0 && (!limit || +v.ceiling <= limit), 'Invalid delegated limit.')
    return v.deputy + ' through ' + v.end
  }),
  'M04.04': spec('task due:date contact:member', (v, s) => {
    check(
      s.c.items.some((x) => x.kind === 'Request' && x.id === v.task && x.status === 'Pending') &&
        v.due <= today(),
      'Task complete, missing or not yet due.',
    )
    return 'Escalated · no approval'
  }),
  'M04.05': spec('task substitute:member expiry:date reason', (v, s) => {
    const t = s.c.items.find((x) => x.id === v.task && x.kind === 'Request' && x.status === 'Pending')
    check(t && t.by !== v.substitute && v.expiry >= today(), 'Invalid substitute or closed request.')
    const first = t.steps.split(',')[0]
    check(
      first && (!v.forReviewer || first === v.forReviewer) && !t.steps.split(',').includes(v.substitute),
      'Review step changed or substitute is already assigned.',
    )
    v.forReviewer = first
    return 'Substitute review · ' + v.substitute + ' for ' + first
  }),
}
