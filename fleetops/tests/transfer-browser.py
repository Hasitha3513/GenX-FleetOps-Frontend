"""Exercise project-specific assignments and partial receipts as five staff members."""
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
    def width():
        assert p.evaluate('document.documentElement.scrollWidth')<=391
    def person(role):
        visit('access')
        p.get_by_label('Active profile').select_option(role)
        p.wait_for_url(lambda url: '#access' not in url)
        visit('transfers')
        p.locator('.transfers').wait_for()
    for project,approver,send,receive in [('p0','Supervisor','Storekeeper','Storekeeper'),('p2','Accountant','Technician','Technician')]:
        visit('settings/project~'+project)
        click('Transfers')
        width()
        for duty,user in [('request','Dispatcher'),('approve',approver),('dispatch',send),('receive',receive)]:
            p.select_option('[name='+duty+']',user)
        click('Save responsibilities')
        assert state("d.projects.find(p=>p.id==='"+project+"').routing.approve")==approver
    person('Dispatcher')
    click('New transfer')
    p.select_option('[aria-label="My project"]','p2')
    p.select_option('[aria-label="Partner project"]','p0')
    p.select_option('[aria-label="Source location"]','s0')
    p.select_option('[aria-label="Destination location"]','s1')
    p.select_option('[aria-label="Item and lot"]','a2/')
    p.fill('[name=quantity]','4')
    p.fill('[name=reason]','Workshop oil')
    width()
    click('Submit for approval')
    p.locator('.trTicket').wait_for()
    assert not p.get_by_role('button',name='Approve',exact=True).count()
    def act(role,action,step,qty=None):
        person(role)
        click(action)
        p.fill('[name=note]','Checked '+step)
        if qty:p.fill('[name=received]',qty)
        click('Confirm '+action.lower())
        expect(p.locator('.trTicket .cpStage')).to_have_text(step)
        width()
    act('Accountant','Approve','Source review')
    act('Supervisor','Approve','Approved')
    act('Storekeeper','Dispatch','In transit')
    act('Technician','Receive','In transit','2')
    act('Technician','Receive','Received','2')
    p.reload()
    expect(p.locator('.trTicket .cpStage')).to_have_text('Received')
    assert state("d.moves.filter(m=>m.transfer===d.transfers[0].id).map(x=>x.qty)")==[2,2,-4]
    assert not errors,errors
    print('PASS · five staff roles, two approvals, oil dispatch, partial receipts and reload')
    browser.close()
