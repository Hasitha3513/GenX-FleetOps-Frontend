"""Register and allocate a new tool, then decode a generated stock label."""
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
    p.locator('.p2Panel .outline').first.click()
    def branch(block,group,category,family):
        p.select_option(block+' [name=group]',group)
        p.select_option(block+' [name=category]',label=category)
        p.select_option(block+' [name=family]',label=family)
    p.select_option('#catalog [name=group]','Tool')
    click('+ Category')
    p.fill('[name=branchName]','Field kits')
    click('Save category')
    click('+ Family')
    p.fill('[name=branchName]','Drills')
    click('Save family')
    assert p.evaluate('document.documentElement.scrollWidth')<=391
    click('+ Plant type')
    p.fill('#patterns [name=name]','Hand drill')
    assert p.locator('#patterns [name=family] option:checked').inner_text()=='Drills'
    p.fill('#patterns [name=prefix]','HD')
    click('Create plant type')
    assert p.locator('#patterns [name=family] option:checked').inner_text()=='Drills'
    click('Save pattern')
    visit('plants')
    click('Register asset')
    branch('dialog','Equipment','Earthmoving','Excavator')
    p.select_option('dialog [aria-label="Plant type"]',label='Wheel Excavator')
    expect(p.locator('dialog .info b')).to_have_text('WE 001')
    branch('dialog','Tool','Field kits','Drills')
    p.locator('dialog select[aria-label="Plant type"]').select_option(label='Hand drill')
    expect(p.locator('dialog .info b')).to_have_text('HD 001')
    p.fill('dialog [name=plate]','DRILL-811')
    p.fill('dialog [name=model]','Test drill')
    p.locator('dialog button.primary').click()
    p.locator('dialog').wait_for(state='hidden')
    v=state('d.vehicles.at(-1)')
    assert (v['project'],v['plantNo'],v['unit'])==('','HD 001','HR')
    branch('main .taxonomy','Tool','Field kits','Drills')
    expect(p.locator('tbody')).to_contain_text('Field kits')
    p.get_by_placeholder('Plant no., type, serial or project').fill('HD 001')
    click('Edit / allocate')
    p.select_option('dialog [name=project]','p0')
    click('Save asset')
    p.locator('dialog').wait_for(state='hidden')
    assert state('d.vehicles.at(-1).project')=='p0'
    visit('supply/blindCount')
    p.get_by_text('Generate a part and bin QR label').click()
    code=p.get_by_label('Stock label').select_option(index=1)[0]
    png=p.locator('.qr canvas').screenshot()
    click('New record')
    p.locator('input[capture]').set_input_files({'name':'bin.png','mimeType':'image/png','buffer':png})
    expect(p.locator('[name=scan]')).to_have_value(code)
    assert not errors, errors
    print('Plant type, auto numbering, registration, allocation and QR image scan passed')
    browser.close()
