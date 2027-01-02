"""Check the original VMS vehicle and transfer screens using disposable fixtures."""
import os
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from playwright.sync_api import sync_playwright, expect

base = urljoin(os.environ['FLEET_URL'], '/')
decoder = Path(__file__).resolve().parents[2] / 'node_modules/jsqr/dist/jsQR.js'
payload = 'TEST-v1/123?sample=a&value=b'
vehicle = {'companyId':'c1','companyVehicleId':'v1','registrationNumber':'UNIT-1','isActive':True}

def decode(target):
    target.add_script_tag(path=str(decoder))
    return target.locator('canvas').first.evaluate("""canvas => {
        const {width, height} = canvas;
        const image = canvas.getContext('2d').getImageData(0, 0, width, height);
        return jsQR(image.data, width, height)?.data;
    }""")

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    context = browser.new_context()
    page = context.new_page()
    page.set_default_timeout(7000)
    errors, external = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    def respond(route):
        path = urlsplit(route.request.url).path
        if path.endswith('/company-vehicles/list'):
            return route.fulfill(json=[vehicle])
        if path.endswith('/company-vehicles/v1/qr'):
            return route.fulfill(json={**vehicle,'payload':payload,'identifyCode':'<b>Code</b>'})
        if path.endswith('/organizations/companies'):
            return route.fulfill(json=[{'companyId':'c1','companyCode':'ALPHA'}])
        if path.endswith('/location-transfers'):
            return route.fulfill(json=[{'transferId':'t1','status':'APPROVED','managerComment':'<b>Test & review</b>'}])
        route.fulfill(json=[])
    def block(route):
        external.append(route.request.url)
        route.abort()
    context.route('https://**', block)
    context.route('**/api/**', respond)
    page.add_init_script("""() => {
        const open = window.open;
        window.open = (...args) => {
            const popup = open(...args);
            popup.print = () => {};
            return popup;
        };
    }""")
    page.goto(base+'login')
    page.evaluate("localStorage.setItem('vms_auth',JSON.stringify({sessionToken:crypto.randomUUID(),companyId:'c1',companyCode:'ALPHA'}))")
    page.goto(base+'company-vehicles')
    page.get_by_role('tab',name='Company Vehicle Details').click()
    page.get_by_role('button',name='QR',exact=True).first.click()
    expect(page.get_by_role('img',name='Vehicle QR')).to_be_visible()
    assert decode(page) == payload
    with page.expect_popup() as opened:
        page.get_by_role('button',name='Print QR').click()
    assert decode(opened.value) == payload
    expect(opened.value.locator('body')).to_contain_text('<b>Code</b>')
    opened.value.close()
    assert not any('qrserver' in url or 'TEST-v1' in url for url in external)
    print('PASS original QR payload decoded from local display and print')
    page.goto(base+'vehicle-transfers')
    with page.expect_popup() as opened:
        page.get_by_role('button',name='Print',exact=True).click()
    expect(opened.value.locator('body')).to_contain_text('<b>Test & review</b>')
    assert not errors, errors
    print('PASS transfer document preserves literal comment text')
    browser.close()
