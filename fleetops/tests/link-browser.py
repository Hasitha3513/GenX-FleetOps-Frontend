"""Exercise the Link comparison scenarios in a disposable FleetOps workspace."""
import os
from playwright.sync_api import expect, sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
    page = browser.new_page(viewport={'width': 390, 'height': 900})
    page.set_default_timeout(15000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(os.environ['FLEET_URL'] + '?saas=1')

    def click(name):
        page.get_by_role('button', name=name, exact=True).first.click()

    def width():
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')

    page.fill('[name=username]', 'platform')
    page.fill('[name=password]', 'FLEETOPS')
    click('Sign in')
    click('Companies')
    page.get_by_label('Industry filter').select_option(label='Construction')
    page.get_by_label('Company status').select_option(label='Due soon')
    expect(page.get_by_role('region', name='Companies')).to_contain_text('ABC Construction')
    width()
    click('Clear filters')
    click('Invoices & payments')
    page.get_by_text('Monthly seats and add-ons', exact=True).click()
    for key, value in dict(month='2028-02', full='10', extra='2', active='15', rate='1000', addon='1500').items():
        page.fill('[name='+key+']', value)
    expect(page.locator('main')).to_contain_text('Invoice LKR 12,534.48')
    expect(page.locator('main')).to_contain_text('Next full month LKR 13,500.00')
    width()
    click('Issue seat invoice')
    expect(page.get_by_role('status')).to_contain_text('Monthly seat invoice')
    page.reload()
    click('Invoices & payments')
    expect(page.locator('main')).to_contain_text('2028-02-01 – 2028-02-29')
    page.select_option('[name=cycle]', 'Monthly')
    page.fill('[name=start]', '2028-02-29')
    click('Issue invoice')
    expect(page.get_by_role('alert')).to_contain_text('overlaps')
    page.select_option('[name=status]', 'Bank')
    for key, value in dict(account='sample', ref='sample-payment', amount='100').items():
        page.fill('[name='+key+']', value)
    click('Record evidence')
    expect(page.locator('main')).to_contain_text('LKR 12,434.48')
    width()
    page.get_by_label('Company context').select_option(label='Metro Transport')
    expect(page.locator('main')).not_to_contain_text('2028-02-01')
    assert not errors, errors
    browser.close()
    print('PASS · directory, mobile quote, reload, overlapping dates, partial receipt and company isolation')
