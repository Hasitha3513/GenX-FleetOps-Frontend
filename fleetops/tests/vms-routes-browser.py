"""Smoke-test registered VMS routes against a built frontend and synthetic reads."""
import os
import re
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from playwright.sync_api import sync_playwright

source = Path('src/app/AppRoutes.jsx').read_text()
routes = re.findall(r'<Route path="(/[^"]*)" element=\{([^\n]+)', source)
assert routes and any('<AdminOnly>' in element for _, element in routes)
base = urljoin(os.environ['FLEET_URL'], '/')
errors = []

def respond(route):
    path = urlsplit(route.request.url).path
    if route.request.method != 'GET' and not path.endswith('/auth/ping'):
        errors.append(('unexpected write', path))
    if path.endswith('/companies'):
        return route.fulfill(json=[dict(companyId='a', companyCode='ALPHA')])
    route.fulfill(json=[])

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    page = browser.new_page(reduced_motion='reduce')
    page.set_default_timeout(6000)
    page.route('https://**', lambda route: route.abort())
    page.route('**/api/**', respond)
    page.on('pageerror', lambda e: errors.append((page.url, str(e))))
    page.goto(base+'login')
    page.evaluate("""localStorage.vms_auth=JSON.stringify({sessionToken:crypto.randomUUID(),
        superAdmin:true,companyId:'a',companyCode:'ALPHA',userId:1})""")
    for width in [320,1280]:
        page.set_viewport_size(dict(width=width,height=800))
        for path, _ in routes:
            page.goto(urljoin(base,path))
            try:
                page.wait_for_function("""() => {
                    const main = document.querySelector('main#workspace')
                    return main && main.innerText.trim() && !main.innerText.includes('Loading page…')
                }""")
                page.evaluate("() => new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))")
                overflow = page.evaluate("""() => ['body','header','main'].filter(s=>{
                    const el=document.querySelector(s)
                    return el.scrollWidth-el.clientWidth>1
                })""")
                if overflow or urlsplit(page.url).path != path:
                    errors.append((width,path,overflow,page.url))
                    print(errors[-1])
            except Exception as exc:
                errors.append((width,path,str(exc)[:80]))
                print(errors[-1])
        print('Checked',len(routes),'routes at',width)
    page.evaluate("""localStorage.vms_auth=JSON.stringify({sessionToken:crypto.randomUUID(),
        companyId:'a',companyCode:'ALPHA',userId:2})""")
    for path, element in routes:
        if '<AdminOnly>' in element:
            page.goto(urljoin(base,path))
            page.wait_for_url(base)
    browser.close()
    assert not errors, errors
    print('PASS route rendering, width and admin redirects')

