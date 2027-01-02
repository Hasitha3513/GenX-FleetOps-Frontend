"""Check the original VMS shell, forms and navigation with synthetic data."""
import os
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from playwright.sync_api import sync_playwright, expect

base = urljoin(os.environ['FLEET_URL'], '/')
axe = Path(__file__).resolve().parents[2] / 'node_modules/axe-core/axe.min.js'
errors, pending = [], []
hold_preference = False

def respond(route):
    path = urlsplit(route.request.url).path
    if path.endswith('/open-in-new-tab'):
        if hold_preference:
            pending.append(route)
            return
        return route.fulfill(json={'openInNewTab': False})
    route.fulfill(json=[])

def check_width():
    for selector in ['body', 'header', 'main']:
        delta = page.locator(selector).first.evaluate('el => el.scrollWidth - el.clientWidth')
        assert delta <= 1, (page.url, page.viewport_size, selector, delta)

def check_accessibility(name):
    if not page.evaluate("typeof axe !== 'undefined'"):
        page.add_script_tag(path=str(axe))
    results = page.evaluate("""async () => (await axe.run({
        runOnly: {type:'tag', values:['wcag2a','wcag2aa','wcag21aa']}
    })).violations.map(v => [v.id, v.nodes.map(n => n.target)])""")
    assert not results, (name, results)

def button(name):
    return page.get_by_role('button', name=name, exact=True)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    page = browser.new_page(viewport={'width':320,'height':740}, reduced_motion='reduce')
    page.set_default_timeout(8000)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('https://**', lambda r: r.abort())
    page.route('**/api/**', respond)
    page.goto(base+'login')
    expect(page.get_by_role('heading', level=1)).to_be_visible()
    button('Show password').click()
    expect(page.get_by_role('textbox', name='Password', exact=True)).to_have_attribute('type','text')
    button('Hide password').click()
    check_accessibility('login')
    page.evaluate("localStorage.setItem('vms_auth',JSON.stringify({sessionToken:crypto.randomUUID(),companyAdmin:true,companyCode:'ALPHA',companyId:'c1'}))")
    hold_preference = True
    with page.expect_request('**/open-in-new-tab'):
        page.goto(base+'vehicle-categories')
    check_width()
    page.keyboard.press('Tab')
    expect(page.get_by_role('link', name='Skip to main content')).to_be_focused()
    page.keyboard.press('Enter')
    expect(page.locator('main')).to_be_focused()
    check_accessibility('category page')
    toggle = button('Toggle navigation')
    toggle.click()
    nav = page.get_by_role('navigation',name='Main navigation')
    expect(nav).to_be_visible()
    expect(nav.locator('[aria-current=page]')).to_have_count(1)
    expect(nav.locator('[aria-expanded=true]')).to_have_count(1)
    preference = page.get_by_role('checkbox',name='Open in new tab')
    expect(preference).to_be_disabled()
    pending.pop().fulfill(json={'openInNewTab':False})
    expect(preference).to_be_enabled()
    with page.expect_request(lambda r: r.method=='PUT'):
        preference.check()
    expect(preference).to_be_disabled()
    pending.pop().fulfill(status=503,json={})
    expect(preference).not_to_be_checked()
    expect(page.get_by_role('alert')).to_contain_text('Could not save')
    hold_preference = False
    check_accessibility('mobile drawer')
    page.keyboard.press('Escape')
    expect(toggle).to_be_focused()
    expect(toggle).to_have_attribute('aria-expanded','false')
    assert toggle.evaluate("el => getComputedStyle(el).transitionDuration") == '0s'
    print('PASS keyboard skip, drawer, motion preference and preference rollback')

    button('New Vehicle Category').click()
    dialog = page.get_by_role('dialog')
    button('Create').click()
    code = dialog.get_by_label('Category Code')
    expect(code).to_be_focused()
    expect(code).to_have_attribute('aria-invalid','true')
    assert code.evaluate("el => !!document.getElementById(el.getAttribute('aria-describedby'))")
    assert dialog.evaluate("el => el.scrollWidth <= el.clientWidth + 1")
    check_accessibility('invalid form')
    page.keyboard.press('Escape')
    expect(button('New Vehicle Category')).to_be_focused()
    region = page.get_by_role('region',name='Vehicle Categories records')
    region.focus()
    expect(region).to_be_focused()
    print('PASS narrow form validation focus, description and keyboard table access')

    for route in ['role-permissions','user-permissions','employees','hired-vehicles','company-vehicles','user-service-access']:
        page.goto(base+route)
        page.locator('header').wait_for()
        if route=='employees':
            page.get_by_role('tab',name='Employee Overview').focus()
            page.keyboard.press('End')
            last = page.get_by_role('tab',name='Employee Performance Review')
            expect(last).to_be_focused()
            page.keyboard.press('Enter')
            expect(last).to_have_attribute('aria-selected','true')
        if route in ['company-vehicles','hired-vehicles']:
            title = 'Company Vehicle Profile' if route=='company-vehicles' else 'Hired Vehicle Profile'
            page.get_by_role('tab',name=title).click()
            for select in page.locator('main [role=combobox]').all():
                assert select.get_attribute('aria-labelledby')
        for width in [320,390,912,1280]:
            page.set_viewport_size({'width':width, 'height':800})
            expect(page.locator('header')).to_have_css('left', '0px' if width < 900 else '260px')
            check_width()
        page.set_viewport_size({'width':320,'height':740})
    page.goto(base+'role-permissions')
    button('Add Role Permission').wait_for()
    check_accessibility('access filters')
    button('Dark Mode').click()
    expect(button('Light Mode')).to_be_visible()
    check_accessibility('dark access filters')
    assert not errors, errors
    print('PASS responsive filters, profile tabs, light and dark access checks')
    browser.close()
