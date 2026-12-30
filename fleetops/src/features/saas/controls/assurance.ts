import { spec, check, today, active, type State, type F } from './core.ts'
import { safety } from './operations.ts'
export function csv(text: string) {
  const [head, ...rows] = text
    .replace(/^\uFEFF/, '')
    .trim()
    .split(/\r?\n/)
  const columns = head.split(',').map((x) => x.trim())
  check(
    columns.length > 1 && columns.every(Boolean) && new Set(columns).size === columns.length,
    'Include distinct CSV headers. First column is the source key.',
  )
  check(rows.length > 0 && rows.length <= 500, 'Use 1–500 data rows.')
  const errors: string[] = [],
    seen = new Set<string>()
  rows.forEach((line, i) => {
    const cells = line.split(',').map((x) => x.trim()),
      key = cells[0]
    const reasons = []
    if (line.includes('"') || cells.length !== columns.length)
      reasons.push('use simple unquoted columns')
    if (!key) reasons.push('missing key')
    if (seen.has(key)) reasons.push('duplicate key')
    if (cells.some((x) => /^[=+@]/.test(x))) reasons.push('formula-like cell')
    if (reasons.length) errors.push('Row ' + (i + 2) + ': ' + reasons.join(', '))
    seen.add(key)
  })
  check(!errors.length, errors.join(' · '))
  return { columns, seen }
}
function scope(s: State, grant: string, method: string) {
  const x = s.one('M02.06', grant)
  active(s.c, x.owner)
  check(
    s.c.profile.integrations !== 'Revoked' &&
      x.expiry >= today() &&
      x.scopes
        .split(',')
        .map((k) => k.trim())
        .includes(method) &&
      !s.rows('M02.07').some((r) => r.service === grant && r.outcome === 'Revoke'),
    'Service grant is inactive or out of scope.',
  )
}
function event(v: F, s: State) {
  const old = s.rows('M33.05').find((x) => x.key === v.key)
  check(
    !old || (old.fingerprint === v.fingerprint && old.outcome !== 'Settled'),
    'Changed payload or already settled.',
  )
  check(
    old?.outcome === 'Unknown' ? v.operation === 'Enquiry' : v.operation === 'Attempt',
    'Enquire before replaying an uncertain outcome.',
  )
  return v.operation + ' · ' + v.outcome
}
export const assurance = {
  'M31.01': spec('risk likelihood:int impact:int tolerance:int rationale', (v) => {
    check(
      [+v.likelihood, +v.impact].every((n) => n >= 1 && n <= 5) && +v.tolerance <= 25,
      'Use the 1–5 risk scale with tolerance up to 25.',
    )
    const score = +v.impact * +v.likelihood
    return 'Risk ' + score + '/25 · ' + (score > +v.tolerance ? 'Escalate' : 'Within tolerance')
  }),
  'M31.02': spec('policy due:date evidence? decision:Accepted|Remediate|Escalate reason', (v) => {
    check(
      v.decision !== 'Accepted' || (v.evidence && v.due >= today()),
      'Incomplete or overdue evidence needs review.',
    )
    return v.decision + ' · ' + v.policy
  }),
  'M31.03': safety('M31.03', 'incidentCode'),
  'M31.04': spec(
    'finding owner:member result:Failed|Passed evidence',
    (v, s) => {
      const prev = s.rows('M31.04').find((x) => x.finding === v.finding)
      check(
        v.owner !== s.login && (!prev || (prev.owner === v.owner && prev.result === 'Failed')),
        'Independent retest of an open finding required.',
      )
      return v.result === 'Failed' ? 'Open · retest required' : 'Closure review'
    },
    (v, s) => check(v.owner !== s.login, 'Control owner cannot approve own closure.'),
  ),
  'M31.05': spec(
    'requestCode action:Export|Erase thirdParty:Excluded|Present retention:Clear|Hold decision',
    (v, s) => {
      check(
        v.thirdParty === 'Excluded' &&
          (v.action !== 'Erase' || (v.retention === 'Clear' && s.c.profile.retention !== 'Hold')),
        'Remove third-party data or respect retention.',
      )
      return v.action + ' reviewed · no automatic disclosure or deletion'
    },
  ),
  'M31.06': spec('fromDate:date untilDate:date evidenceCode', (v, s) => {
    check(v.fromDate <= v.untilDate, 'Invalid audit range.')
    const count = s.data.events.filter(
      (e) =>
        e.company === s.c.id &&
        e.at.slice(0, 10) >= v.fromDate &&
        e.at.slice(0, 10) <= v.untilDate &&
        !e.action.startsWith('M31.06'),
    ).length
    return count + ' company events · read-only local register'
  }),
  'M31.07': spec(
    'exercise targetMinutes:int actualMinutes:int allowedLossMinutes:int lostMinutes:int isolation:Passed|Failed evidence',
    (v) =>
      'Recovery time ' +
      (+v.actualMinutes <= +v.targetMinutes ? 'pass' : 'fail') +
      ' · loss ' +
      (+v.lostMinutes <= +v.allowedLossMinutes ? 'pass' : 'fail') +
      ' · isolation ' +
      v.isolation,
  ),
  'M33.01': spec('grant:M02.06 companyCode method:GET|POST|PUT|DELETE client', (v, s) => {
    check(s.c.code.toUpperCase() === v.companyCode.toUpperCase(), 'Company context mismatch.')
    scope(s, v.grant, v.method)
    return v.client + ' · ' + v.method + ' permitted'
  }),
  'M33.02': spec(
    'clientGrant:M33.01 eventId destination:Local_test|Approved_queue outcome:Failed|Delivered',
    (v, s) => {
      const grant = s.one('M33.01', v.clientGrant)
      scope(s, grant.grant, 'POST')
      check(
        grant.method === 'POST' &&
          !s
            .rows('M33.02')
            .some(
              (x) =>
                x.eventId === v.eventId &&
                (x.outcome === 'Delivered' ||
                  x.destination !== v.destination ||
                  x.clientGrant !== v.clientGrant),
            ),
        'Webhook blocked or already delivered.',
      )
      return v.eventId + ' · ' + v.outcome + ' · no external delivery'
    },
  ),
  'M33.03': spec('source keyColumn csv:lines', (v, s) => {
    const { columns, seen } = csv(v.csv)
    check(columns[0] === v.keyColumn, 'Map the first column to the source key.')
    for (const old of s.rows('M33.03').filter((x) => x.source === v.source))
      for (const key of csv(old.csv).seen) check(!seen.has(key), 'Already imported key ' + key)
    return seen.size + ' staged rows · ' + columns.join(' / ')
  }),
  'M33.04': spec('adapter:Clock|Bank sourceKey cursor:int result:Committed|Failed', (v, s) => {
    const done = s.rows('M33.04').filter((x) => x.adapter === v.adapter && x.result === 'Committed')
    check(
      !done.some((x) => x.sourceKey === v.sourceKey || +x.cursor >= +v.cursor),
      'Repeated movement or stale cursor.',
    )
    return v.result === 'Committed' ? 'Cursor ' + v.cursor : 'Retain cursor ' + (done[0]?.cursor || 0)
  }),
  'M33.05': spec('key fingerprint operation:Attempt|Enquiry outcome:Settled|Failed|Unknown', event),
  'M33.06': spec('sourceRef eventKey outcome:Queued|Delivered', (v, s) => {
    const source = s.c.items.find(
      (x) =>
        x.kind === 'Control' &&
        x.code !== 'M33.06' &&
        x.status === 'Approved' &&
        x.code + '/' + x.ref === v.sourceRef,
    )
    check(source, 'Use an approved source in this company.')
    const old = s.rows('M33.06').find((x) => x.eventKey === v.eventKey || x.sourceRef === v.sourceRef)
    check(
      v.outcome === 'Queued'
        ? !old
        : old?.outcome === 'Queued' && old.eventKey === v.eventKey && old.sourceRef === v.sourceRef,
      'Already queued, consumed or changed event.',
    )
    return v.eventKey + ' · ' + v.outcome
  }),
  'M33.07': spec(
    'interfaceName previous version consumer transition:Pending|Reviewed changeNotes',
    (v, s) => {
      check(v.previous !== v.version, 'Specify a new version.')
      const last = s
        .rows('M33.07')
        .find(
          (x) =>
            x.interfaceName === v.interfaceName &&
            x.consumer === v.consumer &&
            x.transition === 'Reviewed',
        )
      check(!last || last.version === v.previous, 'Use current consumer version.')
      return 'Active for ' + v.consumer + ' · ' + (v.transition === 'Reviewed' ? v.version : v.previous)
    },
  ),
}
