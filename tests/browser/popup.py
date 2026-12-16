import json, os, subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
base=os.environ['WEB_ORIGIN']
fixtures=json.loads(os.environ['POPUP_FIXTURES'])
actor=fixtures['superadmin']['id']
count=0

def sql(query,params=[]):
    js="""import {Pool} from 'pg';let text='';for await(const c of process.stdin)text+=c;const [sql,params]=JSON.parse(text);const url=new URL(process.env.POPUP_DATABASE_URL);if(url.hostname!=='127.0.0.1'||!url.pathname.startsWith('/popup_'))throw Error('Synthetic DB only');const db=new Pool({connectionString:url.href});try{console.log(JSON.stringify((await db.query(sql,params)).rows));}finally{await db.end();}"""
    return json.loads(subprocess.run(['node','--input-type=module','-e',js],input=json.dumps([query,params]),text=True,capture_output=True,check=True).stdout)
def reset():
    sql('DELETE FROM staff_permission_limits WHERE staff_id=$1',[actor])
    sql('UPDATE staff SET must_change_password=false WHERE id=$1',[actor])
    sql("UPDATE staff_sessions SET expires_at=now()+interval '1 hour' WHERE staff_id=$1",[actor])
    sql("UPDATE module_registry SET enabled=true WHERE code='branding'")
def deny(status,permission):
    if status==403:sql('INSERT INTO staff_permission_limits VALUES($1,$2) ON CONFLICT DO NOTHING',[actor,permission])
    elif status==428:sql('UPDATE staff SET must_change_password=true WHERE id=$1',[actor])
    else:sql("UPDATE staff_sessions SET expires_at=now()-interval '1 minute' WHERE staff_id=$1",[actor])
def passed(name):
    global count
    count+=1
    print('PASS',count,name,flush=True)
