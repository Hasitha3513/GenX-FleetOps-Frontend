"""Responsive smoke coverage for all workspaces. Run with the Vite server up."""
from pathlib import Path
import json
import os
import subprocess
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[2]
base = os.getenv("FLEET_URL", "http://127.0.0.1:5173/fleetops/")
script = """
import {features} from './fleetops/src/enterprise/registry.ts'
import {names} from './fleetops/src/enterprise/boards.ts'
console.log(JSON.stringify([features,names]))
"""
features, boards = json.loads(subprocess.check_output(
    ["node", "--experimental-strip-types", "--input-type=module", "-e", script], cwd=root
))
assert len(boards) == 12
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    p = browser.new_page()
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.set_default_timeout(8000)
    p.goto(base)
    p.get_by_role("button", name="Search workspace").click()
    p.locator('dialog input[type=search]').fill("A035")
    p.locator("dialog .results button").first.click()
    expect(p.locator(".station h2").first).to_have_text("Fuel vouchers")
    for width in (1400,390):
        p.set_viewport_size({"width": width, "height": 900})
        def verify(route):
            assert not errors, errors
            assert p.evaluate("document.documentElement.scrollWidth") <= width+1, route
        for name in boards:
            p.goto(base+"#boards/"+name.replace(" ", "-"))
            expect(p.locator(".boardTop h1")).to_have_text(name+" dashboard")
            expect(p.locator(".boardKpis strong")).to_have_count(4)
            if name == "Live tracking":
                p.get_by_label("Play or pause").click()
            else:
                p.locator(".boardCharts .recharts-surface").first.wait_for()
            verify(name)
        for feature in features:
            address=feature["area"]+"/"+feature["key"]
            p.goto(base+"#"+address)
            if feature['key']=='supplier':
                p.get_by_role('button',name='Register supplier').click()
                p.get_by_role('button',name='Save supplier').wait_for()
                verify(address)
                continue
            expect(p.locator(".station .workspaceTitle h2")).to_have_text(feature["title"])
            if feature["fields"]:
                p.get_by_role("button", name="New record",exact=True).click()
                if feature['key'] in ('tank','receipt'):
                    p.get_by_label('Storage project').select_option(index=1)
                    p.get_by_text('Add another tank',exact=True).wait_for()
                else:
                    p.locator(".station form").first.wait_for()
            verify(address)
        print(f"PASS · {width}px · {len(boards)} boards and {len(features)} workflows")
    browser.close()
