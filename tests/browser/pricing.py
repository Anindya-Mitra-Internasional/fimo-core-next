import json, os
from pathlib import Path
from urllib.parse import parse_qs
from playwright.sync_api import sync_playwright, expect

stable, rebuild = os.environ['STABLE_ORIGIN'], os.environ['WEB_ORIGIN']
evidence = Path(os.environ['EVIDENCE_DIR'])
fixture = Path(os.environ['FIXTURE_ROWS']).with_name('pricing.json')
tokens = json.loads(os.environ['BUS_TEST_SESSIONS'])
path = '/branding/pricing'
entries = [{'mediaBus':'Bus Uji','spaceIklan':'Indoor A','durations':{'1':125000,'3':300000}},
           {'mediaBus':'Bus Uji','spaceIklan':'Full Body','durations':{'1':150000}}]

def opened(browser, origin, size, reader=False):
    ctx = browser.new_context(viewport=size, reduced_motion='reduce')
    ctx.add_cookies([{'url':origin,'name':'fimo_session','value':tokens['pricing_reader' if reader else 'pricing_manager']},
                     {'url':origin,'name':'fixture_readonly','value':'1' if reader else '0'},
                     {'url':origin,'name':'fixture_pricing','value':'1'}])
    page = ctx.new_page()
    if origin==stable:
        def publish(route):
            fields=parse_qs(route.request.post_data or '')
            fixture.write_text(json.dumps({'version':1,'price_matrix':{'entries':json.loads(fields['entries'][0])},
                'ppn_enabled':'ppn_enabled' in fields,'ppn_percent':11}))
            route.fulfill(status=303,headers={'Location':path+'?ok=pricing-v1'},body='')
        page.route('**/api/branding/pricing',publish)
    page.goto(origin+path)
    expect(page.get_by_role('heading',name='Branding',exact=True)).to_be_visible(timeout=45000)
    page.wait_for_timeout(350)
    return ctx,page

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN','/usr/bin/chromium'),args=['--no-sandbox'])
    desktop={'width':1440,'height':900}
    for origin in (stable,rebuild):
        ctx,page=opened(browser,origin,desktop)
        expect(page.get_by_text('Pricelist belum dikonfigurasi.',exact=False)).to_be_visible()
        expect(page.locator('#ppn_percent')).to_have_value('11')
        if origin==rebuild: assert page.locator('#ppn_percent').get_attribute('readonly') is not None
        page.locator('#entries').fill(json.dumps(entries))
        page.get_by_role('checkbox',name='PPN aktif').uncheck()
        page.get_by_role('button',name='Terbitkan versi baru').click()
        expect(page.get_by_role('heading',name='Pricelist aktif — versi 1')).to_be_visible()
        expect(page.locator('#pricing-table tbody tr')).to_have_count(2)
        expect(page.get_by_text('PPN: nonaktif.',exact=False)).to_be_visible()
        ctx.close()
    print('PRICING PASS 1 empty page, publish and PPN toggle on both applications',flush=True)
    for mode,size in [('desktop',desktop),('mobile',{'width':390,'height':844})]:
        texts=[]; bounds=[]
        for label,origin in [('stable',stable),('rebuild',rebuild)]:
            ctx,page=opened(browser,origin,size)
            expect(page.locator('#pricing-table')).to_be_visible()
            texts.append(page.locator('#pricing-table tbody').text_content())
            bounds.append([page.locator(s).first.bounding_box() for s in ('.app-header','#pricing-table','.card.anim-pop')])
            page.screenshot(path=str(evidence/f'pricing-{mode}-{label}.png'),animations='disabled')
            if mode=='desktop':
                page.locator('#pricing-table thead').get_by_text('Space iklan').click()
                expect(page.locator('#pricing-table tbody tr').first).to_contain_text('Full Body')
            ctx.close()
        assert texts[0]==texts[1], (mode,texts)
        for a,b in zip(*bounds):
            for key in ('x','y','width','height'):assert abs(a[key]-b[key])<=1.1,(mode,key,a,b)
        print('PRICING PASS',mode,'table content and component bounds',flush=True)
    ctx,page=opened(browser,rebuild,desktop)
    page.locator('#entries').fill(json.dumps([entries[0],entries[0]]))
    page.get_by_role('button',name='Terbitkan versi baru').click()
    expect(page.get_by_text('Tier harga duplikat dalam satu versi.')).to_be_visible()
    expect(page.get_by_role('heading',name='Pricelist aktif — versi 1')).to_be_visible()
    ctx.close()
    print('PRICING PASS 4 duplicate tier rejected without changing active version',flush=True)
    for origin in (stable,rebuild):
        ctx,page=opened(browser,origin,desktop,True)
        expect(page.locator('#pricing-table')).to_be_visible();expect(page.locator('#entries')).to_have_count(0)
        ctx.close()
    print('PRICING PASS 5 read-only user sees prices without publish form',flush=True)
    browser.close()
