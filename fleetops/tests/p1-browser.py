"""Exercise the P1 index, lot receipts, JSON ingestion and report filters in a clean browser."""
import os,json
from playwright.sync_api import sync_playwright, expect
base=os.getenv('FLEET_URL','http://127.0.0.1:5173/fleetops/')
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    p=browser.new_page(viewport={'width':390,'height':900})
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.set_default_timeout(5000)
    def click(name):
        p.get_by_role('button',name=name,exact=True).first.click()
    def visit(key):
        p.goto(base+'#'+key)
        p.locator('main').wait_for()
    def state(expr):
        return p.evaluate("()=>{const d=JSON.parse(localStorage['fleetops.lk.v1']); return "+expr+"}")
    p.goto(base+'?preview=super-admin')
    p.locator('.releasePanel summary').click()
    sizes=[]
    for item in p.locator('.phaseFilters button').all():
        item.click()
        sizes.append(p.locator('.phaseCards button').count())
        assert p.evaluate("document.documentElement.scrollWidth") <= 391
    assert sizes==[5,6,5,7,4,4],sizes
    # Same-project shipment, inter-project approvals are covered in transfer-browser.py.
    visit('stores')
    click('Add store')
    p.select_option('dialog [name=project]','p0')
    for k,v in [('name','Annex'),('site','North'),('keeper','Storekeeper')]:
        p.fill('dialog [name='+k+']',v)
    p.locator("dialog button.primary").click()
    annex=state('d.stores.at(-1).id')
    visit('overview')
    p.get_by_label('Find any feature').fill('G09')
    p.locator('.adminResults button').first.click()
    click('New record')
    for name,value in [('part','a1'),('store','s0'),('target',annex)]:
        p.select_option('[name='+name+']',value)
    assert not p.locator('input[name=received]').count()
    p.fill('[name=qty]','3')
    p.fill('[name=ref]','D-1')
    click('Save record')
    visit('access')
    p.get_by_label('Active profile').select_option('Storekeeper')
    visit('supply/shipment')
    click('Open')
    p.fill('[name=received]','2')
    p.fill('[name=reason]','Counted')
    click('Received')
    assert state("d.office.entries.find(e=>e.kind==='shortage')?.quantity")=='1'
    visit('access')
    p.get_by_label('Active profile').select_option('Administrator')
    visit('signals/pair')
    click('New record')
    p.fill('[name=ref]','GPS-A')
    p.select_option('[name=type]','GPS')
    p.select_option('[name=project]',state("d.vehicles[0].project"))
    p.select_option('[name=vehicle]','v0')
    p.fill('[name=interval]','10')
    click('Save record')
    visit('signals/telemetry')
    p.get_by_text('Import local JSON',exact=True).click()
    packet=dict(device='GPS-A',sequence=1,timestamp='2025-02-02T12:15',lat=7,lng=80,speed=12,km=240,hours=3,litres=22)
    p.get_by_label('JSON file').set_input_files({'name':'gps.json','mimeType':'application/json','buffer':json.dumps([packet,packet]).encode()})
    click('Import 2 rows')
    assert state("d.office.entries.filter(e=>e.kind==='telemetry').length")==2
    assert state("d.office.entries.find(e=>e.kind==='telemetry').state")=='Repeated'
    p.goto(base+'?project=p0&month=2025-02#reports/project')
    expect(p.get_by_label('Report project')).to_have_value('p0')
    expect(p.get_by_label('Report month')).to_have_value('2025-02')
    assert not errors,errors
    browser.close()
    print('PASS · P1 phase index, G09 search, receiving handoff, file import and scoped report URL')
