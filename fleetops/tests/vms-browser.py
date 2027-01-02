"""Original VMS routes with synthetic session state. No backend traffic."""
import os
from urllib.parse import urljoin
from playwright.sync_api import sync_playwright, expect

base = urljoin(os.environ['FLEET_URL'], '/')
reports = ['dashboard', 'license', 'insurance', 'fitness', 'emission', 'company-wise',
           'project-wise', 'location-wise', 'running-details', 'abnormal-detections']
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    context = browser.new_context()
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    requests = []
    def respond(route):
        from urllib.parse import urlsplit
        url = urlsplit(route.request.url)
        requests.append(url)
        rows = {
            '/api/v1/organizations/companies': [{'companyId':'other','companyCode':'ALPHA2'}, {'companyId':'c1','companyCode':'ALPHA'}],
            '/api/v1/vehicles/company-vehicles/overview': {'totalVehicles':17, 'activeVehicles':16},
            '/api/v1/vehicles/company-vehicles/list': {'content':[
                {'companyId':'other','companyVehicleId':'v1','registrationNumber':'Out of scope'},
                {'companyId':'c1','id':'v1','registrationNumber':'TEST-001','isActive':True}]},
            '/api/v1/vehicles/vehicle-fitness-certificates': [
                {'company_id':'c1','companyvehicle_id':'v1','certificate_number':'FIT-01','fitness_status':'Valid'},
                {'companyId':'other','companyVehicleId':'v1','certificateNumber':'Out of scope'}],
            '/api/v1/vehicles/vehicle-pucs': [{'companyId':'c1','companyVehicleId':'v1','certificateNumber':'EM-01','coEmissionPercent':0}],
            '/api/v1/vehicles/reports/insurance': [{'policyNumber':'POL-01','daysRemaining':None}],
        }
        route.fulfill(json=rows.get(url.path, []))
    page.route('**/api/**', respond)
    page.route('https://**', lambda route: route.abort())
    page.goto(base + 'login')
    page.evaluate("localStorage.setItem('vms_auth','{')")
    page.goto(base + 'vehicle-reports/dashboard')
    expect(page.get_by_text('Sign in to your account')).to_be_visible()
    assert not page.evaluate("performance.getEntriesByType('resource').some(r=>r.name.includes('/AppRoutes-'))")
    page.evaluate("localStorage.setItem('vms_auth',JSON.stringify({sessionToken:crypto.randomUUID(),companyCode:'ALPHA'}))")
    for profile in [False, True]:
        if profile:
            page.evaluate("sessionStorage.setItem('fleetops-actor','Administrator')")
        for report in reports:
            query = '?project=p0&month=2026-01'
            path = base + 'vehicle-reports/' + report + query
            requests.clear()
            page.goto(path)
            preview = page.get_by_role('link', name='Open FleetOps preview with browser-local data')
            expect(preview).to_be_visible()
            assert query in preview.get_attribute('href')
            expect(page).to_have_url(path)
            expect(page.locator('iframe')).to_have_count(0)
            if report == 'dashboard':
                expect(page.get_by_text('17',exact=True)).to_be_visible()
            if report in ['company-wise','fitness','emission']:
                expect(page.get_by_role('cell',name='TEST-001')).to_be_visible()
                expect(page.get_by_text('Out of scope')).to_have_count(0)
                if report == 'fitness':
                    expect(page.get_by_role('cell',name='FIT-01')).to_be_visible()
                    page.get_by_label('Search report').fill('missing')
                    expect(page.get_by_text('No matching records.')).to_be_visible()
                if report == 'emission':
                    expect(page.get_by_role('cell',name='EM-01')).to_be_visible()
                    expect(page.get_by_role('cell',name='0',exact=True)).to_be_visible()
            if report == 'insurance':
                expect(page.get_by_role('heading', name='Vehicle Insurance Report')).to_be_visible()
                expect(page.get_by_role('cell',name='Unknown')).to_be_visible()
            if report in ['project-wise','location-wise']:
                project = report == 'project-wise'
                title = ('Project' if project else 'Location') + ' Wise Vehicle Report'
                expect(page.get_by_role('heading',name=title)).to_be_visible()
                page.wait_for_load_state('networkidle')
                calls = [u for u in requests if '/reports/location-wise' in u.path]
                assert len(set(u.path for u in calls)) == 2, calls
                assert all('companyId=c1' in u.query and ('baseLocationType=PROJECT' in u.query)==project for u in calls), calls
    page.get_by_role('button', name='Show preview here').click()
    expect(page.locator('iframe')).to_have_count(1)
    assert query in page.locator('iframe').get_attribute('src')
    page.get_by_role('button', name='Hide preview').click()
    expect(page.locator('iframe')).to_have_count(0)
    expect(page).to_have_url(path)
    page.goto(base + 'vehicle-reports/dashboard?legacy=1')
    expect(page.get_by_role('heading', name='Vehicle Reports Dashboard')).to_be_visible()
    page.evaluate("localStorage.setItem('vms_auth',JSON.stringify({sessionToken:crypto.randomUUID(),companyCode:'UNKNOWN'}))")
    requests.clear()
    page.goto(base + 'vehicle-reports/project-wise')
    expect(page.get_by_role('alert')).to_contain_text('Could not verify')
    assert not any('/vehicles/reports/' in u.path for u in requests)
    other = context.new_page()
    other.route('**/api/**',respond)
    other.route('https://**',lambda route:route.abort())
    other.goto(base+'vehicle-reports/dashboard')
    other.evaluate("localStorage.removeItem('vms_auth')")
    expect(page.get_by_text('Sign in to your account')).to_be_visible()
    assert not errors, errors
    print('PASS · VMS sign-in recovery, ten original report routes with and without preview, legacy view')
    phone = browser.new_page(viewport={'width': 390, 'height': 850})
    phone.route('https://**', lambda route: route.abort())
    phone.route('**/api/**', lambda route: route.fulfill(json=[]))
    phone.goto(base + 'login')
    phone.evaluate("localStorage.setItem('vms_auth',JSON.stringify({sessionToken:crypto.randomUUID(),companyId:'c1'}))")
    phone.route('**/company-vehicles/list*',lambda r:r.fulfill(json=[{'companyId':'c1','companyVehicleId':str(i),'registrationNumber':'UNIT-'+str(i)} for i in range(26)]))
    def certificates(route):
        from urllib.parse import urlsplit, parse_qs
        n = int(parse_qs(urlsplit(route.request.url).query).get('page',['0'])[0])
        rows = [{'companyId':'c1','companyVehicleId':str(i),'certificateNumber':'TEST-'+str(i),'testResult':'<b>Text</b>'} for i in range(26)]
        route.fulfill(json={'number':n,'totalPages':2,'content':rows[n*20:n*20+20]})
    phone.route('**/vehicle-pucs*',certificates)
    phone.route('**/vehicle-pucs*',lambda r:r.fulfill(status=503,json={}),times=1)
    phone.goto(base.rstrip('/')+'/vehicle-reports/emission')
    phone.get_by_role('button',name='Retry').click()
    expect(phone.get_by_role('cell',name='TEST-0',exact=True)).to_be_visible()
    phone.get_by_role('button',name='Toggle navigation').click()
    expect(phone.locator('.MuiDrawer-paper')).to_be_visible()
    phone.keyboard.press('Escape')
    phone.get_by_role('button',name='Go to next page').click()
    expect(phone.get_by_role('cell',name='TEST-25',exact=True)).to_be_visible()
    def csv_rows():
        import csv
        with phone.expect_download() as download:
            phone.get_by_role('button', name='CSV', exact=True).click()
        with download.value.path().open(encoding='utf-8-sig',newline='') as f:
            return list(csv.reader(f))
    assert len(csv_rows()) == 27
    phone.get_by_label('Search report').fill('UNIT-8')
    expect(phone.get_by_role('cell',name='TEST-8',exact=True)).to_be_visible()
    exported = csv_rows()
    assert len(exported) == 2 and exported[1][2] == 'TEST-8'
    phone.evaluate('''() => {
        const open = window.open
        window.open = (...args) => {
          const win = open(...args)
          win.print = () => {}
          return win
        }
    }''')
    with phone.expect_popup() as popup:
        phone.get_by_role('button',name='Print',exact=True).click()
    expect(popup.value.locator('tbody tr')).to_have_count(1)
    expect(popup.value.locator('tbody')).to_contain_text('<b>Text</b>')
    popup.value.close()
    assert phone.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
    print('PASS 390px retry, pagination, search reset and zero overflow')
    phone.route('**/vehicle-pucs*',lambda r:r.fulfill(json={'content':[{'companyId':'c1','certificateNumber':'Partial'}],'last':False}))
    phone.reload()
    expect(phone.get_by_text('Only part of the register',exact=False)).to_be_visible()
    for name in ['CSV','Print']:
        expect(phone.get_by_role('button',name=name,exact=True)).to_be_disabled()
    for kind in ['license','insurance']:
        sample = [{'companyVehicleRegistrationNumber':'CAR-%04d'%i, 'daysRemaining':i,
                   'companyName':'=sample', 'policyNumber':'P-%04d'%i} for i in range(300)]
        phone.route('**/reports/'+kind+'*',lambda r:r.fulfill(json=sample))
        phone.goto(base+'vehicle-reports/'+kind)
        expect(phone.locator('tbody tr')).to_have_count(25)
        phone.get_by_text('Days Remaining',exact=True).first.click()
        phone.get_by_role('button',name='Go to next page').click()
        expect(phone.locator('tbody tr').first).to_contain_text('CAR-0025')
        full = csv_rows()
        assert len(full) == 301 and full[1][0] == "'=sample" and full[26][2] == 'CAR-0025'
        phone.get_by_role('textbox').first.fill('CAR-0299')
        expect(phone.locator('tbody tr')).to_have_count(1)
        assert len(csv_rows()) == 2
    print('PASS 300-row license and insurance pages, numeric sorting, filtered and full CSV')
    phone.clock.set_fixed_time('2026-12-31T18:31:00Z')
    phone.goto(base.rstrip('/')+'/vehicle-reports/running-details')
    expect(phone.get_by_label('Date From').first).to_have_value('2027-01-01')
    expect(phone.get_by_label('Date To').first).to_have_value('2027-01-01')
    print('PASS Colombo month rollover')
    browser.close()
