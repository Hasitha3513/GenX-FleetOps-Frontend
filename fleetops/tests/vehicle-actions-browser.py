"""FE-15 synthetic vehicle actions. No requests go to live services."""
import os
from urllib.parse import urljoin, urlsplit, parse_qs
from playwright.sync_api import sync_playwright, expect

preview = os.environ['FLEET_URL']
base = urljoin(preview, '/')
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    p = browser.new_page(viewport={'width':390,'height':844})
    p.set_default_timeout(7500)
    writes, errors, state_ids, held = [], [], [], []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.route('https://**', lambda r:r.abort())
    previous = {'currentKm':100,'currentHr':12}
    vehicle = {'companyId':'test','companyVehicleId':'qr1','vehicleId':'v1'}
    running = {'mode':'START_REQUIRED','dayRecords':[]}
    transfers = [{'transferId':0,'status':'PENDING','registrationNumber':'A','managerComment':'Existing'},
                 {'transferId':'second','status':'PENDING','registrationNumber':'B'},
                 {'status':'PENDING','registrationNumber':'Missing'}]
    def respond(route):
        req = route.request
        url = urlsplit(req.url)
        path = url.path
        if req.method != 'GET':
            writes.append((path,req.post_data_json))
            held.append(route)
            return
        if path.endswith('/company-vehicles/qr1'):
            return route.fulfill(json=vehicle)
        if path.endswith('/company-vehicles/qr1/lookups'):
            return route.fulfill(json={'vehicleDropdown':[{'companyVehicleId':'other','vehicleId':'wrong'}],
                                       'baseLocationDropdown':[{'code':'OTHER','label':'Other'}]})
        if path.endswith('/qr1/latest'):
            return route.fulfill(json=previous)
        if path.endswith('/running-logs/qr/state'):
            state_ids.extend(parse_qs(url.query)['vehicleId'])
            return route.fulfill(json=running)
        if path.endswith('/location-transfers'):
            return route.fulfill(json={'items':transfers})
        route.fulfill(json=[])
    p.route('**/api/**',respond)
    def fail_once(pattern):
        p.route(pattern,lambda r:r.fulfill(status=503,json={'message':'Read failed'}),times=1)
    def button(name):
        return p.get_by_role('button',name=name,exact=True)
    def tab(name):
        p.get_by_role('tab',name=name,exact=True).click()
    def submit(control, method='POST'):
        count = len(writes)
        with p.expect_request(lambda req:req.method == method):
            control.evaluate('b=>{b.click();b.click()}')
        p.wait_for_function('document.querySelector("button[disabled]") !== null')
        assert len(writes) == count+1
        return held.pop()
    p.goto(base+'login')
    p.evaluate("localStorage.setItem('vms_auth',JSON.stringify({sessionToken:crypto.randomUUID(),companyId:'test',userId:'reviewer'}))")
    fail_once('**/qr1/latest')
    p.goto(base+'vehicle-qr-details?companyVehicleId=qr1')
    tab('Fuel')
    save=button('Save Fuel Record')
    expect(save).to_be_disabled()
    button('Retry readings').click()
    expect(p.get_by_text('Previous KM: 100',exact=False)).to_be_visible()
    p.get_by_label('Fuel Date').fill('2026-01-02')
    p.get_by_label('Fuel Qty').fill('10')
    km=p.get_by_label('Current KM')
    km.fill('0')
    expect(save).to_be_disabled()
    km.fill('')
    p.get_by_label('Current HR').fill('13')
    expect(save).to_be_enabled()
    req=submit(save)
    assert writes[-1][1]['vehicleId']=='v1' and writes[-1][1]['currentKm'] is None
    req.fulfill(status=422,json={'message':'Correct quantity'})
    expect(p.get_by_text('Correct quantity')).to_be_visible()
    expect(p.get_by_label('Fuel Qty')).to_have_value('10')
    p.get_by_label('Fuel Qty').fill('11')
    req=submit(save)
    fail_once('**/qr1/latest')
    req.fulfill(json={})
    expect(p.get_by_text('Fuel record saved successfully.')).to_be_visible()
    button('Retry readings').click()
    expect(save).to_be_enabled()
    assert len(writes)==2
    print('PASS QR fuel identity, blank versus zero, draft retention and GET-only recovery')
    tab('Running Details')
    p.get_by_label('Start Odometer').fill('100')
    req=submit(button('Save Day Start'))
    fail_once('**/running-logs/qr/state*')
    req.fulfill(json={})
    expect(p.get_by_text('Day start saved.')).to_be_visible()
    running.update(mode='END_REQUIRED',record={'startOdometer':100,'startHourmeter':15})
    button('Retry running details').click()
    end=button('Save Day End')
    p.get_by_label('End Odometer').fill('99')
    expect(end).to_be_disabled()
    p.get_by_label('End Odometer').fill('120')
    expect(end).to_be_enabled()
    req=submit(end)
    assert writes[-1][1]['endHourmeter'] is None
    running.update(mode='START_REQUIRED')
    req.fulfill(json={})
    expect(button('Save Day Start')).to_be_visible()
    assert state_ids and set(state_ids)=={'v1'} and len(writes)==4
    tab('Vehicle Transfer')
    p.get_by_role('combobox').first.click()
    p.get_by_role('option',name='Other',exact=True).click()
    p.get_by_label('Location Name').fill('Sample depot')
    submit(button('Send For Manager Approval')).fulfill(json={})
    expect(p.get_by_text('Transfer request sent',exact=False)).to_be_visible()
    assert writes[-1][1]['companyVehicleId']=='qr1'
    print('PASS QR day start, state retry, one-meter day end and transfer request')
    p.goto(base+'vehicle-transfers')
    expect(p.get_by_text('Missing transfer ID')).to_be_visible()
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
    expect(button('Approve').last).to_be_disabled()
    req=submit(button('Approve').first,'PUT')
    expect(button('Reject').nth(1)).to_be_disabled()
    assert writes[-1][0].endswith('/0/approve') and writes[-1][1]['managerComment']=='Existing'
    fail_once('**/location-transfers?*')
    transfers.pop(0)
    req.fulfill(json={})
    expect(p.get_by_text('Transfer approved.')).to_be_visible()
    expect(button('Approve')).to_have_count(0)
    button('Retry list').click()
    field=p.get_by_placeholder('Manager comment').first
    field.fill('Check route')
    req=submit(button('Reject').first,'PUT')
    req.fulfill(status=409,json={'message':'Decision failed'})
    expect(p.get_by_text('Decision failed')).to_be_visible()
    expect(field).to_have_value('Check route')
    field.fill('')
    req=submit(button('Reject').first,'PUT')
    assert writes[-1][1]['managerComment'] is None
    transfers.clear()
    req.fulfill(json={})
    expect(p.get_by_text('Transfer rejected.')).to_be_visible()
    assert len(writes)==8 and not held
    print('PASS transfer decisions, missing ID, comments and failed list refresh')
    # The login carries a code only. A similar code must never be selected as a fallback.
    p.evaluate("localStorage.setItem('vms_auth',JSON.stringify({sessionToken:crypto.randomUUID(),companyCode:'ALPHA'}))")
    companies=[{'companyId':'other','companyCode':'ALPHA2'}]
    p.route('**/organizations/companies*',lambda r:r.fulfill(json=companies))
    suppliers=[{'supplierId':0,'companyId':'test','supplierName':'Sample'},
               {'supplierId':2,'companyId':'other','supplierName':'Wrong company'}]
    p.route('**/vehicles/suppliers/details*',lambda r:r.fulfill(json={'items':suppliers}))
    p.route('**/vehicles/suppliers/overview*',lambda r:r.fulfill(json={'totalSuppliers':1}))
    p.goto(base+'suppliers/details')
    expect(p.get_by_role('alert')).to_contain_text('Could not verify')
    expect(button('Add Supplier')).to_have_count(0)
    companies.append({'companyId':'test','companyCode':'ALPHA'})
    p.reload()
    expect(p.locator('tbody tr')).to_have_count(1)
    button('Edit').click()
    name=p.get_by_label('Supplier Name',exact=False)
    name.fill('   ')
    button('Update').click()
    expect(p.get_by_role('dialog').get_by_role('alert')).to_contain_text('required')
    name.fill('Updated')
    req=submit(button('Update'),'PUT')
    assert writes[-1][0].endswith('/suppliers/0') and writes[-1][1]['companyId']=='test'
    p.keyboard.press('Escape')
    expect(name).to_be_disabled()
    req.fulfill(status=422,json={'message':'Check supplier'})
    expect(p.get_by_role('dialog').get_by_role('alert')).to_contain_text('Check supplier')
    expect(name).to_have_value('Updated')
    req=submit(button('Update'),'PUT')
    fail_once('**/vehicles/suppliers/details?*')
    req.fulfill(json={})
    expect(p.get_by_text('Supplier updated successfully')).to_be_visible()
    suppliers[0]['supplierName']='Updated'
    button('Retry refresh').click()
    expect(p.locator('tbody')).to_contain_text('Updated')
    assert len(writes)==10 and not held
    print('PASS supplier scope, zero ID, validation, draft recovery and GET-only refresh')
    p.goto(preview+'?preview=super-admin')
    for width in [390,1280,390]:
        p.set_viewport_size({'width':width,'height':844})
        p.wait_for_function("""() => {
            const charts=[...document.querySelectorAll('.foPlot .recharts-responsive-container')];
            return charts.length && charts.every(el=>{
                const svg=el.querySelector('svg.recharts-surface');
                return svg && svg.clientWidth>0 && svg.clientHeight>0 &&
                    Math.abs(+svg.getAttribute('width')-el.clientWidth)<2;
            })
        }""")
    assert not errors,errors
    print('PASS dashboard charts follow desktop and mobile widths')
    browser.close()
