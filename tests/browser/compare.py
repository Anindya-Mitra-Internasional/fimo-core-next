import json, os, re, uuid
from urllib.parse import parse_qs, urlparse
from pathlib import Path
from urllib.request import Request, urlopen
from playwright.sync_api import sync_playwright,expect
from PIL import Image, ImageChops, ImageStat

evidence=Path(os.environ['EVIDENCE_DIR'])
fixture=Path(os.environ['FIXTURE_ROWS']).parent
tokens=json.loads(os.environ['BUS_TEST_SESSIONS'])
routes={'stable':os.environ['STABLE_ORIGIN'],'rebuild':os.environ['WEB_ORIGIN']}
path='/branding/buses'
out=[]
def passed(name):
    out.append(name)
    print('PASS',len(out),name,flush=True)
def fetch(method,suffix='',data=None):
    r=Request('http://127.0.0.1:3001/api/buses'+suffix,data=json.dumps(data).encode() if data else None,method=method,headers={'Cookie':'fimo_session='+tokens['manager'],'Origin':routes['rebuild'],'Content-Type':'application/json'})
    with urlopen(r) as res: return json.loads(res.read() or 'null')
def visit(page,name,suffix=''):
    page.goto(routes[name]+path+suffix,wait_until='domcontentloaded')
    expect(page.get_by_role('heading',name='Branding',exact=True)).to_be_visible(timeout=45000)
    page.locator('.nav-close').wait_for(state='attached')
    page.wait_for_timeout(550)
