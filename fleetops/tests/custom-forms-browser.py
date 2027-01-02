"""VMS custom forms. All service calls are intercepted in a disposable browser."""
import os
from urllib.parse import urljoin, urlsplit, parse_qs
from playwright.sync_api import sync_playwright, expect

base = urljoin(os.environ['FLEET_URL'], '/')
a, b, employee = [f'10000000-0000-4000-8000-00000000000{i}' for i in range(3)]
companies = [dict(companyId=a, companyCode='ALPHA', companyName='Alpha'),
             dict(companyId=b, companyCode='BETA', companyName='Beta')]
users = [dict(user_id=0, username='First', is_active=True, company_code='ALPHA', password_hash='TEST-HIDDEN'),
         dict(user_id=1, username='Second', company_code='BETA')]
expiry = '2032-02-14T12:34:45.678Z'
assignment = dict(user_role_id=0, user_id=0, role_id=0, company_code='ALPHA', company_id=a,
                  branch_id='b1', department_id='d1', expires_at=expiry, is_active='false')
vehicle = dict(hiredVehicleId='v1', supplierId='s1', registrationNumber='HIRE')
document = dict(**vehicle, id=0, is_current=1, certificateNumber='CERT', policyNumber='TEST', insuranceCompany='Sample',
                issueDate='2024-01-01', expiryDate='2030-01-01', policyStartDate='2024-01-01',
                policyExpiryDate='2030-01-01')
writes, errors, held, unscoped = [], [], [], []
fail = set()
hold_write = hold_employee = hold_history = False
matrix = [dict(service_id=0, service_name='First service', can_access='false')]

def respond(route):
    req = route.request
    url = urlsplit(req.url)
    path = url.path
    key = path.split('/')[-1]
    if req.method != 'GET':
        writes.append((req.method, path, req.post_data_json))
        if hold_write:
            held.append(route)
            return
        return route.fulfill(json={})
    if key in fail:
        fail.remove(key)
        return route.fulfill(status=503, json={'message':'Unavailable'})
    if key in ('employees', 'projects', 'employee-skills') and urlsplit(page.url).path == '/employees':
        company = parse_qs(url.query).get('companyId', [None])[0]
        if not company:
            unscoped.append(path)
        if key == 'employees':
            if hold_employee and company == a:
                held.append(route)
                return
            return route.fulfill(json=[dict(employeeId=employee, companyId=b, firstName='Right'),
                                       dict(employeeId=a, companyId=a, firstName='Other')])
    if key == 'matrix' and matrix is None:
        held.append(route)
        return
    if key.startswith('hired-vehicle-') and key.endswith(('registrations','insurances','certificates','pucs')):
        if hold_history and key.endswith('registrations'):
            held.append(route)
            return
        return route.fulfill(json=[document, dict(document, id=None), dict(document, id=9, hiredVehicleId='v3', certificateNumber='WRONG')])
    if key == 'roles' and 'role_name_like' in url.query:
        if 'old' in url.query:
            held.append(route)
            return
        return route.fulfill(json=[dict(role_id=2,role_name='New result')])
    if key == '0':
        return route.fulfill(json=users[0])
    fixtures = {
        'employees': [dict(employeeId=employee, companyId=a, firstName='Fixture')],
        'leave-types': [dict(leaveTypeId='paid', companyId=a, leaveName='Annual')],
        'companies': companies, 'users': users, 'matrix': matrix, 'app-users': users,
        'roles': [dict(role_id=0, role_name='Viewer', role_code='READ', company_code='ALPHA')],
        'permissions': [dict(permission_id=0, permission_code='SAMPLE')],
        'role-permissions': [dict(role_id=0, permission_id=0, grant_type='DENY'), dict(role_id=1)],
        'user-roles': [assignment, dict(user_role_id=7, role_id=0, user_id=0)],
        '7': dict(user_role_id=7, role_id=0, user_id=0, is_active=True),
        'supplier-options': [dict(supplierId='s1', supplierName='Fixture')],
        'list': [vehicle, dict(vehicle, hiredVehicleId='v2', registrationNumber='SECOND')],
        'v1': vehicle, 'v2': dict(vehicle, hiredVehicleId='v2'),
    }
    return route.fulfill(json=fixtures.get(key, []))

def button(name):
    return page.get_by_role('button', name=name, exact=True)

def tab(name):
    page.get_by_role('tab', name=name, exact=True).click()

def twice(name):
    with page.expect_request(lambda r: r.method != 'GET'):
        button(name).evaluate('(el) => {el.click(); el.click()}')

