import json,os,base64
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
stable,rebuild=os.environ['STABLE_ORIGIN'],os.environ['WEB_ORIGIN']
evidence=Path(os.environ['EVIDENCE_DIR'])
cookie=json.loads(os.environ['BUS_TEST_SESSIONS'])['booking_manager']
path='/branding/documents'
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    def page_for(origin,size):
        ctx=browser.new_context(viewport=size,reduced_motion='reduce')
        ctx.add_cookies([{'url':origin,'name':'fimo_session','value':cookie},{'url':origin,'name':'fixture_booking','value':'1'}])
        page=ctx.new_page();page.goto(origin+path)
        return ctx,page
    desktop={'width':1440,'height':900}
    for mode,size in [('desktop',desktop),('mobile',{'width':390,'height':844})]:
        geometry=[]
        for origin,kind in [(stable,'stable'),(rebuild,'rebuild')]:
            ctx,page=page_for(origin,size)
            expect(page.get_by_text('Belum ada Nota Dinas.')).to_be_visible()
            page.locator('#n_skema').select_option('TIGA_TAHAP')
            geometry.append([page.locator(css).bounding_box() for css in ['#n_booking','#n_skema','#n_perihal','#n_t3']])
            page.screenshot(path=str(evidence/f'nota-{mode}-{kind}.png'),animations='disabled');ctx.close()
        for a,b in zip(*geometry):
            for key in ('x','y','height','width'):assert abs(a[key]-b[key])<=1.1,(mode,key,a,b)
        print('NOTA PASS creation form and schedule layout vs stable',mode,flush=True)
    ctx,page=page_for(rebuild,desktop)
    page.get_by_label('Perihal',exact=True).fill('SYN Nota browser')
    page.get_by_role('button',name='Buat Nota Dinas').click()
    expect(page.locator('.alert.ok')).to_contain_text('Nota Dinas dibuat')
    response=ctx.request.get(rebuild+'/api/branding/nota');assert response.ok
    notes=response.json()['notas'];assert len(notes)==1
    Path(os.environ['FIXTURE_ROWS']).with_name('notas.json').write_text(json.dumps(notes));ctx.close()
    for origin in [stable,rebuild]:
        ctx,page=page_for(origin,desktop)
        page.get_by_role('button',name='Check & Sign').click()
        modal=page.get_by_role('dialog');expect(modal).to_contain_text('Anda belum mengunggah TTD')
        expect(modal.get_by_role('button',name='Tanda Tangani',exact=True)).to_be_disabled();ctx.close()
    print('NOTA PASS both signing dialogs block missing PNG',flush=True)
    ctx,page=page_for(rebuild,desktop)
    data=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/d2kAAAAASUVORK5CYII=')
    r=ctx.request.post(rebuild+'/api/branding/nota/signature',headers={'origin':rebuild},multipart={'file':{'name':'SYN.png','mimeType':'image/png','buffer':data}})
    assert r.ok,r.status
    page.reload();page.get_by_role('button',name='Check & Sign').click()
    page.get_by_role('dialog').get_by_role('button',name='Tanda Tangani',exact=True).click()
    expect(page.locator('.alert.ok')).to_contain_text('ditandatangani')
    page.get_by_role('button',name='Finalkan').click();expect(page.locator('.alert.ok')).to_contain_text('difinalkan')
    assert ctx.request.get(rebuild+'/api/branding/nota/'+notes[0]['id']+'/pdf').body().startswith(b'%PDF')
    page.get_by_role('button',name='Buat surat pengganti').click()
    expect(page.get_by_text('Menggantikan',exact=False).first).to_be_visible()
    print('NOTA PASS sign, finalize, download and linked replacement in browser',flush=True)
    ctx.close();browser.close()