def create_session(browser,kind,role,viewport):
    ctx=browser.new_context(viewport=viewport,reduced_motion='reduce',permissions=['clipboard-read','clipboard-write'])
    ctx.add_cookies([{'name':'fimo_session','value':tokens[role],'url':routes[kind]}, {'name':'fixture_readonly','value':'1' if role=='reader' else '0','url':routes[kind]}])
    page=ctx.new_page()
    if kind=='stable':
        page.route('**/api/notifications*',lambda route:route.fulfill(json={'notifications':[], 'unreadCount':0,'totalCount':0}))
        def search(route):
            from urllib.parse import parse_qs,urlparse
            q=parse_qs(urlparse(route.request.url).query)['q'][0].lower()
            rows=json.loads((fixture/'fixtures.json').read_text())
            route.fulfill(json={'groups':[{'key':'bus','label':'Bus','hits':[{'title':b['no_polisi'],'href':path+'?q='+b['no_polisi'],'subtitle':b['route']} for b in rows if q in b['no_polisi'].lower()]}]})
        page.route('**/api/search?*',search)
        # Only the reference data transport is simulated. The pinned page and its
        # forms, confirmations, redirects and feedback render in real Chromium.
        def mutate(route):
            request=route.request
            fields={k:v[0] for k,v in parse_qs(request.post_data or '',keep_blank_values=True).items()}
            data=json.loads((fixture/'fixtures.json').read_text())
            suffix=urlparse(request.url).path.removeprefix('/api/branding/buses').strip('/')
            if suffix:
                item=next(b for b in data if b['id']==suffix)
                if fields.get('_action')=='delete':
                    data.remove(item)
                    result='ok=bus-dihapus'
                else:
                    item.update(fields)
                    result='ok=bus-diubah'
            else:
                plate=fields['no_polisi'].strip().upper()
                if any(b['no_polisi']==plate for b in data):
                    result='error=duplikat'
                else:
                    item={k:None for k in ('fleet_no','hull_no','operator','route','color','bus_type','media_bus','body_maker')}
                    data.append({**item,**fields,'no_polisi':plate,'id':str(uuid.uuid4())})
                    result='ok=bus-dibuat'
            (fixture/'fixtures.json').write_text(json.dumps(data))
            route.fulfill(status=303,headers={'Location':path+'?'+result},body='')
        page.route('**/api/branding/buses**',mutate)
    return ctx,page
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN','/usr/bin/chromium'),args=['--no-sandbox'])
    desktop={'width':1440,'height':900}
    assert fetch('GET') == [], 'Expected a new disposable fixture database'
    (fixture/'fixtures.json').write_text('[]')
    for kind in routes:
        ctx,page=create_session(browser,kind,'manager',desktop)
        visit(page,kind)
        expect(page.locator('.dt-empty')).to_contain_text('Belum ada data bus')
        ctx.close()
    passed('dua halaman menampilkan keadaan armada kosong')
    rows=[fetch('POST',data={'no_polisi':f'SYN {i:03d} AA','fleet_no':f'F{i:03d}','hull_no':f'H{i:03d}','route':'Koridor Demo','bus_type':'Bus Besar','color':'Hijau','body_maker':'Demo Karoseri','operator':'Operator Uji'}) for i in range(1,29)]
    (fixture/'fixtures.json').write_text(json.dumps(rows))
    for mode,size in [('desktop',desktop),('mobile',{'width':390,'height':844})]:
        shapes={}
        for kind in routes:
            ctx,page=create_session(browser,kind,'manager',size)
            visit(page,kind)
            expect(page.locator('.dt-range')).to_have_text('Menampilkan 1–25 dari 28 data')
            selectors=['.app-header','.main','.section-title','.card.anim-pop','.dt-toolbar','#buses-table']
            shapes[kind]={s:page.locator(s).first.bounding_box() for s in selectors}
            page.screenshot(path=str(evidence/f'{mode}-{kind}.png'),animations='disabled')
            if mode=='mobile':
                page.get_by_role('button',name='Buka menu navigasi').click()
                expect(page.locator('body')).to_have_class(re.compile('nav-open'))
                page.get_by_role('button',name='Tutup menu navigasi').click()
                page.get_by_role('button',name='Branding',exact=True).click()
                expect(page.get_by_role('dialog',name='Menu Branding TransJogja')).to_be_visible()
                page.get_by_role('button',name='Tutup menu',exact=True).click()
            else:
                expect(page.locator('.sidebar')).to_be_visible()
                page.get_by_role('button',name='Branding TransJogja').click()
                expect(page.locator('#links-branding')).to_have_attribute('aria-hidden','false')
                page.get_by_role('button',name='Branding TransJogja').click()
                expect(page.locator('#links-branding')).to_have_attribute('aria-hidden','true')
            page.get_by_role('button',name='Ganti tema terang / gelap').click()
            expect(page.locator('html')).to_have_attribute('data-theme','dark')
            page.reload()
            expect(page.locator('html')).to_have_attribute('data-theme','dark')
            page.get_by_role('button',name='Notifikasi',exact=True).click()
            expect(page.locator('.notification-empty')).to_have_text('Belum ada notifikasi.')
            page.get_by_title('Tutup',exact=True).click()
            page.locator('.account-btn').click()
            expect(page.locator('.account-dropdown')).to_contain_text('Staf Uji')
            page.keyboard.press('Escape')
            if mode=='desktop':
                page.get_by_role('searchbox',name='Pencarian',exact=True).fill('missing-synthetic')
                expect(page.locator('.dt-empty')).to_contain_text('Tidak ada bus pada filter ini.')
                visit(page,kind)
                page.get_by_role('link',name='Urutkan berdasarkan No. polisi').click()
                expect(page.locator('tbody td[data-col=no_polisi]').first).to_have_text('SYN 028 AA')
                page.get_by_role('link',name='10 baris per halaman').click()
                expect(page.locator('.dt-range')).to_have_text('Menampilkan 1–10 dari 28 data')
                page.get_by_role('link',name='Next ›').click()
                expect(page.locator('.dt-range')).to_have_text('Menampilkan 11–20 dari 28 data')
                page.get_by_role('button',name='Kolom',exact=True).click()
                page.get_by_role('checkbox',name='Karoseri',exact=True).uncheck()
                expect(page.locator('tbody td[data-col=body_maker]').first).to_be_hidden()
                page.locator('.dt-row-check').first.check()
                page.get_by_role('button',name='Salin no. polisi').click()
                assert page.evaluate('navigator.clipboard.readText()')=='SYN 018 AA'
                page.locator('summary').filter(has_text='Edit / Hapus').first.click()
                page.get_by_role('button',name='Hapus bus').first.click()
                expect(page.get_by_role('alertdialog')).to_be_visible()
                page.get_by_role('button',name='Batal',exact=True).click()
                page.get_by_role('textbox',name='Pencarian global').fill('SYN 001')
                expect(page.locator('.gs-hit').first).to_contain_text('SYN 001 AA')
            ctx.close()
        for sel in selectors:
            for key in ('x','y','width','height'):
                diff=abs(shapes['rebuild'][sel][key]-shapes['stable'][sel][key])
                assert diff<=1.1, (mode,sel,key,diff)
        (evidence/f'{mode}-layout.json').write_text(json.dumps(shapes,indent=2))
        a=Image.open(evidence/f'{mode}-stable.png').convert('RGB')
        b=Image.open(evidence/f'{mode}-rebuild.png').convert('RGB')
        print('Pixel mean absolute channel error',mode,ImageStat.Stat(ImageChops.difference(a,b)).mean,flush=True)
        passed(mode+' stable dan rebuild: tabel, navigasi, tema persisten, lonceng dan menu akun')
        if mode=='desktop': passed('stable dan rebuild: filter kosong, sort, pagination, kolom, clipboard, batal hapus, pencarian header')
    ctx,page=create_session(browser,'stable','manager',desktop)
    visit(page,'stable')
    page.get_by_label('No. polisi *').fill(' syn reference ')
    page.get_by_role('button',name='Tambah bus',exact=True).click()
    expect(page.locator('.alert.ok')).to_have_text('Bus ditambahkan.')
    page.get_by_label('No. polisi *').fill('SYN REFERENCE')
    page.get_by_role('button',name='Tambah bus',exact=True).click()
    expect(page.locator('.alert.error')).to_have_text('No. polisi sudah terdaftar.')
    visit(page,'stable','?q=SYN%20REFERENCE')
    page.get_by_text('Edit / Hapus',exact=True).click()
    page.get_by_placeholder('Tipe bus',exact=True).fill('Kecil')
    page.get_by_role('button',name='Simpan',exact=True).click()
    expect(page.locator('.alert.ok')).to_have_text('Bus diperbarui.')
    visit(page,'stable','?q=SYN%20REFERENCE')
    page.get_by_text('Edit / Hapus',exact=True).click()
    page.get_by_role('button',name='Hapus bus').click()
    page.get_by_role('button',name='Ya, hapus').click()
    expect(page.locator('.alert.ok')).to_have_text('Bus dihapus.')
    ctx.close()
    passed('alur stable: tambah, duplikat, simpan edit, dan konfirmasi hapus dengan transport fixture')
    ctx,page=create_session(browser,'rebuild','manager',desktop)
    visit(page,'rebuild')
    page.get_by_label('No. polisi *').fill('  syn ui 99  ')
    page.get_by_role('button',name='Tambah bus',exact=True).click()
    expect(page.locator('.alert.ok')).to_have_text('Bus ditambahkan.')
    page.get_by_label('No. polisi *').fill('syn ui 99')
    page.get_by_role('button',name='Tambah bus',exact=True).click()
    expect(page.locator('.alert.error')).to_have_text('No. polisi sudah terdaftar.')
    passed('tambah hanya nopol, normalisasi dan pesan duplikat via UI')
    visit(page,'rebuild','?q=SYN%20UI%2099')
    page.locator('summary').filter(has_text='Edit / Hapus').click()
    for label,value in [('Nomor armada','U1'),('Nomor lambung','U2'),('Operator','Operator Edit')]:
        page.get_by_role('textbox',name=label,exact=True).fill(value)
    page.get_by_placeholder('Tipe bus',exact=True).fill('Kecil')
    page.get_by_role('button',name='Simpan',exact=True).click()
    expect(page.locator('.alert.ok')).to_have_text('Bus diperbarui.')
    bus=fetch('GET','?q=Operator%20Edit')[0]
    assert [bus[x] for x in ['fleet_no','hull_no','operator','bus_type']]==['U1','U2','Operator Edit','Kecil']
    passed('edit identitas lengkap dari halaman Bus; API membaca nilai yang disimpan')
    visit(page,'rebuild','?q=SYN%20UI%2099')
    page.locator('summary').filter(has_text='Edit / Hapus').click()
    page.get_by_role('button',name='Hapus bus').click()
    page.get_by_role('button',name='Ya, hapus').click()
    expect(page.locator('.alert.ok')).to_have_text('Bus dihapus.')
    passed('konfirmasi hapus berhasil')
    ctx.close()
    for kind in routes:
        ctx,page=create_session(browser,kind,'reader',desktop)
        visit(page,kind)
        assert not page.get_by_role('button',name='Tambah bus').count()
        assert not page.get_by_text('Edit / Hapus',exact=True).count()
        ctx.close()
    passed('pembaca melihat tabel tanpa kontrol mutasi pada kedua aplikasi')
    ctx,page=create_session(browser,'rebuild','none',desktop)
    response=page.goto(routes['rebuild']+path)
    expect(page.get_by_role('heading',name='Akses dibatasi')).to_be_visible()
    assert not page.locator('#buses-table').count()
    ctx.close()
    passed('sesi tanpa izin tidak mendapat tabel di browser')
    browser.close()
(evidence/'checks.json').write_text(json.dumps(out,indent=2))