def option(label, name):
    page.get_by_role('combobox', name=label, exact=True).click()
    page.get_by_role('option').filter(has_text=name).click()

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    page = browser.new_page(timezone_id='Asia/Colombo')
    page.set_default_timeout(8000)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('dialog', lambda d: d.accept())
    page.route('https://**', lambda r: r.abort())
    page.route('**/api/**', respond)
    page.goto(base+'login')
    page.evaluate("localStorage.setItem('vms_auth',JSON.stringify({sessionToken:crypto.randomUUID(),companyAdmin:true,companyCode:'ALPHA',companyId:'"+a+"'}))")
    dialog = page.get_by_role('dialog')
    page.goto(base+'user-service-access')
    expect(page.get_by_role('checkbox',name='First service')).not_to_be_checked()
    matrix = None
    with page.expect_request('**/matrix?userId=1'):
        option('Select User','Second')
    expect(button('Save Access')).to_be_disabled()
    expect(page.get_by_text('First service')).to_have_count(0)
    held.pop().fulfill(status=503, json={'message':'Unavailable'})
    expect(button('Save Access')).to_be_disabled()
    matrix = [dict(service_id=1, can_access=False), dict(service_id='1', can_access=True)]
    button('Retry loading').click()
    expect(page.get_by_text('Invalid service list.', exact=False)).to_be_visible()
    expect(button('Save Access')).to_be_disabled()
    matrix = [dict(service_id=0, service_name='Show', can_access=False),
              dict(service_id=5, service_name='Hidden', can_access=True)]
    button('Retry loading').click()
    page.get_by_label('Filter Services').fill('Show')
    page.get_by_role('checkbox',name='Show').check()
    hold_write = True
    twice('Save Access')
    expect(page.get_by_role('checkbox',name='Show')).to_be_disabled()
    expect(page.get_by_role('combobox',name='Select User')).to_be_disabled()
    assert len(writes) == 1 and writes[-1][2] == {'user_id':1,'service_ids':[0,5]}
    held.pop().fulfill(json={})
    expect(page.get_by_text('User service access updated')).to_be_visible()
    hold_write = False
    print('PASS access switch, failed load, false flag, hidden selections and single PUT')

    page.goto(base+'role-permissions')
    expect(button('Edit').last).to_be_disabled()
    button('Edit').first.click()
    hold_write = True
    twice('Update')
    page.keyboard.press('Escape')
    expect(button('Cancel')).to_be_disabled()
    held.pop().fulfill(status=422,json={'message':'Rejected'})
    expect(dialog.get_by_role('alert')).to_contain_text('Rejected')
    hold_write = False
    fail.add('role-permissions')
    button('Update').click()
    button('Retry loading').click()
    expect(button('Edit').first).to_be_enabled()
    assert len(writes)==3 and writes[-1][1].endswith('/role-permissions/0/0')
    assert writes[-1][2]['grant_type']=='DENY'
    page.goto(base+'user-roles')
    button('Edit').last.click()
    expect(page.get_by_text('Cannot verify the assignment', exact=False)).to_be_visible()
    expect(dialog).to_have_count(0)
    button('Edit').first.click()
    expect(dialog.locator('input[type=datetime-local]')).to_have_value('2032-02-14T18:04')
    twice('Update')
    expect(dialog).to_have_count(0)
    assert len(writes)==4
    assert writes[-1][2]['is_active'] is False
    for key in ['branch_id','department_id','expires_at']:
        assert writes[-1][2][key] == assignment[key]
    print('PASS composite IDs, write recovery, role scope and expiry')

    for route, name in [('roles','Role'),('role-hierarchies','Role Hierarchy'),('permissions','Permission'),
                        ('role-service-permissions','Role Service Permission'),('user-permissions','User Permission'),
                        ('system-modules','System Module'),('system-services','System Service')]:
        page.goto(base+route)
        button('Add '+name).click()
        button('Save').click()
        expect(dialog.get_by_role('alert')).to_be_visible()
        button('Cancel').click()
    assert len(writes)==4
    page.goto(base+'roles')
    search = page.get_by_label('Role Name Search')
    with page.expect_request(lambda r: 'role_name_like=old' in r.url):
        search.fill('old')
    search.fill('new')
    expect(page.get_by_text('New result')).to_be_visible()
    with page.expect_response(lambda r: 'role_name_like=old' in r.url):
        held.pop().fulfill(json=[dict(role_id=1,role_name='Old result')])
    button('Edit').click()
    expect(dialog.get_by_label('Role Name',exact=True)).to_have_value('New result')
    page.goto(base+'app-users')
    expect(page.get_by_text('First',exact=True).first).to_be_visible()
    expect(page.locator('body')).not_to_contain_text('TEST-HIDDEN')
    button('Edit').first.click()
    expect(dialog.locator('input[type=password]')).to_have_value('')
    assert not dialog.locator('input').evaluate_all("xs => xs.some(x => x.value === 'TEST-HIDDEN')")
    assert not errors, errors
    print('PASS stale role response and app user edit password masking')
    button('Close dialog').click()
    page.get_by_role('button',name='New App User').click()
    expect(dialog.locator('input[type=password]')).to_have_value('')
    expect(dialog).not_to_contain_text('Password Hash')
    print('PASS access dialog validation and masked password input')

    hold_employee = True
    with page.expect_request('**/hr/employees?companyId='+a):
        page.goto(base+'employees')
    option('Company','Beta')
    page.get_by_role('combobox',name='Employee',exact=True).click()
    expect(page.get_by_role('option').filter(has_text='Right')).to_be_visible()
    held.pop().fulfill(json=[dict(employeeId=a, companyId=a, firstName='Late')])
    expect(page.get_by_role('option')).to_have_count(1)
    expect(page.get_by_role('option')).to_contain_text('Right')
    assert not unscoped, unscoped
    print('PASS company-scoped employee lookups and delayed response')

    page.goto(base+'hired-vehicles')
    tab('Hired Vehicle Profile')
    for name in ['Insurance','Fitness Certificate','Emission Test','Registration']:
        tab(name)
        expect(button('Edit').last).to_be_disabled()
        expect(page.locator('body')).not_to_contain_text('WRONG')
        button('Edit').first.click()
        twice('Update')
        expect(dialog).to_have_count(0)
        assert writes[-1][0]=='PUT' and writes[-1][1].endswith('/0')
        assert writes[-1][2]['hiredVehicleId']=='v1'
        assert writes[-1][2]['isCurrent'] is True
    assert len(writes)==8
    button('Add Registration').click()
    button('Save').click()
    expect(dialog.get_by_role('alert')).to_be_visible()
    field = dialog.get_by_label('Registration Number')
    field.fill('DRAFT')
    hold_write=True
    twice('Save')
    page.keyboard.press('Escape')
    expect(field).to_be_disabled()
    held.pop().fulfill(status=422,json={'message':'Try again'})
    expect(dialog.get_by_role('alert')).to_contain_text('Try again')
    expect(field).to_have_value('DRAFT')
    hold_write=False
    fail.add('hired-vehicle-registrations')
    button('Save').click()
    expect(page.get_by_text('Registration saved successfully.')).to_be_visible()
    button('Retry loading').click()
    button('View').first.click()
    dialog.get_by_role('button',name='Delete').click()
    expect(page.get_by_text('Record deleted successfully.')).to_be_visible()
    assert len(writes)==11 and writes[-1][0]=='DELETE'
    tab('Vehicle Profile')
    hold_history = True
    with page.expect_request('**/hired-vehicle-registrations?hiredVehicleId=v1'):
        button('Refresh').click()
    hold_history = False
    page.get_by_role('combobox').last.click()
    page.get_by_role('option').filter(has_text='SECOND').click()
    tab('Registration')
    expect(page.get_by_text('No records found.')).to_be_visible()
    held.pop().fulfill(json=[document])
    button('Add Registration').click()
    dialog.get_by_label('Registration Number').fill('NEW')
    button('Save').click()
    expect(dialog).to_have_count(0)
    assert writes[-1][2]['hiredVehicleId']=='v2'
    page.route('**/hired-vehicles/overview*', lambda r: r.fulfill(json={'totalVehicles': 23}), times=1)
    tab('Overview')
    expect(page.get_by_text('23', exact=True)).to_be_visible()
    assert not errors, errors
    print('PASS four hired vehicle forms, draft retention, GET-only recovery and delete')
    for route, name in [('attendances','Attendance'), ('employee-advances','Employee Advance'),
                        ('payrolls','Payroll'), ('overtime-requests','Overtime Request'),
                        ('leave-applications','Leave Application')]:
        page.goto(base+route)
        button('New '+name).click()
        button('Create').click()
        expect(dialog.get_by_role('alert')).to_contain_text('Select a company and employee')
    option('Employee', 'Fixture')
    option('Leave Type', 'Annual')
    dialog.get_by_label('Start Date').fill('2030-06-02')
    dialog.get_by_label('End Date').fill('2030-06-01')
    dialog.get_by_label('Total Days').fill('0.5')
    button('Create').click()
    expect(dialog.get_by_role('alert')).to_contain_text('End date cannot')
    dialog.get_by_label('End Date').fill('2030-06-02')
    button('Create').click()
    expect(dialog).to_have_count(0)
    assert len(writes)==13 and writes[-1][2]['totalDays']==0.5
    assert not errors, errors
    print('PASS HR required context, leave date order and half-day submission')
    browser.close()
