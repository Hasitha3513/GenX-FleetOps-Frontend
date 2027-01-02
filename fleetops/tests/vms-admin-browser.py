"""Exercise the console with intercepted fixture reads and writes only."""
import os
from urllib.parse import urljoin, urlsplit
from playwright.sync_api import expect, sync_playwright

base = urljoin(os.environ['FLEET_URL'], '/')
writes, errors = [], []

def respond(route):
    req = route.request
    path = urlsplit(req.url).path
    if req.method != 'GET':
        writes.append((req.method, path))
        return route.fulfill(json={'ok': True})
    if path.endswith('/app-users'):
        return route.fulfill(json=[{'username':'fixture', 'password_hash':'hidden-field',
                                    'session':{'sessionToken':'hidden-field'}}])
    return route.fulfill(json=[])

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    page = browser.new_page(viewport={'width':390,'height':780})
    page.set_default_timeout(7000)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('https://**', lambda route: route.abort())
    page.route('**/api/**', respond)
    page.goto(base+'login')
    page.evaluate("""() => { Storage.prototype.setItem=()=>{throw new DOMException('Full')} }""")
    def button(name):
        return page.get_by_role('button', name=name, exact=True)
    button('Dark Mode').click()
    expect(button('Light Mode')).to_be_visible()
    page.reload()
    page.evaluate("""localStorage.vms_auth=JSON.stringify({sessionToken:crypto.randomUUID(),superAdmin:true})""")
    page.goto(base+'admin-console')
    page.get_by_role('combobox', name='Resource').click()
    page.get_by_role('option', name='Access - App Users').click()
    button('List').click()
    output = page.locator('main pre')
    expect(output).to_contain_text('fixture')
    assert output.inner_text().count('[redacted]') == 2
    assert 'hidden-field' not in output.inner_text()
    page.evaluate("""Object.defineProperty(navigator,'clipboard',{value:{
        writeText:async text=>{window.copied=text}
    }})""")
    button('Copy output').click()
    assert page.evaluate('window.copied') == output.inner_text()
    page.evaluate("() => { navigator.clipboard.writeText=async()=>{throw Error('denied')} }")
    button('Copied!').click()
    expect(page.get_by_text('Could not copy', exact=False)).to_be_visible()
    page.get_by_label('Record ID',exact=False).fill('0')
    page.once('dialog',lambda d:d.dismiss())
    button('Delete').click()
    assert not writes
    page.once('dialog',lambda d:d.accept())
    button('Delete').click()
    expect(output).to_contain_text('"ok": true')
    assert writes == [('DELETE','/api/v1/access/app-users/0')], writes
    page.route('**/dashboard-configs', lambda r: r.fulfill(json={'content':[
        dict(config_id=0, widget_name='Example', is_visible='false')
    ]}))
    for width in (320, 1280):
        page.set_viewport_size({'width':width,'height':800})
        page.goto(base+'dashboard-config')
        expect(page.get_by_label('Show Example')).not_to_be_checked()
        expect(button('Delete widget')).to_be_enabled()
        assert page.locator('main').evaluate('el=>el.scrollWidth <= el.clientWidth + 1')
    print('PASS dashboard config at 320 and 1280 pixels')
    assert not errors, errors
    print('PASS theme without storage, credential masking, clipboard results and confirmed delete')
    browser.close()

