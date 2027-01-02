"""Shared VMS form checks with synthetic records and intercepted requests only."""
import os
from urllib.parse import parse_qs, urljoin, urlsplit
from playwright.sync_api import sync_playwright, expect

base = urljoin(os.environ['FLEET_URL'], '/')
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    p = browser.new_page(viewport={'width':390,'height':844})
    p.set_default_timeout(6500)
    p.route('https://**', lambda r:r.abort())
    errors, writes, reads, pending = [], [], [], []
    p.on('pageerror', lambda e: errors.append(str(e)))
    row = {'categoryId':0,'categoryCode':'TEST','categoryName':'Sample','isActive':True}
    fail_refresh = False
    def respond(route):
        global fail_refresh
        req = route.request
        url = urlsplit(req.url)
        if req.method != 'GET':
            writes.append((req.method,url.path,req.post_data_json if req.post_data else None))
            pending.append(route)
            return
        if url.path.endswith('/categories/0'):
            return route.fulfill(json=row)
        if url.path.endswith('/categories'):
            query = parse_qs(url.query)
            reads.append(query)
            if fail_refresh:
                fail_refresh = False
                return route.fulfill(status=503,json={'message':'List unavailable'})
            if query.get('categoryName_like') == ['older']:
                pending.append(route)
                return
            return route.fulfill(json={'items':[row]})
        route.fulfill(json=[])
    p.route('**/api/**', respond)
    p.goto(base+'login')
    p.evaluate("localStorage.setItem('vms_auth',JSON.stringify({sessionToken:crypto.randomUUID(),companyId:'test'}))")
    p.goto(base+'vehicle-categories')
    def button(name):
        return p.get_by_role('button',name=name,exact=True)
    dialog = p.get_by_role('dialog')
    table = p.locator('tbody')
    expect(table).to_contain_text('Sample')
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
    search = p.get_by_label('Category Name')
    with p.expect_request('**/categories?*older*'):
        search.fill('older')
    with p.expect_response('**/categories?*newer*'):
        search.fill('newer')
        button('Search').click()
    with p.expect_response('**/categories?*older*'):
        pending.pop().fulfill(json=[{**row,'categoryName':'Obsolete'}])
    p.wait_for_load_state('networkidle')
    expect(table).to_contain_text('Sample')
    assert reads[-1]['categoryName_like'] == ['newer']
    assert all(set(q) <= {'categoryName_like','sortBy','sortDir'} for q in reads), reads
    print('PASS mobile filters and delayed search response')
    button('New Vehicle Category').click()
    code = dialog.get_by_label('Category Code')
    name = dialog.get_by_label('Category Name')
    code.fill('   ')
    button('Create').click()
    expect(dialog.get_by_role('alert')).to_contain_text('Category Code is required')
    assert not writes
    code.fill('DEMO')
    name.fill('Example')
    assert dialog.evaluate('d=>d.scrollWidth<=d.clientWidth+1 && [...d.querySelectorAll(".MuiDialogContent-root")].every(e=>e.scrollWidth<=e.clientWidth+1)')
    with p.expect_request(lambda r:r.method=='POST'):
        button('Create').evaluate('b=>{ b.click(); b.click() }')
    expect(button('Close dialog')).to_be_disabled()
    expect(name).to_be_disabled()
    p.keyboard.press('Escape')
    p.mouse.click(2,2)
    expect(dialog).to_be_visible()
    assert len(writes) == 1
    pending.pop().fulfill(status=422,json={'message':'Choose another code'})
    expect(dialog.get_by_role('alert')).to_contain_text('Choose another code')
    expect(name).to_have_value('Example')
    code.fill('RETRY')
    with p.expect_request(lambda r:r.method=='POST'):
        button('Create').click()
    fail_refresh = True
    pending.pop().fulfill(json={'categoryId':1})
    expect(dialog).to_have_count(0)
    expect(p.get_by_role('alert')).to_contain_text('Record saved')
    button('Retry list').click()
    expect(table).to_contain_text('Sample')
    assert len(writes)==2 and writes[-1][2]['categoryCode']=='RETRY'
    print('PASS required fields, duplicate submit, dismissal lock, draft recovery and GET-only retry')
    button('Edit').click()
    expect(name).to_have_value('Sample')
    name.fill('Updated')
    with p.expect_request(lambda r:r.method=='PUT'):
        button('Update').click()
    assert writes[-1][1].endswith('/categories/0')
    pending.pop().fulfill(json=row)
    expect(dialog).to_have_count(0)
    button('Delete').click()
    with p.expect_request(lambda r:r.method=='DELETE'):
        dialog.get_by_role('button',name='Delete').evaluate('b=>{ b.click(); b.click() }')
    p.keyboard.press('Escape')
    expect(dialog).to_be_visible()
    pending.pop().fulfill(status=409,json={'message':'Record in use'})
    expect(dialog.get_by_role('alert')).to_contain_text('Record in use')
    dialog.get_by_role('button',name='Cancel').click()
    expect(dialog).to_have_count(0)
    assert [item[0] for item in writes] == ['POST','POST','PUT','DELETE']
    assert writes[-1][1].endswith('/categories/0')
    assert not errors,errors
    print('PASS zero-ID edit, duplicate delete guard and delete error')
    p.evaluate("localStorage.setItem('vms_auth',JSON.stringify({sessionToken:crypto.randomUUID(),companyAdmin:true}))")
    p.route('**/access/user-histories*',lambda r:r.fulfill(json={'content':[{'history_id':1,'action':'Sample event'}]}))
    p.goto(base+'user-histories')
    expect(table).to_contain_text('Sample event')
    p.route('**/access/user-histories*',lambda r:r.fulfill(status=503,json={'message':'History unavailable'}),times=1)
    p.get_by_label('Sort Dir').fill('desc')
    button('Search').click()
    expect(p.get_by_role('alert')).to_contain_text('History unavailable')
    expect(table).not_to_contain_text('Sample event')
    button('Refresh').click()
    expect(table).to_contain_text('Sample event')
    assert not errors,errors
    print('PASS read-only history envelope, failed search and refresh')
    browser.close()
