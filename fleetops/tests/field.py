"""Keyboard and accessible-name coverage for a returned run in an isolated browser."""
import os
from playwright.sync_api import sync_playwright, expect

base = os.getenv('FLEET_URL', 'http://127.0.0.1:5173/fleetops/')
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    for lang, scan, proceed, start, end, inspect, note, send in [
        ('සිංහල','කේතය කියවන්න','ඉදිරියට','ධාවනය අරඹන්න','ධාවනය අවසන් කරන්න','වාහන පරීක්ෂාව','නිවැරදි කිරීමේ හේතුව','නැවත යවන්න'),
        ('தமிழ்','குறியீட்டை ஸ்கேன் செய்யவும்','தொடரவும்','பயணத்தைத் தொடங்கவும்','பயணத்தை முடிக்கவும்','வாகனச் சோதனை','திருத்தக் காரணம்','மீண்டும் அனுப்பு')
    ]:
        p = browser.new_page(viewport={'width':390,'height':900})
        errors = []
        p.on('pageerror',lambda e: errors.append(str(e)))
        p.set_default_timeout(5000)
        p.goto(base+'#access')
        p.get_by_label('Active profile').select_option('Driverd3')
        p.get_by_label('Language').select_option(lang)
        p.get_by_text(inspect, exact=True).press('Enter')
        p.locator('details select[name=vehicle]').select_option('v3')
        for field in ['phase','brakes','tyres','lights','leaks','result']:
            p.locator(f'details select[name={field}]').select_option(index=1)
        p.locator('input[name=findings]').fill('OK')
        p.locator('details button.primary').first.press('Enter')
        assert p.evaluate("JSON.parse(localStorage['fleetops.lk.v1']).office.entries[0].kind")=='inspection'
        def button(name):
            return p.get_by_role('button',name=name,exact=True).first
        p.context.set_offline(True)
        for action in [start,end]:
            button(scan).press('Enter')
            p.locator('dialog input[placeholder]').fill('CP LA-3421')
            button(proceed).press('Enter')
            if action==end:
                meter=p.evaluate("JSON.parse(localStorage['fleetops.lk.v1']).runs[0].from")
                p.locator('dialog input[name=reading]').fill(str(meter+12))
            button(action).press('Enter')
            expect(p.locator('dialog')).to_have_count(0)
        p.context.set_offline(False)
        # Place the just-closed run into the returned state without waiting a calendar day.
        p.evaluate("""()=>{const d=JSON.parse(localStorage['fleetops.lk.v1'])
          Object.assign(d.runs[0],{state:'Returned',reason:'Meter'})
          localStorage['fleetops.lk.v1']=JSON.stringify(d)}""")
        p.reload()
        p.get_by_label(note).fill('Corrected')
        assert note in p.locator('main').aria_snapshot()
        button(send).press('Enter')
        expect(button(send)).to_have_count(0)
        assert p.evaluate("JSON.parse(localStorage['fleetops.lk.v1']).runs[0].state")=='Pending'
        assert not errors,errors
        print('PASS ·', lang, '· inspection, offline keyboard start/end, accessible correction form and resubmission')
        p.close()
    browser.close()
