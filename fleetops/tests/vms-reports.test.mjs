import { test } from 'node:test'
import assert from 'node:assert/strict'
import { insuranceStatus, insuranceTotals } from '../../src/pages/vehicle_reports/reportValues.js'

test('insurance classifications and renewal counts agree at the date boundaries', () => {
  const rows = [
    ['Active', -1], ['Valid', 0], ['active', 30], ['Active', 31], ['active', null],
    ['Cancelled', -1], [null, null], ['pending', ''], ['Expired', 5],
  ].map(([insuranceStatus, daysRemaining]) => ({insuranceStatus, daysRemaining}))
  assert.deepEqual(rows.map(insuranceStatus), [
    'Expired','Valid','Valid','Valid','Valid','Suspended','Unknown','Unknown','Expired',
  ])
  assert.deepEqual(insuranceTotals(rows), {total:9,valid:4,expired:2,expiringSoon:2})
})

import { escapeText, reportCsv } from '../../src/pages/vehicle_reports/reportOutput.js'

test('report output preserves CSV delimiters, zero and Unicode and treats untrusted fields as text', () => {
  assert.equal(reportCsv(['Name', 'Value'], [['ශ්‍රී, "A"\nB', 0], ['  =1+2', -5]]),
    '\uFEFF"Name","Value"\r\n"ශ්‍රී, ""A""\nB","0"\r\n"\'  =1+2","-5"')
  for (const value of ['+1','-1','@name','\t=2']) assert.ok(reportCsv([],[[value]]).includes('"' + "'" + value))
  assert.equal(escapeText('<b>&</b>'), '&lt;b&gt;&amp;&lt;/b&gt;')
})

import { matchingCompany, matchesScope, readReportRows, summaryRows } from '../../src/pages/vehicle_reports/reportRows.js'

test('company code must be unique and explicit conflicts cannot enter document reports', () => {
  const company = { company_id: 'c1', company_code: ' Alpha ' }
  const duplicate = { companyId: 'c2', companyCode: 'ALPHA' }
  assert.equal(matchingCompany([company], '', 'alpha'), company)
  assert.equal(matchingCompany([company, duplicate], '', 'alpha'), undefined)
  assert.equal(matchingCompany([company, duplicate], 'c2', ''), duplicate)
  assert.equal(matchesScope(company, 'c1', 'alpha'), true)
  assert.equal(matchesScope(duplicate, 'c1', 'alpha'), false)
  assert.equal(matchesScope({companyId:'c1',company_code:'beta'}, 'c1', 'alpha'), false)
  assert.equal(matchesScope({companyCode:'alpha'}, 'c1', ''), false)
  assert.equal(matchesScope({policyNumber:'legacy'}, 'c1', 'alpha'), true)
})

test('report paging preserves company and detects incomplete, repeated or malformed pages', async () => {
  const pages = [{number:0, totalPages:3, content:[{n:1}]}, {number:1, items:[{n:2}]}, {number:2, data:[{n:3}]}]
  const calls = []
  const list = async (_, params) => { calls.push(params); return pages[params.page ?? 0] }
  assert.deepEqual(await readReportRows(list, 'test', 'c1'), {partial:false, rows:[{n:1},{n:2},{n:3}]})
  assert.deepEqual(calls, [{companyId:'c1'},{companyId:'c1',page:1},{companyId:'c1',page:2}])
  assert.deepEqual(await readReportRows(() => pages[0], 'test', 'c1'), {partial:true,rows:[{n:1}]})
  assert.equal((await readReportRows(() => ({items:[],last:false}), 'test', 'c1')).partial, true)
  await assert.rejects(readReportRows(() => ({content:[null]}), 'test', 'c1'), /Invalid report row/)
  await assert.rejects(readReportRows(() => ({}), 'test', 'c1'), /Invalid list/)
})

test('summary totals exclude other companies and cannot silently use one page', () => {
  const content = [{companyId:'c1'}, {company_id:'c2'}]
  assert.deepEqual(summaryRows({content}, 'c1', 'alpha'), [content[0]])
  assert.throws(() => summaryRows({content,totalElements:3},'c1'), /Incomplete/)
  assert.throws(() => summaryRows({content,number:1,last:true},'c1'), /Incomplete/)
})
