import json, os, zipfile, uuid
from datetime import date,timedelta
from pathlib import Path
from urllib.request import Request,urlopen
from playwright.sync_api import sync_playwright,expect

stable,rebuild=os.environ['STABLE_ORIGIN'],os.environ['WEB_ORIGIN']
evidence=Path(os.environ['EVIDENCE_DIR'])
fixtures=Path(os.environ['FIXTURE_ROWS'])
cookie=json.loads(os.environ['BUS_TEST_SESSIONS'])['booking_manager']
def api(path,body=None):
    req=Request(os.environ['API_INTERNAL_URL']+'/api/'+path,data=json.dumps(body).encode() if body else None,
        headers={'content-type':'application/json','origin':rebuild,'cookie':'fimo_session='+cookie})
    with urlopen(req) as response:return json.load(response)

buses=[api('buses',{'no_polisi':'SYN BOOK '+str(i),'media_bus':'Synthetic Coach'}) for i in range(2)]
fixtures.write_text(json.dumps(api('buses')))
fixtures.with_name('bookings.json').write_text('[]')
start=date.today()+timedelta(days=360)
end=start+timedelta(days=29)
route='/branding/bookings'
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    def open_page(origin,viewport,path):
        ctx=browser.new_context(viewport=viewport,reduced_motion='reduce')
        ctx.add_cookies([{'url':origin,'name':'fimo_session','value':cookie},{'url':origin,'name':'fixture_booking','value':'1'}])
        page=ctx.new_page()
        page.route('**/api/notifications?*',lambda r:r.fulfill(json={'items':[],'unread':0}))
        page.goto(origin+path)
        return ctx,page
    desktop={'width':1440,'height':900}
    for size,label in [(desktop,'desktop'),({'width':390,'height':844},'mobile')]:
        metrics=[]
        for origin,kind in [(stable,'stable'),(rebuild,'rebuild')]:
            ctx,page=open_page(origin,size,route+'?baru=1')
            expect(page.locator('#brand_name')).to_be_visible()
            expect(page.locator('.m-empty')).to_have_text('Belum ada transaksi branding.')
            metrics.append([page.locator(sel).first.bounding_box() for sel in ['.app-header','.bus-picker','#brand_name','.branding-transaction-table']])
            page.screenshot(path=str(evidence/f'booking-{label}-{kind}.png'),animations='disabled',full_page=True)
            ctx.close()
        for a,b in zip(*metrics):
            for k in ('x','y','width','height'):assert abs(a[k]-b[k])<=1.1,(label,k,a,b)
        print('BOOKING PASS',label,'empty page and open creation form vs stable',flush=True)
    ctx,page=open_page(rebuild,desktop,route+'?baru=1')
    picker=page.locator('.bus-picker')
    picker.locator('input[type=search],input:not([type]),input[type=text]').first.fill('SYN BOOK 0')
    picker.get_by_role('checkbox').first.check()
    page.locator('#brand_name').fill('SYN Booking Browser')
    page.locator('#start_date').fill(start.isoformat());page.locator('#end_date').fill(end.isoformat())
    page.locator('form').filter(has=page.locator('#brand_name')).locator('button[type=submit]').click()
    expect(page.locator('.alert.ok')).to_contain_text('snapshot kosong')
    page.get_by_role('button',name='Detail (1 bus)').click()
    page.get_by_role('button',name='Tambah Bus',exact=True).click()
    dialog=page.get_by_role('dialog',name='Tambah bus ke grup')
    dialog.locator('#ab-bus').select_option(buses[1]['id'])
    dialog.get_by_role('button',name='Tambahkan Bus').click()
    expect(page.locator('.alert.ok')).to_contain_text('Peringatan harga')
    expect(page.get_by_role('button',name='Detail (2 bus)')).to_be_visible()
    print('BOOKING PASS create and add unpriced bus through modal',flush=True)
    rows=api('bookings')
    assert len(rows)==2 and all(r['original_snapshot'] is None for r in rows)
    fixtures.with_name('bookings.json').write_text(json.dumps(rows))
    for name in ['Penawaran','Konfirmasi']:
        with page.expect_download() as event:page.get_by_role('button',name=name,exact=True).click()
        with zipfile.ZipFile(event.value.path()) as archive:
            assert archive.testzip() is None
            xml=archive.read('word/document.xml').decode()
            assert '{{' not in xml, name
            assert ('SYN Booking Browser' in xml) if name=='Penawaran' else ('1 Unit' in xml and 'Nol Rupiah' in xml)
    print('BOOKING PASS both generated DOCX archives and rendered synthetic fields',flush=True)
    ctx.close()
    for origin in [stable,rebuild]:
        ctx,page=open_page(origin,desktop,route)
        page.get_by_role('button',name='Detail (2 bus)').click()
        expect(page.locator('.branding-reference-member')).to_have_count(2)
        ctx.close()
    print('BOOKING PASS populated group and member detail vs stable',flush=True)
    ctx,page=open_page(rebuild,desktop,route)
    page.locator('select[aria-label^="Status referensi"]').select_option('SELESAI')
    page.get_by_role('button',name='Terapkan ke semua bus').click()
    expect(page.locator('.m-empty')).to_contain_text('Belum ada transaksi branding.')
    page.goto(rebuild+'/branding/history');page.get_by_role('button',name='Detail (2 bus)').click()
    expect(page.locator('.branding-reference-member')).to_have_count(2);expect(page.get_by_text('Edit lengkap')).to_have_count(0)
    ctx.close()
    print('BOOKING PASS finished group opens as read-only history',flush=True)
    fixtures.with_name('bookings.json').write_text(json.dumps(api('bookings')))
    surfaces=[('/branding','Overview'),('/branding/kanban','Kanban Branding'),
              ('/branding/documents','Dokumen Administrasi per Transaksi'),
              ('/branding/pendapatan','Rekap Pendapatan per Bulan'),
              ('/branding/pendapatan/klaim','Klaim Pendapatan Branding'),
              ('/branding/rekap-bus','Rekap Bus Branding')]
    for path,heading in surfaces:
        for viewport,label in [(desktop,'desktop'),({'width':390,'height':844},'mobile')]:
            headings=[]
            for origin,kind in [(stable,'stable'),(rebuild,'rebuild')]:
                ctx,page=open_page(origin,viewport,path)
                heading_node=page.get_by_role('heading',name=heading,exact=False).first
                expect(heading_node).to_be_visible()
                headings.append(heading_node.inner_text().strip())
                page.screenshot(path=str(evidence/f'{path.split("/")[-1]}-{label}-{kind}.png'),animations='disabled')
                ctx.close()
            if path == '/branding/rekap-bus':
                assert headings[1] == 'Rekap Bus Branding Live', headings
            else:
                assert headings[0]==headings[1],(path,headings)
        print('BOOKING PASS',path,'desktop and mobile headings and screenshots vs stable',flush=True)
    browser.close()
