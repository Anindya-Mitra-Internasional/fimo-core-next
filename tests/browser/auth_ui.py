import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base=os.environ['PLATFORM_ORIGIN']
out=Path(os.environ.get('EVIDENCE_DIR','/tmp/fimo-auth-browser-evidence'))
out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    for mode,width,height in [('desktop',1440,900),('mobile',390,844)]:
        context=browser.new_context(viewport={'width':width,'height':height},reduced_motion='reduce')
        page=context.new_page()
        page.goto(base+'/branding/buses')
        expect(page).to_have_url(base+'/login')
        expect(page.locator('#username')).to_be_visible()
        expect(page.locator('dialog.request-feedback[open]')).to_have_count(0)
        assert len(context.pages)==1
        page.locator('#username').fill('superadmin')
        page.locator('#password').fill('SyntheticBrowser123' if mode=='desktop' else 'SyntheticBrowser456')
        page.get_by_role('button',name='Masuk',exact=True).click()
        if mode=='desktop':
            expect(page).to_have_url(base+'/change-password?forced=1')
            page.locator('[name=current_password]').fill('SyntheticBrowser123')
            page.locator('[name=new_password]').fill('SyntheticBrowser456')
            page.locator('[name=confirm_password]').fill('SyntheticBrowser456')
            page.locator('button[type=submit]').click()
        expect(page).to_have_url(base+'/home')
        page.goto(base+'/admin/users')
        expect(page.get_by_role('heading',name='Manajemen Akses')).to_be_visible()
        page.locator('#username').fill('synthetic_'+mode)
        page.locator('#display_name').fill('Synthetic '+mode)
        page.locator('#role_code').select_option('custom')
        page.locator('#password').fill('SyntheticUser123')
        page.get_by_role('button',name='Buat akun',exact=True).click()
        expect(page.get_by_role('heading',name='Synthetic '+mode,exact=True)).to_be_visible()
        page.locator('label').filter(has=page.locator('[name="permission_branding.bus.view"]')).click()
        page.get_by_role('button',name='Simpan akses modul',exact=True).click()
        expect(page.locator('[name="permission_branding.bus.view"]')).to_be_checked()
        page.screenshot(path=str(out/(mode+'-user-access.png')),full_page=True,animations='disabled')
        page.locator('.account-btn').click()
        page.get_by_role('menuitem',name='Ganti Password').click()
        expect(page).to_have_url(base+'/change-password')
        page.goto(base+'/home')
        page.locator('.account-btn').click()
        page.get_by_role('menuitem',name='Keluar').click()
        expect(page).to_have_url(base+'/login')
        page.goto(base+'/admin/users')
        expect(page).to_have_url(base+'/login')
        expect(page.locator('#username')).to_be_visible()
        expect(page.locator('dialog.request-feedback[open]')).to_have_count(0)
        assert len(context.pages)==1
        context.close()
    browser.close()
