"""Exercise VMS session handling and count overview reads using synthetic API responses."""
import os
from urllib.parse import urljoin, urlsplit
from playwright.sync_api import sync_playwright, expect

base = urljoin(os.environ['FLEET_URL'], '/')
calls, errors, pending = [], [], []
session = dict(userId=0, companyId='a', companyCode='ALPHA', username='Fixture')
hold_employee = False
login_count = 0

def respond(route):
    global login_count
    request = route.request
    url = urlsplit(request.url)
    calls.append(url)
    path = url.path
    if path.endswith('/auth/login'):
        login_count += 1
        return route.fulfill(json=dict(session, sessionToken='fixture-session', companyAdmin='false'))
    if path.endswith('/companies'):
        return route.fulfill(json=[dict(companyId='a',companyCode='ALPHA')])
    if path.endswith('/company-vehicles/list'):
        return route.fulfill(json=[dict(companyId='a',companyVehicleId='v1')])
    if path.endswith('/overview'):
        return route.fulfill(json={'totalVehicles':17})
    if path.endswith('/app-users/0'):
        return route.fulfill(json={'employee_id':'e1'})
    if path.endswith('/employees/e1') and hold_employee:
        pending.append(route)
        return
    route.fulfill(json=[])

def login(page):
    page.goto(base+'login')
    page.get_by_label('Username.CompanyCode').fill('fixture.alpha')
    page.locator('input[type=password]').fill('fixture-only')
    page.get_by_role('button',name='Sign In',exact=True).evaluate('el => {el.click(); el.click()}')

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    context = browser.new_context()
    context.route('https://**',lambda r:r.abort())
    context.route('**/api/**',respond)
    page = context.new_page()
    page.set_default_timeout(8000)
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(base+'login')
    page.evaluate("""localStorage.setItem('vms_user_preferences',JSON.stringify({
        phone:'OLD',displayName:'Other',startPage:'/companies'}))""")
    login(page)
    expect(page).to_have_url(base+'companies')
    assert login_count == 1
    assert page.evaluate("JSON.parse(localStorage.vms_auth).companyAdmin") is False
    for route, limit in [('company-vehicles',3),('hired-vehicles',2)]:
        calls.clear()
        page.goto(base+route,wait_until='networkidle')
        expect(page.get_by_text('17',exact=True)).to_be_visible()
        assert len(calls) <= limit, calls
        if route == 'company-vehicles':
            assert [u.query for u in calls if u.path.endswith('/overview')] == ['companyId=a']
        print('PASS',route,len(calls),'initial API requests')
    original = page.evaluate("localStorage.vms_auth")
    page.evaluate("""localStorage.vms_auth=JSON.stringify({...JSON.parse(localStorage.vms_auth),
        companyId:null,companyCode:'BETA'})""")
    calls.clear()
    page.goto(base+'company-vehicles',wait_until='networkidle')
    retry = page.get_by_role('button',name='Retry company lookup')
    expect(retry).to_be_visible()
    assert not any('/company-vehicles/' in u.path for u in calls), calls
    page.route('**/organizations/companies?*',lambda r:r.fulfill(json=[dict(companyId='b',companyCode='BETA')]),times=1)
    retry.click()
    expect(page.get_by_text('17',exact=True)).to_be_visible()
    assert [u.query for u in calls if u.path.endswith('/overview')] == ['companyId=b']
    page.evaluate("value=>localStorage.vms_auth=value",original)
    print('PASS unresolved company blocked and scoped retry')
    hold_employee = True
    with page.expect_request('**/employees/e1'):
        page.goto(base+'profile-settings')
    phone = page.get_by_label('Phone',exact=True)
    expect(phone).to_have_value('')
    phone.fill('DRAFT')
    with page.expect_response('**/employees/e1'):
        pending.pop().fulfill(json={'mobilePhone':'LATE'})
    hold_employee = False
    page.get_by_role('button',name='Save Account Preferences').click()
    expect(page.get_by_text('Preferences updated.')).to_be_visible()
    page.reload()
    expect(phone).to_have_value('DRAFT')
    other = context.new_page()
    other.goto(base+'profile-settings')
    other.evaluate("""localStorage.setItem('vms_auth',JSON.stringify({
        userId:1,companyId:'a',sessionToken:'replacement',username:'Other'}))""")
    expect(page.get_by_label('Username',exact=True)).to_have_value('Other')
    expect(phone).to_have_value('')
    page.route('**/open-in-new-tab',lambda r:r.fulfill(status=401,json={}),times=1)
    page.goto(base+'profile-settings')
    expect(page).to_have_url(base+'login')
    expect(page.get_by_text('Your session has ended. Sign in again.')).to_be_visible()
    assert page.evaluate("localStorage.getItem('vms_auth')") is None
    print('PASS single login, profile isolation, delayed lookup, cross-tab switch and expired session')
    other.close()
    page.add_init_script("""Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Blocked','SecurityError')}})""")
    login(page)
    expect(page.get_by_role('alert')).to_contain_text('Allow browser storage')
    expect(page).to_have_url(base+'login')
    assert not errors, errors
    print('PASS unavailable storage keeps sign-in usable without opening the workspace')
    browser.close()
