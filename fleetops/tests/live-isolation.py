"""Run against two local builds and a disposable live tenant. No API response interception."""
import os
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

live = os.environ["FLEET_LIVE_URL"]
preview = os.environ["FLEET_PREVIEW_URL"]
for url in [live, preview]:
    if urlsplit(url).hostname not in ("127.0.0.1", "localhost"):
        raise ValueError("Use loopback test builds only")

# Track reads as well as changes, including when a sample directory is malformed.
isolation = """
localStorage.setItem('fleetops.lk.v1', 'demo-fixture')
localStorage.setItem('fleetops.lk.field.v1', 'demo-field')
localStorage.setItem('fleetops-mode', 'field')
localStorage.setItem('fleetops.platform.v1', 'sample-directory')
sessionStorage.setItem('fleetops.active','sample-tenant')
window.demoReads=[]
const read=Storage.prototype.getItem
Storage.prototype.getItem=function(key){
  if (/^fleetops/.test(key)) window.demoReads.push(key)
  return read.call(this,key)
}
const openDb=indexedDB.open.bind(indexedDB)
indexedDB.open=function(name,...args){
  if(name.startsWith('fleetops.company.'))window.demoReads.push(name)
  return openDb(name,...args)
}
window.initialStorage=JSON.stringify([localStorage,sessionStorage])
"""


def check_isolated(page):
    assert page.evaluate("window.demoReads.length === 0")
    assert page.evaluate("JSON.stringify([localStorage,sessionStorage])===window.initialStorage")
    expect(page.locator(".adminHero")).to_have_count(0)


def sign_in(browser, username, url):
    page = browser.new_page()
    page.add_init_script(isolation)
    page.goto(url)
    page.get_by_label("Username.CompanyCode").fill(username)
    page.get_by_label("Password", exact=True).fill(os.environ["FLEET_PASSWORD"])
    with page.expect_response("**/fleetops/me") as response:
        page.get_by_text("Sign in", exact=True).click()
    assert response.value.ok
    membership = response.value.json()
    page.get_by_text(membership["companyName"], exact=True).wait_for()
    check_isolated(page)
    return page, membership


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    demo = browser.new_page()
    calls = []
    demo.on("request", lambda req: calls.append(req.url) if "/api/" in req.url else None)
    demo.goto(preview + "?preview=super-admin")
    demo.locator(".adminHero").wait_for()
    assert not calls
    assert demo.evaluate("!!localStorage.getItem('fleetops.lk.v1')")
    demo.close()

    unavailable = browser.new_page()
    unavailable.add_init_script(isolation)
    unavailable.goto(live + "?preview=super-admin")
    unavailable.get_by_label("Username.CompanyCode").fill(os.environ["FLEET_FIRST"])
    unavailable.get_by_label("Password", exact=True).fill(os.environ["FLEET_PASSWORD"])
    unavailable.context.set_offline(True)
    unavailable.get_by_text("Sign in", exact=True).click()
    unavailable.get_by_role("alert").wait_for()
    check_isolated(unavailable)
    expect(unavailable.get_by_text("Open company projects")).to_have_count(0)
    unavailable.close()

    first, owner = sign_in(browser, os.environ["FLEET_FIRST"], live + "?saas=erp")
    first.get_by_text("Open company projects").click()
    select = first.get_by_role("combobox")
    code = os.environ["FLEET_PROJECT"]
    option = select.locator("option").filter(has_text=code)
    expect(option).to_have_count(1)
    project = option.get_attribute("value")
    select.select_option(project)
    first.get_by_text("Project link").wait_for()
    assert first.url.endswith("#project/" + project)
    drill = os.getenv("FLEET_SYNTHETIC_DRILL") == "1"
    if drill:
        from uuid import uuid4

        def report(page):
            page.get_by_text("Routes and assurance").click()
            page.get_by_label("Reporting month").fill("2026-04")
            page.get_by_text("Load project reports").click()
            page.get_by_text("Cases opened this month", exact=False).wait_for(timeout=8000)

        reference = "DR-" + uuid4().hex
        report(first)
        first.get_by_text("Register case").click()
        first.get_by_label("Event date").fill("2026-04-02")
        first.get_by_label("Category").select_option("RECOVERY")
        first.get_by_label("Case reference").fill(reference)
        first.get_by_label("Control or follow-up").fill("Check totals")
        first.get_by_label("Review in days").fill("2")
        first.get_by_label("Reason", exact=True).fill("Synthetic restore")
        first.get_by_text("Record case").click()
        first.get_by_text("Saved.", exact=False).wait_for(timeout=8000)
        first.get_by_text("Load project reports").click()
        first.get_by_text(reference, exact=False).wait_for(timeout=8000)

    link = live + "#project/" + project
    second, colleague = sign_in(browser, os.environ["FLEET_SECOND"], link)
    assert owner["userId"] != colleague["userId"] and owner["companyId"] == colleague["companyId"]
    second.get_by_text("Project link").wait_for()
    expect(second.get_by_role("combobox")).to_have_value(project)

    if drill:
        report(second)
        case = second.locator("article").filter(has_text=reference).last
        case.get_by_text("Independent review").click()
        case.get_by_label("Event date").fill("2026-04-03")
        case.get_by_label("Evidence reference").fill("DR-EVIDENCE")
        case.get_by_label("Outcome").fill("Verified totals")
        case.get_by_text("Close case").click()
        second.get_by_text("Saved.", exact=False).wait_for(timeout=8000)
        first.get_by_text("Load project reports").click()
        first.get_by_text("Verified totals", exact=False).last.wait_for(timeout=8000)
        print("PASS: independent recovery case review")
    other, outside = sign_in(browser, os.environ["FLEET_OTHER"], link)
    assert outside["companyId"] != owner["companyId"]
    other.get_by_text("This project is unavailable to your account.").wait_for()
    expect(other.locator("article")).to_have_count(0)
    check_isolated(other)

    second.context.set_offline(True)
    second.get_by_text("Refresh membership").click()
    second.get_by_role("alert").wait_for()
    expect(second.get_by_text(owner["companyName"], exact=True)).to_have_count(0)
    expect(second.locator("article")).to_have_count(0)
    check_isolated(second)
    second.context.set_offline(False)
    second.get_by_text("Refresh membership").click()
    second.get_by_text("Project link").wait_for()
    with first.expect_response("**/auth/logout") as logout:
        first.get_by_text("Sign out").click()
    assert logout.value.ok
    first.get_by_text("Sign in", exact=True).wait_for()
    check_isolated(first)
    first.reload()
    first.get_by_text("Sign in", exact=True).wait_for()
    check_isolated(first)
    second.get_by_text("Refresh membership").click()
    second.get_by_text("Project link").wait_for()
    check_isolated(second)
    for page in [other, second]:
        with page.expect_response("**/auth/logout") as end:
            page.get_by_text("Sign out").click()
        assert end.value.ok
    browser.close()
    print("PASS: preview isolation, live sessions, project scope, outage, retry and logout")
