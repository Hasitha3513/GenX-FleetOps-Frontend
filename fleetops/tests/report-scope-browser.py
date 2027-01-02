"""FE-13. Disposable sessions and synthetic report responses on the local preview."""
import os
from urllib.parse import parse_qs, urljoin, urlsplit
from playwright.sync_api import sync_playwright, expect

base = urljoin(os.environ['FLEET_URL'], '/vehicle-reports/')
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    page = browser.new_page()
    page.set_default_timeout(7000)
    errors, requests, pending = [], [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('https://**', lambda r: r.abort())
    page.add_init_script("""() => {
        const open = window.open;
        window.open = (...args) => {
            const popup = open(...args);
            popup.print = () => {};
            return popup;
        };
    }""")
    companies = [{'companyId':'c1','companyCode':'ALPHA'}]
    def respond(route):
        url = urlsplit(route.request.url)
        query = parse_qs(url.query)
        path = url.path
        if path.endswith('/organizations/companies'):
            return route.fulfill(json=companies)
        if '/vehicles/reports/' not in path:
            return route.fulfill(json=[])
        requests.append((path,query))
        if path.endswith('/insurance') or path.endswith('/license'):
            if 'page' in query:
                return route.fulfill(json={'number':1,'last':True,'items':[{'company_id':'c1','companyVehicleRegistrationNumber':'SECOND'}]})
            return route.fulfill(json={'number':0,'totalPages':2,'content':[
                {'companyVehicleRegistrationNumber':'FIRST'},
                {'companyVehicleRegistrationNumber':'OTHER-ID','companyId':'c2'},
                {'companyVehicleRegistrationNumber':'OTHER-CODE','company_code':'beta'}]})
        if path.endswith('/running-details/vehicle-options'):
            return route.fulfill(json=[{'vehicleId':'a','label':'Unit A'},{'vehicleId':'b','label':'Unit B'}])
        if path.endswith('/running-details'):
            if query.get('vehicleId') == ['b']:
                return route.fulfill(status=503,json={'message':'Unit B unavailable'})
            return route.fulfill(json=[{'projectName':'<b>Unit A project</b>','totalDistance':12},
                                       {'projectName':'OUTSIDE','companyId':'c2','totalDistance':99}])
        if path.endswith('/abnormal-detections'):
            if 'metricType' not in query:
                pending.append(route)
                return
            return route.fulfill(json=[{'notificationId':'ok','registrationNumber':'CURRENT','companyId':'c1'},
                                       {'notificationId':'other','registrationNumber':'OTHER-ID','companyId':'c2'}])
        route.fulfill(json=[])
    page.route('**/api/**', respond)
    page.goto(urljoin(base,'/login'))
    page.evaluate("localStorage.setItem('vms_auth',JSON.stringify({sessionToken:crypto.randomUUID(),companyCode:'ALPHA'}))")
    for kind in ['license','insurance']:
        page.goto(base+kind)
        expect(page.locator('tbody tr')).to_have_count(2)
        expect(page.locator('tbody')).to_contain_text('SECOND')
        expect(page.locator('tbody')).not_to_contain_text('OTHER-')
        expect(page.get_by_role('button',name='CSV',exact=True)).to_be_enabled()
    page.route('**/reports/license*', lambda r:r.fulfill(status=503,json={}),times=1)
    page.goto(base+'license')
    expect(page.get_by_role('button',name='CSV',exact=True)).to_be_disabled()
    page.get_by_role('button',name='Retry').click()
    expect(page.locator('tbody')).to_contain_text('SECOND')
    page.route('**/reports/insurance*',lambda r:r.fulfill(json={'items':[{}],'last':False}),times=1)
    page.goto(base+'insurance')
    expect(page.get_by_text('Only part of the report',exact=False)).to_be_visible()
    for name in ['CSV','Print','PDF','Preview']:
        expect(page.get_by_role('button',name=name,exact=True)).to_be_disabled()
    print('PASS scoped documents, mixed companies, paged responses, retry and incomplete output controls')
    page.route('**/reports/running-details?*',lambda r:r.fulfill(json={'content':[{'projectName':'Partial'}],'last':False}),times=1)
    page.goto(base+'running-details')
    expect(page.get_by_text('Incomplete report.',exact=False).first).to_be_visible()
    expect(page.get_by_role('button',name='Print Summary')).to_be_disabled()
    page.goto(base+'running-details')
    expect(page.locator('tbody')).to_contain_text('<b>Unit A project</b>')
    summary = page.get_by_role('button',name='Print Summary')
    with page.expect_popup() as opened:
        summary.click()
    expect(opened.value.locator('tbody')).to_contain_text('<b>Unit A project</b>')
    expect(opened.value.locator('tbody')).not_to_contain_text('OUTSIDE')
    opened.value.close()
    page.get_by_role('combobox').first.click()
    page.get_by_role('option',name='Unit B',exact=False).click()
    expect(page.get_by_role('alert').first).to_contain_text('Unit B unavailable')
    expect(summary).to_be_disabled()
    expect(page.locator('body')).not_to_contain_text('Unit A project')
    print('PASS running summary literal text and failed vehicle switch')
    with page.expect_request(lambda r: '/reports/abnormal-detections?' in r.url):
        page.goto(base+'abnormal-detections')
    page.get_by_role('combobox').last.click()
    page.get_by_role('option',name='KMPL').click()
    expect(page.locator('tbody')).to_contain_text('CURRENT')
    with page.expect_response(lambda r: '/reports/abnormal-detections?' in r.url):
        pending[0].fulfill(json=[{'notificationId':'old','registrationNumber':'STALE'}])
    page.wait_for_load_state('networkidle')
    expect(page.locator('tbody')).to_contain_text('CURRENT')
    expect(page.locator('tbody')).not_to_contain_text('OTHER-ID')
    assert requests and all(q.get('companyId') == ['c1'] for _,q in requests), requests
    requests.clear()
    companies.append({'companyId':'c2','companyCode':'alpha'})
    for kind in ['license','insurance','abnormal-detections']:
        page.goto(base+kind)
        expect(page.get_by_role('alert')).to_contain_text('Could not verify')
    page.evaluate("localStorage.setItem('vms_auth',JSON.stringify({sessionToken:crypto.randomUUID()}))")
    page.goto(base+'license')
    expect(page.get_by_role('alert')).to_contain_text('Could not verify')
    assert not requests, requests
    assert not errors, errors
    print('PASS delayed detection response and ambiguous company rejection')
    browser.close()
