import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base=os.environ['WEB_ORIGIN']
stable=os.environ['STABLE_ORIGIN']
token=json.loads(os.environ['BUS_TEST_SESSIONS'])['claim_manager']
evidence=Path(os.environ['EVIDENCE_DIR'])
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    for mode,width,height in [('desktop',1440,900),('mobile',390,844)]:
        for path,title in [('new','Pengajuan Klaim Baru'),('master','Jenis Kendaraan'),('verify','Antrean Verifikasi & Persetujuan'),('kanban','Kanban Klaim'),('reports','Rekap per Periode'),('','Overview')]:
            boxes=[]
            for host,label in [(stable,'stable'),(base,'rebuild')]:
                ctx=browser.new_context(viewport={'width':width,'height':height},reduced_motion='reduce')
                ctx.add_cookies([{'url':host,'name':'fimo_session','value':token},{'url':host,'name':'fixture_claim','value':'1'}])
                page=ctx.new_page()
                response=page.goto(host+'/claim/'+path)
                assert response.ok,(response.status,path)
                heading=page.get_by_role('heading',name=title,exact=path!='master').first
                expect(heading).to_be_visible()
                boxes.append(heading.bounding_box())
                page.screenshot(path=str(evidence/f'claim-{path or "overview"}-{mode}-{label}.png'),animations='disabled')
                ctx.close()
            assert all(abs(boxes[0][k]-boxes[1][k])<=2 for k in ['x','y','height']), (path,boxes)
            print('CLAIM PASS',mode,path or 'overview',flush=True)
    ctx=browser.new_context(viewport={'width':1440,'height':900})
    ctx.add_cookies([{'url':base,'name':'fimo_session','value':token}])
    def master(entity, **fields):
        result=ctx.request.post(base+'/api/claim/master',headers={'origin':base},data={'_entity':entity,**fields})
        assert result.ok, result.text()
        return result.json()['id']
    v=master('vehicle',code='SYN',name='Synthetic')
    r=master('regulation',code='SYN',title='Synthetic')
    master('category',code='1.1',name='Synthetic component',vehicle_type_id=v,regulation_version_id=r,category_type='DIRECT_COST',is_input=True)
    page=ctx.new_page()
    page.goto(base+'/claim/new')
    page.locator('[name=vehicle_type_id]').select_option(v)
    page.locator('[name=regulation_version_id]').select_option(r)
    for field in ['operator_name','pic_name','pic_position']:
        page.locator('[name='+field+']').fill('SYN Browser')
    page.get_by_role('button',name='Buat Klaim').click()
    page.locator('input[name^=nominal_]').fill('100')
    page.get_by_role('button',name='Simpan Item & Hitung Ulang').click()
    expect(page.get_by_role('button',name='Ajukan untuk Verifikasi')).to_be_enabled()
    page.get_by_role('button',name='Ajukan untuk Verifikasi').click()
    expect(page.locator('h3 .pill').first).to_have_text('Dalam Verifikasi')
    print('CLAIM PASS create, save item, submit and read back',flush=True)
    ctx.close()
    browser.close()
