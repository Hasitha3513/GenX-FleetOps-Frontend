"""Run with Python Playwright and a local Vite server. Only an isolated browser profile is written."""
import os
from playwright.sync_api import sync_playwright, expect

base = os.getenv('FLEET_URL', 'http://127.0.0.1:5173/fleetops/')
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    context = browser.new_context(viewport={'width': 1400, 'height': 900})
    p = context.new_page()
    p.set_default_timeout(8000)
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    def visit(path):
        p.goto(base+'#'+path)
        p.locator('main').wait_for()
        p.wait_for_timeout(150)
    def click(name):
        p.get_by_role('button', name=name, exact=True).first.click()
    def profile(name):
        visit('access')
        p.get_by_label('Active profile').select_option(name)
        p.wait_for_timeout(150)
    def state(expr):
        return p.evaluate("() => { const d=JSON.parse(localStorage.getItem('fleetops.lk.v1'));return "+expr+"}")
    def scan():
        click('Scan QR')
        p.locator('dialog input[placeholder]').fill('CP LA-3421')
        click('Continue')
    visit('dashboard')
    profile('Driverd3')
    visit('finance')
    expect(p.get_by_text('Select an authorized workspace',exact=False)).to_be_visible()
    visit('field')
    scan()
    p.context.set_offline(True)
    click('Start run')
    expect(p.get_by_text('Run started',exact=True)).to_be_visible()
    scan()
    meter=p.locator('dialog input[name="reading"]')
    meter.fill(str(state("d.vehicles[3].meter")+18))
    click('End run')
    expect(p.get_by_text('Run closed', exact=False)).to_be_visible()
    assert state('d.runs[0].state') == 'Pending'
    assert state('d.runs[0].to-d.runs[0].from') == 18
    assert state("d.office.entries.filter(x=>x.state==='Queued').length") == 2
    p.context.set_offline(False)
    click('Retry queue')
    assert state("d.office.entries.filter(x=>x.state==='Acknowledged locally').length") == 2
    profile('Supervisor')
    visit('approvals')
    click('Review')
    click('Approve run')
    assert state("d.runs.filter(x=>x.state==='Approved'&&x.review==='Ruwan Fernando').length") == 1
    assert state("d.runs[0].state") == 'Pending'
    profile('Storekeeper')
    visit('supply/count')
    click('New record')
    p.select_option('[name=part]','a0')
    p.select_option('[name=store]','s0')
    p.fill('[name=counted]','7')
    p.fill('[name=reason]','Inventory check')
    click('Save record')
    click('Open')
    p.fill('[name=reason]','Approve count')
    click('Approved')
    expect(p.get_by_text('A different authorized user',exact=False)).to_be_visible()
    profile('Administrator')
    visit('supply/count')
    click('Open')
    p.fill('[name=reason]','Recount verified')
    click('Approved')
    assert state("d.moves[0].action") == 'Adjustment'
    profile('Ownero0')
    visit('portal')
    expect(p.locator('main')).to_contain_text('Suresh Fernando')
    expect(p.locator('main')).not_to_contain_text('Isuru Motors')
    profile('Administrator')
    visit('settings')
    click('Switch to field preview')
    expect(p.get_by_text('Switch to sandbox')).to_be_visible()
    assert p.evaluate("JSON.parse(localStorage.getItem('fleetops.lk.field.v1')).runs.length") == 0
    click('Switch to sandbox')
    expect(p.get_by_text('Switch to field preview')).to_be_visible()
    assert state("d.runs[0].state") == 'Pending'
    # Each tab represents a preview account with its own session and a shared local store.
    other = p.context.new_page()
    other.on('pageerror', lambda error: errors.append(str(error)))
    other.goto(base+'#access')
    other.get_by_label('Active profile').select_option('Supervisor')
    other.goto(base+'#approvals')
    other.get_by_role('button', name='Review', exact=True).first.click()
    other.get_by_role('button', name='Approve run').click()
    expect(p.get_by_text('Updated from another tab')).to_be_visible()
    other.close()
    visit('access')
    p.fill('input[name=name]', 'Project reviewer')
    p.select_option('select[name=role]', 'Supervisor')
    p.select_option('select[name=project]', 'p0')
    click('Create profile')
    restricted = state("d.office.accounts.at(-1).id")
    profile(restricted)
    visit('runs')
    assert p.get_by_label('Project', exact=True).first.locator('option').count() <= 2
    profile('Administrator')
    visit('field')
    p.get_by_label('Language').select_option('සිංහල')
    click('කේතය කියවන්න')
    expect(p.get_by_text('අතින් ඇතුළත් කරන්න')).to_be_visible()
    p.keyboard.press('Escape')
    p.get_by_label('Language').select_option('தமிழ்')
    click('குறியீட்டை ஸ்கேன் செய்யவும்')
    expect(p.get_by_text('கையால் உள்ளிடவும்')).to_be_visible()
    p.keyboard.press('Escape')
    assert not errors,errors
    browser.close()
    print("PASS · two role handoffs, offline start/end and retry, next day approval, independent stock count, owner isolation and separate workspaces")
