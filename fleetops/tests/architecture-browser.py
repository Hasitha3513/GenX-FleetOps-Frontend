"""Report controls preserve source data. Record actual scripts loaded at startup."""
import os, re, json
from playwright.sync_api import sync_playwright,expect
base=os.getenv('FLEET_URL','http://127.0.0.1:5173/fleetops/')
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    context=b.new_context(viewport={'width':390,'height':900})
    p=context.new_page()
    p.set_default_timeout(8000)
    p.goto(base+'?preview=super-admin')
    p.locator('.adminHero').wait_for()
    print('Super Admin JS bytes',p.evaluate("performance.getEntriesByType('resource').filter(x=>x.name.endsWith('.js')).reduce((s,x)=>s+x.decodedBodySize,0)"))
    p.goto(base+'#reports/summary')
    report=p.locator('.report').filter(has=p.locator('.reportOptions')).first
    report.locator('summary').click()
    count=report.locator('th').count()
    report.locator('select').first.select_option(index=1)
    report.get_by_role('button',name='Ascending').click()
    report.locator('input[type=checkbox]').last.uncheck()
    expect(report.locator('th')).to_have_count(count-1)
    assert p.evaluate("document.documentElement.scrollWidth")<=391
    print('PASS · report sort and column visibility at 390px')
    p.evaluate("sessionStorage.setItem('board-month','bad')")
    p.goto(base+'#boards/CEO')
    expect(p.get_by_label('Dashboard month')).to_have_value(re.compile(r'^[0-9]{4}-[0-9]{2}$'))
    p.goto(base+'#settings')
    upload=p.get_by_label('CSV or backup')
    upload.set_input_files({'name':'large.csv','mimeType':'text/csv','buffer':b'x'*1000001})
    expect(p.get_by_role('alert')).to_contain_text('1 MB')
    original=p.evaluate("localStorage.getItem('fleetops.lk.v1')")
    backup=json.loads(original)
    backup.pop('transfers',None)
    upload.set_input_files({'name':'old.json','mimeType':'application/json','buffer':json.dumps(backup).encode()})
    p.get_by_label('Confirm restore').fill('RESTORE')
    assert p.evaluate("localStorage.getItem('fleetops.lk.v1')")==original
    other=p.context.new_page()
    other.goto(base+'#settings')
    other.get_by_label('CSV or backup').wait_for()
    other.evaluate("""() => {
        const updated = JSON.parse(localStorage.getItem('fleetops.lk.v1'))
        updated.manager = 'Updated in another tab'
        localStorage.setItem('fleetops.lk.v1', JSON.stringify(updated))
    }""")
    expect(p.get_by_text('Updated from another tab', exact=True)).to_be_visible()
    expect(p.get_by_role('alert')).to_contain_text('Workspace changed')
    expect(p.get_by_label('Confirm restore')).to_have_count(0)
    assert p.evaluate("JSON.parse(localStorage.getItem('fleetops.lk.v1')).manager")=='Updated in another tab'
    other.close()
    upload.set_input_files({'name':'old.json','mimeType':'application/json','buffer':json.dumps(backup).encode()})
    p.get_by_label('Confirm restore').fill('RESTORE')
    p.get_by_role('button',name='Restore matching workspace').click()
    expect(p.locator('.toast')).to_contain_text('Backup restored')
    p.reload()
    upload.wait_for()
    assert p.evaluate("JSON.parse(localStorage.getItem('fleetops.lk.v1')).office.log[0].action")=='Backup restored'
    print('PASS · invalid dashboard month, import size guard, cross-tab confirmation and restore audit after reload')
    other=context.new_page()
    other.goto(base+'#settings')
    other.get_by_label('CSV or backup').wait_for()
    other.evaluate("localStorage.removeItem('fleetops.lk.v1')")
    expect(p.get_by_role('alert')).to_contain_text('storage unavailable')
    assert p.evaluate("localStorage.getItem('fleetops.lk.v1')") is None
    b.close()
