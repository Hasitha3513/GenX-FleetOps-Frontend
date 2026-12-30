"""Report controls preserve source data. Record actual scripts loaded at startup."""
import os
from playwright.sync_api import sync_playwright,expect
base=os.getenv('FLEET_URL','http://127.0.0.1:5173/fleetops/')
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    p=b.new_page(viewport={'width':390,'height':900})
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
    b.close()
