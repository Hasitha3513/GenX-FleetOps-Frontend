"""Exercise company vehicle compliance writes against synthetic API responses."""
import os
import re
from urllib.parse import urljoin, urlsplit
from playwright.sync_api import expect, sync_playwright

base = urljoin(os.environ['FLEET_URL'], '/')
vehicle = dict(companyId='c1', companyVehicleId='v1', registrationNumber='UNIT-1', isActive=True)
sample = dict(**vehicle, id=0, insuranceCompany='Fixture', policyNumber='POLICY',
              registrationDate='2025-01-01', registrationExpiry='2099-01-01',
              policyStartDate='2025-01-01', policyExpiryDate='2099-01-01',
              issueDate='2025-01-01', expiryDate='2099-01-01', certificateNumber='CERT')
cases = [
    ('Vehicle Registration', 'Registration', 'registrations', 'Registration Number'),
    ('Vehicle Insurance', 'Insurance', 'insurances', 'Policy Number'),
    ('Vehicle Fitness Certificate', 'Fitness Certificate', 'fitness-certificates', 'Certificate Number'),
    ('Emission Test Details', 'Emission Test', 'pucs', 'Certificate Number'),
]
writes, errors, pending = [], [], []
failed = set()
hold = False

def respond(route):
    request = route.request
    path = urlsplit(request.url).path
    if request.method != 'GET':
        writes.append((request.method, path, request.post_data_json))
        if hold:
            pending.append(route)
            return
        failed.add(path.removesuffix('/0'))
        return route.fulfill(json=sample)
    if path in failed:
        failed.remove(path)
        return route.fulfill(status=503, json={'message': 'History unavailable'})
    if path.endswith('/company-vehicles/list'):
        return route.fulfill(json=[vehicle, dict(vehicle, companyVehicleId='v2',registrationNumber='SECOND')])
    if '/prefill/' in path and hold:
        pending.append(route)
        return
    if '/prefill/' in path or path.endswith('/company-vehicles/v1'):
        return route.fulfill(json=sample)
    if path.endswith('/organizations/companies'):
        return route.fulfill(json=[dict(companyId='c1', companyCode='ALPHA')])
    if any(path.endswith('/vehicle-' + case[2]) for case in cases):
        old = dict(sample, notes='old', agentName='old', inspectorName='old',
                   remarks='old', coEmissionPercent=77, testResult='Fail')
        return route.fulfill(json=[dict(old, isCurrent=False),
                                   dict(old, id=None, isCurrent=False),
                                   dict(old, id=2, isCurrent=True, registrationNumber='CURRENT-REG', registrationExpiry='2000-01-01',
                                             policyExpiryDate='2000-01-01')])
    route.fulfill(json=[])

def button(scope, name):
    return scope.get_by_role('button', name=name, exact=True)

def retry():
    expect(page.get_by_text(re.compile('successfully[.]$')).first).to_be_visible()
    count = len(writes)
    button(page, 'Retry loading').click()
    expect(button(page, 'Edit').first).to_be_visible()
    assert len(writes) == count

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    page = browser.new_page()
    page.set_default_timeout(6000)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('dialog', lambda d: d.accept())
    page.route('https://**', lambda r: r.abort())
    page.route('**/api/**', respond)
    page.goto(base+'login')
    page.evaluate("localStorage.setItem('vms_auth',JSON.stringify({sessionToken:crypto.randomUUID(),companyId:'c1',companyCode:'ALPHA'}))")
    page.goto(base+'company-vehicles')
    page.get_by_role('tab', name='Company Vehicle Profile').click()
    dialog = page.get_by_role('dialog')
    expect(page.get_by_text('CURRENT-REG', exact=True).first).to_be_visible()
    page.get_by_role('tab', name='Vehicle Registration').click()
    expect(button(page, 'Edit').nth(1)).to_be_disabled()
    expect(button(page, 'Delete').nth(1)).to_be_disabled()
    hold = True
    with page.expect_request(lambda r: '/prefill/' in r.url):
        button(page, 'Add Registration').click()
    page.get_by_role('tab', name='Vehicle Insurance').click()
    pending.pop().fulfill(json=sample)
    hold = False
    page.get_by_role('tab', name='Vehicle Registration').click()
    expect(button(page, 'Add Registration')).to_be_enabled()
    expect(dialog).to_have_count(0)
    button(page, 'Add Registration').click()
    dialog.get_by_role('combobox').nth(1).click()
    page.get_by_role('option').filter(has_text='SECOND').click()
    dialog.get_by_label('Registration Date').fill('2099-01-02')
    button(dialog, 'Save Registration').click()
    expect(dialog.get_by_text('Expiry cannot be earlier than the start date.')).to_be_visible()
    dialog.get_by_label('Registration Date').fill('2098-01-02')
    button(dialog, 'Save Registration').click()
    retry()
    assert len(writes) == 1 and writes[0][0] == 'POST' and writes[0][2]['companyVehicleId'] == 'v2', writes
    assert not errors, errors
    print('PASS current record, missing ID, stale prefill, date order and create target')

    # Use the smaller viewport for certificate workflows.
    for tab, name, endpoint, label in cases:
        if endpoint == 'fitness-certificates':
            page.set_viewport_size({'width': 390, 'height': 844})
        page.get_by_role('tab', name=tab, exact=True).click()
        expect(button(page, 'View').first).to_be_visible()
        if endpoint in ('registrations', 'insurances'):
            expect(button(page, 'Edit').last).to_be_disabled()
            expect(button(page, 'Delete').last).to_be_disabled()
        button(page, 'View').first.click()
        button(dialog, 'Close').click()
        button(page, 'Add '+name).click()
        field = dialog.get_by_label(label, exact=True)
        expect(field).to_be_visible()
        assert dialog.evaluate("el => el.scrollWidth <= el.clientWidth + 1")
        field.fill(' ')
        count = len(writes)
        save = button(dialog, 'Save '+name)
        save.click()
        expect(dialog.get_by_role('alert')).to_be_visible()
        assert len(writes) == count
        field.fill('DRAFT')
        if endpoint == 'pucs':
            expect(dialog.get_by_label('CO (%)')).to_have_value('')
            dialog.get_by_label('CO (%)').fill('0')
            dialog.get_by_role('combobox').filter(has_text='Pass').click()
            page.get_by_role('option', name='Fail').click()
        hold = True
        with page.expect_request(lambda r: r.method == 'POST'):
            save.evaluate('(el) => {el.click();el.click()}')
        expect(button(dialog, 'Close')).to_be_disabled()
        page.keyboard.press('Escape')
        expect(field).to_be_disabled()
        assert len(pending) == 1
        pending.pop().fulfill(status=422, json={'message':'Fixture rejected'})
        expect(dialog.get_by_role('alert')).to_be_visible()
        expect(field).to_have_value('DRAFT')
        hold = False
        save.click()
        retry()
        assert len(writes) == count + 2
        method, path, data = writes[-1]
        assert method == 'POST' and path.endswith('/vehicle-'+endpoint)
        assert 'old' not in data.values(), data
        if endpoint == 'pucs':
            assert data['coEmissionPercent'] == 0 and data['testResult'] == 'Fail'
        button(page, 'Edit').first.click()
        button(dialog, 'Update '+name).click()
        retry()
        assert writes[-1][:2] == ('PUT', path+'/0')
        button(page, 'View').first.click()
        button(dialog, 'Delete').click()
        retry()
        assert writes[-1][:2] == ('DELETE', path+'/0')
        print('PASS', name, 'draft, duplicate prevention, create/update/delete, read-only retry')
    assert not errors, errors
    browser.close()
