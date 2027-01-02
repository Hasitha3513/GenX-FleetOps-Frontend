from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import os
root=Path(__file__).resolve().parents[2]
base=os.getenv('FLEET_URL','http://127.0.0.1:5173/fleetops/')
with sync_playwright() as pw:
    engine=os.getenv('FLEET_BROWSER','chromium')
    browser=getattr(pw,engine).launch(executable_path=os.getenv(engine.upper()))
    p=browser.new_page(reduced_motion='reduce')
    p.goto(base+'?preview=super-admin')
    p.locator('.adminHero').wait_for()
    p.keyboard.press('Tab')
    expect(p.get_by_role('button',name='Skip to workspace')).to_be_focused()
    p.keyboard.press('Enter')
    expect(p.locator('main')).to_be_focused()
    failures=[]
    for route,selector in [('overview','.adminHero'),('fuel','.tanks'),('projects','.cpCards')]:
        p.goto(base+'#'+route)
        p.locator(selector).wait_for()
        if not p.evaluate('!!window.axe'):
            p.add_script_tag(path=str(root/'node_modules/axe-core/axe.min.js'))
        violations=p.evaluate("""async()=> (await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}})).violations.map(v=>[v.id,v.nodes.length,v.nodes.map(n=>[n.target,n.failureSummary])])""")
        print(route,violations,flush=True)
        failures.extend(violations)
    assert not failures, failures
    print('PASS · keyboard skip navigation and reduced motion browser run')
    browser.close()
