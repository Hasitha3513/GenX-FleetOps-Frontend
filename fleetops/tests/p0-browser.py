"""Company controls on the production build. All data lives in a fresh browser context."""
import os
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
    p=b.new_page(viewport={'width':390,'height':855})
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.set_default_timeout(12000)
    url=os.environ['FLEET_URL']+'?saas=1'
    def click(text):
        p.get_by_role('button',name=text,exact=True).first.click()
    def login(name):
        p.goto(url)
        p.fill('[name=username]',name)
        p.fill('[name=password]',name.split('.')[-1])
        click('Sign in')
        p.locator('main').get_by_role('button',name='Company console',exact=True).click()
        click('ERP controls')
    def area(value):
        p.get_by_role('combobox',name='Area',exact=True).select_option(label=value)
    def workflow(code):
        p.get_by_role('combobox',name='Workflow',exact=True).select_option(value=code)
    login('owner.ABC')
    sections=p.get_by_role('combobox',name='Area',exact=True).locator('option').all_text_contents()
    total=0
    for sec in sections:
        area(sec)
        codes=p.get_by_role('combobox',name='Workflow',exact=True).locator('option').all_text_contents()
        for name in codes:
            workflow(name.split(' · ')[0])
            expect(p.locator('.controlDesk input[name=ref]')).to_be_visible()
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),name
            total+=1
    print('Forms',total,sections,flush=True)
    assert total==93
    area('Payroll')
    workflow('M16.04')
    for key,value in dict(ref='TEST01',paymentDate='2026-07-01',taxable='100',reviewedTax='1',authorityEvidence='Fixture').items():
        p.fill('[name='+key+']',value)
    p.select_option('[name=tableReference]','DEMO-2026-REGULAR-V1')
    expect(p.locator('[name=category]')).to_have_value('Regular')
    expect(p.locator('[name=start]')).to_have_value('2026-01-01')
    expect(p.locator('[name=end]')).to_be_disabled()
    click('Submit for independent review')
    expect(p.get_by_role('status')).to_contain_text('submitted')
    click('Sign out')
    login('hr.ABC')
    area('Payroll')
    workflow('M16.04')
    p.get_by_text('Pending · TEST01',exact=False).click()
    p.fill('[name=reason]','Checked fixture')
    click('Approve')
    expect(p.get_by_role('status')).to_contain_text('approved')
    click('Sign out')
    login('owner.METRO')
    area('Payroll')
    workflow('M16.04')
    expect(p.locator('.controlDesk')).not_to_contain_text('TEST01')
    assert not errors,errors
    b.close()
    print('PASS · 93 forms, maker / HR review and independent company')
