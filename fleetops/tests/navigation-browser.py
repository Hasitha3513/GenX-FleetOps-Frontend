"""One navigation entry per workspace, old links, project context and restricted tabs."""
import os
from playwright.sync_api import sync_playwright, expect

base = os.getenv('FLEET_URL','http://127.0.0.1:5194/fleetops/')
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    p=b.new_page(viewport={'width':1400,'height':900})
    p.set_default_timeout(5000)
    p.goto(base+'?preview=super-admin')
    side=p.locator('aside nav')
    tabs=p.locator('.workspaceTabs')
    expect(side.locator('button')).to_have_count(17)
    side.get_by_role('button',name='Fuel',exact=True).click()
    expect(tabs.locator('button')).to_have_count(8)
    tabs.get_by_text('Fuel vouchers',exact=True).click()
    expect(p.locator('.workspaceTitle h2')).to_have_text('Fuel vouchers')
    expect(side.locator('.active')).to_have_text('Fuel')
    tabs.get_by_text('Fuel storage',exact=True).click()
    p.get_by_label('Storage project').select_option('p0')
    p.get_by_text('Back to project',exact=True).click()
    expect(p).to_have_url(base+'#settings/project~p0')
    p.get_by_role('button',name='Fuel storage',exact=True).click()
    expect(p.get_by_label('Storage project')).to_have_value('p0')
    p.set_viewport_size({'width':390,'height':900})
    for route,title in [('approvals','Running charts'),('workshop/card','Maintenance & workshop'),('transfers','Stores & inventory'),('vehicles','Master Plant'),('projects','Projects'),('supply/supplier','Suppliers'),('energy/dip','Fuel')]:
        p.goto(base+'#'+route)
        expect(side.locator('.active')).to_contain_text(title)
        assert p.evaluate('document.documentElement.scrollWidth')<=391,route
    p.evaluate("sessionStorage.setItem('fleetops-actor','Storekeeper')")
    p.reload()
    expect(tabs.locator('button')).to_have_count(7)
    expect(p.get_by_text('Fuel storage',exact=True)).to_have_count(0)
    p.goto(base+'#energy/tank')
    p.get_by_role('button',name='New record').click()
    p.locator('.station form').first.wait_for()
    print('PASS · 17 navigation entries, eight Fuel tabs, old routes, project context and scoped Storekeeper')
    b.close()