def popup(page,status,url):
    modal=page.locator('dialog.request-feedback[open]')
    expect(modal).to_be_visible()
    expect(page).to_have_url(url)
    if status==403:
        evidence=Path('/tmp/fimo-popup-browser');evidence.mkdir(exist_ok=True)
        page.screenshot(path=str(evidence/('popup-'+str(page.viewport_size['width'])+'.png')))
    if status==401:expect(modal.get_by_role('link',name='Login ulang')).to_have_attribute('target','_blank')
    elif status==428:expect(modal.get_by_role('link',name='Ganti kata sandi')).to_have_attribute('target','_blank')
    else:expect(modal).to_contain_text('Minta admin')
    modal.get_by_role('button',name='Tutup',exact=True).click()

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN','/usr/bin/chromium'),args=['--no-sandbox'])
    context=browser.new_context()
    context.add_cookies([{'name':'fimo_session','value':fixtures['superadmin']['token'],'url':base}])
    page=context.new_page()
    sql("""INSERT INTO operasional_fakta
        SELECT d::date,t,m,round((i+extract(month FROM d))*factor,2)
        FROM generate_series('2024-12-01'::date,'2025-12-01'::date,'1 month') d,
        (VALUES ('1A',10),('2B',14),('10',18)) routes(t,i),
        (VALUES ('load_factor',2),('ritase',30),('headway_menit',0.5),('rtt_menit',4),
            ('kecepatan_kmj',1),('km_tempuh',350),('penumpang',850)) metrics(m,factor)""")
    sql("""INSERT INTO operasional_transaksi
        SELECT d::date,t,i*extract(month FROM d) FROM
        generate_series('2025-01-01'::date,'2025-12-01'::date,'1 month') d,
        (VALUES ('Kartu',3200),('QRIS',2000)) methods(t,i)""")
    page.set_viewport_size({'width':1440,'height':1000})
    page.goto(base+'/operasional/bus?periode=2025-01')
    expect(page.get_by_role('heading',name='Operasional Bus')).to_be_visible()
    expect(page.locator('article svg[role=img]')).to_have_count(6)
    expect(page.locator('article').first).to_contain_text('vs Des')
    page.get_by_label('Metrik',exact=True).select_option('ritase')
    expect(page.get_by_role('region',name='Ritase 2025')).to_be_visible()
    page.screenshot(path='/tmp/fimo-ops-bus.png',animations='disabled',full_page=True)
    passed('monthly metrics, December comparison, annual table and sparklines')
    page.get_by_label('Bulan',exact=True).select_option('6')
    deny(403,'operasional.refresh')
    url=page.url
    page.get_by_role('button',name='Refresh dari Sheet').click()
    popup(page,403,url)
    expect(page.get_by_label('Bulan',exact=True)).to_have_value('6')
    expect(page.get_by_label('Metrik',exact=True)).to_have_value('ritase')
    assert not sql('SELECT id FROM operasional_refresh_log')
    passed('denied refresh preserves month and metric')
    page.reload()
    expect(page.get_by_role('button',name='Refresh dari Sheet')).to_have_count(0)
    page.get_by_label('Bulan',exact=True).select_option('6')
    page.get_by_role('button',name='Tampilkan').click()
    expect(page.get_by_role('heading',name='Per trayek · Jun 2025')).to_be_visible()
    context.add_cookies([{'name':'oms-theme','value':'dark','url':base}])
    page.set_viewport_size({'width':390,'height':844})
    page.goto(base+'/operasional/transaksi?periode=2025-06')
    expect(page.get_by_text('perkiraan transaksi, aktual dapat dilihat di dashboard BRT',exact=False)).to_be_visible()
    expect(page.get_by_role('heading',name='Transaksi · Jun 2025')).to_be_visible()
    table=page.get_by_role('region',name='Transaksi',exact=True)
    assert table.evaluate("e=>e.scrollWidth<=e.clientWidth")
    expect(page.locator('html')).to_have_attribute('data-theme','dark')
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    page.screenshot(path='/tmp/fimo-ops-mobile.png',animations='disabled',full_page=True)
    passed('read-only period filter and mobile dark transaction view')
    reset()
    context.add_cookies([{'name':'oms-theme','value':'light','url':base}])
    page.set_viewport_size({'width':1280,'height':720})
    page.goto(base+'/branding/documents')
    page.locator('#n_perihal').fill('Origin test')
    page.get_by_role('button',name='Buat Nota Dinas').click()
    expect(page.locator('.alert.ok')).to_contain_text('Nota Dinas dibuat')
    assert len(sql("DELETE FROM notas WHERE body->>'perihal'='Origin test' RETURNING id"))==1
    for headers in [{},{'Origin':'https://wrong.invalid'}]:
        rejected=context.request.post(base+'/api/branding/nota',headers=headers,data={'perihal':'Rejected origin'})
        assert rejected.status==403 and rejected.json()['message']=='Origin tidak sesuai.'
    assert not sql("SELECT id FROM notas WHERE body->>'perihal'='Rejected origin'")
    passed('missing and foreign origins still rejected')
    page.goto(base+'/admin/users')
    expect(page.locator('aside a[href="/admin/modules"]')).to_have_count(0)
    page.get_by_role('link',name='Status Modul').click()
    expect(page.get_by_role('heading',name='Riwayat perubahan')).to_be_visible()
    page.screenshot(path='/tmp/fimo-access-tabs.png',animations='disabled',full_page=True)
    passed('superadmin manages global modules in access tab')
    passed('superadmin saves Nota with correct browser origin despite stale web config')
    context.close()
    for mode,width,height in [('desktop',1440,1000),('mobile',390,844)]:
        context=browser.new_context(viewport={'width':width,'height':height},reduced_motion='reduce')
        context.add_cookies([{'name':'fimo_session','value':fixtures['superadmin']['token'],'url':base}])
        page=context.new_page()
        for status in [403,428,401]:
            reset();page.goto(base+'/branding/documents');page.locator('#n_perihal').fill('Draft sintetis '+str(status))
            page.locator('#n_skema').select_option('TIGA_TAHAP')
            deny(status,'branding.documents.manage')
            page.locator('form:has(#n_perihal)').get_by_role('button').click()
            popup(page,status,base+'/branding/documents')
            expect(page.locator('#n_perihal')).to_have_value('Draft sintetis '+str(status))
            expect(page.locator('#n_skema')).to_have_value('TIGA_TAHAP')
            passed(mode+' server action '+str(status)+' preserves text and selection')

            reset();page.goto(base+'/branding/documents')
            form=page.locator('form:has(button:text("Unggah foto"))')
            form.locator('select').select_option(fixtures['bus'])
            form.locator('input[type=file]').set_input_files({'name':'synthetic.png','mimeType':'image/png','buffer':b'synthetic-file-bytes'})
            deny(status,'branding.documents.manage');form.get_by_role('button',name='Unggah foto',exact=True).click()
            popup(page,status,base+'/branding/documents')
            assert form.locator('input[type=file]').evaluate('(input)=>input.files[0].name')=='synthetic.png'
            expect(form.locator('select')).to_have_value(fixtures['bus'])
            passed(mode+' upload '+str(status)+' preserves File object and bus')

            reset();page.goto(base+'/admin/users')
            page.locator('#username').fill('popup_denied_'+str(status))
            page.locator('#display_name').fill('Synthetic unsaved')
            page.locator('#password').fill('SyntheticForm123')
            page.locator('#role_code').select_option('custom')
            deny(status,'platform.users.manage')
            page.get_by_role('button',name='Buat akun',exact=True).click()
            popup(page,status,base+'/admin/users')
            expect(page.locator('#username')).to_have_value('popup_denied_'+str(status))
            expect(page.locator('#display_name')).to_have_value('Synthetic unsaved')
            expect(page.locator('#role_code')).to_have_value('custom')
            assert not sql("SELECT id FROM staff WHERE username=$1",['popup_denied_'+str(status)])
            passed(mode+' native POST '+str(status)+' preserves form and writes nothing')

        # Header search is hidden on small screens; test the real fetch-driven input on desktop.
        if mode=='desktop':
            for status in [403,428,401]:
                reset();page.goto(base+'/branding/documents');page.locator('#n_perihal').fill('Background draft')
                deny(status,'platform.search.view')
                search=page.get_by_role('textbox',name='Pencarian global');search.fill('synthetic '+str(status))
                popup(page,status,base+'/branding/documents')
                expect(search).to_have_value('synthetic '+str(status));expect(page.locator('#n_perihal')).to_have_value('Background draft')
                passed('fetch '+str(status)+' popup preserves search and background form')
            reset();page.goto(base+'/branding/documents');page.locator('#n_perihal').fill('Navigation draft')
            deny(403,'platform.users.view')
            page.locator('aside').get_by_role('button', name='Pengaturan').click()
            page.locator('aside a[href="/admin/users"]').click()
            popup(page,403,base+'/branding/documents')
            expect(page.locator('#n_perihal')).to_have_value('Navigation draft')
            passed('denied navigation preserves original form')
        reset();page.goto(base+'/branding/documents');page.locator('#n_perihal').fill('Kill switch draft')
        sql("UPDATE module_registry SET enabled=false WHERE code='branding'")
        page.locator('form:has(#n_perihal)').get_by_role('button').click()
        expect(page.locator('dialog.request-feedback[open]')).to_contain_text('Modul sedang dinonaktifkan')
        popup(page,403,base+'/branding/documents');expect(page.locator('#n_perihal')).to_have_value('Kill switch draft')
        passed(mode+' module kill-switch remains enforced')
        reset();context.close()
    # Recover authentication in a new tab, preserving the original mounted draft.
    reset();context=browser.new_context()
    context.add_cookies([{'name':'fimo_session','value':fixtures['superadmin']['token'],'url':base}]);page=context.new_page()
    for status in [401,428]:
        page.goto(base+'/branding/documents');page.locator('#n_perihal').fill('Recovered draft '+str(status))
        deny(status,'branding.documents.manage');page.locator('form:has(#n_perihal)').get_by_role('button').click()
        modal=page.locator('dialog.request-feedback[open]');expect(modal).to_be_visible()
        with context.expect_page() as opened:
            modal.get_by_role('link',name='Login ulang' if status==401 else 'Ganti kata sandi',exact=True).click()
        auth=opened.value
        if status==401:
            auth.locator('#username').fill('popup_superadmin');auth.locator('#password').fill('WrongSyntheticPassword')
            auth.get_by_role('button',name='Masuk',exact=True).click()
            expect(auth.locator('dialog.request-feedback[open]')).to_contain_text('salah')
            auth.locator('dialog.request-feedback[open]').get_by_role('button',name='Tutup',exact=True).click()
            expect(auth.locator('#username')).to_have_value('popup_superadmin')
            auth.locator('#password').fill('SyntheticPopup123');auth.get_by_role('button',name='Masuk',exact=True).click()
        else:
            # Gate remains locked while the password tab is open.
            assert context.request.get(base+'/api/branding/nota').status==428
            auth.locator('[name=current_password]').fill('SyntheticPopup123')
            auth.locator('[name=new_password]').fill('SyntheticPopup456')
            auth.locator('[name=confirm_password]').fill('SyntheticMismatch')
            auth.get_by_role('button',name='Simpan password baru',exact=True).click()
            expect(auth.locator('dialog.request-feedback[open]')).to_contain_text('tidak cocok')
            auth.locator('dialog.request-feedback[open]').get_by_role('button',name='Tutup',exact=True).click()
            expect(auth.locator('[name=new_password]')).to_have_value('SyntheticPopup456')
            auth.locator('[name=confirm_password]').fill('SyntheticPopup456')
            auth.get_by_role('button',name='Simpan password baru',exact=True).click()
        expect(auth).to_have_url(base+'/home');auth.close()
        modal.get_by_role('button',name='Tutup',exact=True).click()
        expect(page.locator('#n_perihal')).to_have_value('Recovered draft '+str(status))
        page.locator('form:has(#n_perihal)').get_by_role('button').click()
        expect(page.locator('.alert.ok')).to_contain_text('Nota Dinas dibuat')
        assert len(sql("SELECT id FROM notas WHERE body->>'perihal'=$1",['Recovered draft '+str(status)]))==1
        passed(str(status)+' recovery in new tab, validation popup, original draft saved exactly once')
    page.goto(base+'/branding/documents');page.get_by_role('button',name='Hapus',exact=True).first.click()
    deny(403,'branding.documents.manage')
    page.get_by_role('button',name='Ya, hapus',exact=True).click()
    popup(page,403,base+'/branding/documents')
    expect(page.get_by_role('alertdialog',name='Konfirmasi hapus')).to_be_visible()
    assert len(sql('SELECT id FROM notas'))==2
    passed('delete server action denied without deleting draft or closing original confirmation')
    reset();context.close()
    # Direct loads should reach the login form in the same tab.
    for route, stale in [('/', False), ('/branding/documents', False), ('/', True)]:
        context=browser.new_context()
        if stale:
            context.add_cookies([{'name':'fimo_session','value':'unissued-session','url':base}])
        page=context.new_page()
        page.goto(base+route)
        expect(page).to_have_url(base+'/login')
        expect(page.locator('#username')).to_be_visible()
        expect(page.locator('dialog.request-feedback[open]')).to_have_count(0)
        expect(page.get_by_text('Halaman belum dapat dibuka.',exact=True)).to_have_count(0)
        assert len(context.pages)==1
        passed('direct login '+route+(' with invalid session' if stale else ' without session'))
        context.close()
    context=browser.new_context();context.add_cookies([{'name':'fimo_session','value':fixtures['custom']['token'],'url':base}]);page=context.new_page()
    for route,selector in [('/home','main'),('/branding/documents','text=Nota Dinas ke Legal'),('/spm','text=Denda SPM'),('/photo-stamp','iframe[title="PhotoStamp — Laporan Lembur"]')]:
        page.goto(base+route);expect(page.locator(selector).first).to_be_visible()
        expect(page.locator('dialog.request-feedback[open]')).to_have_count(0)
        passed('custom can open '+route)
    page.goto(base+'/admin/users');popup(page,403,base+'/admin/users');passed('custom admin remains denied')
    sql("INSERT INTO role_permissions SELECT 'custom',code FROM permissions WHERE code IN ('claim.reports.view','branding.reports.view','branding.documents.manage','platform.roles.manage','platform.users.view')")
    page.goto(base+'/home')
    expect(page.locator('main a[href="/claim/reports"]')).to_be_visible()
    page.locator('aside').get_by_role('button',name='Klaim Subsidi').click()
    page.locator('aside a[href="/claim/reports"]').click()
    expect(page.get_by_role('heading',name='Rekap per Periode')).to_be_visible()
    page.goto(base+'/claim')
    popup(page,403,base+'/claim')
    passed('custom claim report without dashboard access')
    page.goto(base+'/branding/documents')
    page.locator('#n_perihal').fill('Custom draft')
    page.get_by_role('button',name='Buat Nota Dinas').click()
    expect(page.locator('.alert.ok')).to_contain_text('Nota Dinas dibuat')
    assert len(sql("SELECT id FROM notas WHERE body->>'perihal'='Custom draft'"))==1
    passed('custom with explicit document management saves Nota')
    page.goto(base+'/admin/users')
    expect(page.get_by_role('heading',name='Manajemen Akses')).to_be_visible()
    expect(page.locator('a[href="/admin/modules"]')).to_have_count(0)
    assert context.request.get(base+'/api/admin/modules').status==403
    denied=context.request.post(base+'/api/admin/modules/spm',headers={'Origin':base},data={'enabled':'false'})
    assert denied.status==403 and 'superadmin' in denied.json()['message']
    assert sql("SELECT enabled FROM module_registry WHERE code='spm'")[0]['enabled']
    passed('delegated role managers cannot list or toggle global modules')
    context.close();browser.close()
print('POPUP BROWSER',count,'/',count,flush=True)
