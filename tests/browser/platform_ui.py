import os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base=os.environ['PLATFORM_ORIGIN']
out=Path(os.environ.get('EVIDENCE_DIR','/tmp/fimo-platform-evidence'))
out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    for mode,width,height,theme in [('desktop',1440,900,'light'),('mobile',390,844,'dark')]:
        ctx=browser.new_context(viewport={'width':width,'height':height},reduced_motion='reduce')
        ctx.add_cookies([{'url':base,'name':'fimo_session','value':os.environ['PLATFORM_SESSION']},{'url':base,'name':'oms-theme','value':theme}])
        page=ctx.new_page()
        for route,selector in [('/','main h1'),('/home','main h1'),('/agent?scope=agent_branding_fleet','main table'),('/search?q=SYN','.spotlight-card'),('/photo-stamp','iframe')]:
            page.goto(base+route,wait_until='domcontentloaded')
            expect(page.locator(selector).first).to_be_visible()
            expect(page.locator('html')).to_have_attribute('data-theme',theme)
            if route=='/photo-stamp':
                stamp=page.frame_locator('iframe')
                expect(stamp.locator('h1')).to_have_text('Stempel foto dan laporan lembur')
                expect(stamp.locator('#dropzone')).to_be_visible()
                expect(stamp.locator('.mode-btn[aria-pressed=true]')).to_have_count(1)
            page.screenshot(path=str(out/f'{mode}-{route.split("?")[0].strip("/") or "dashboard"}.png'),animations='disabled',timeout=15000)
        ctx.close()
    for motion in ['no-preference','reduce']:
        ctx=browser.new_context(viewport={'width':1440,'height':900},reduced_motion=motion)
        ctx.add_cookies([{'url':base,'name':'fimo_session','value':os.environ['PLATFORM_SESSION']}])
        page=ctx.new_page();page.goto(base,wait_until='domcontentloaded')
        theme=page.get_by_role('button',name='Ganti tema terang / gelap')
        theme.click()
        expect(page.locator('html')).to_have_attribute('data-theme','dark')
        page.reload();expect(page.locator('html')).to_have_attribute('data-theme','dark')
        card=page.locator('.dash-card').first
        card.hover(position={'x':8,'y':14})
        if motion=='reduce':
            assert card.evaluate("el=>el.style.transform")==''
        else:
            page.wait_for_function("document.querySelector('.dash-card').style.transform.includes('rotateX')")
            assert page.locator('.velora-live-dot').evaluate("el=>getComputedStyle(el).animationName")=='pulseDot'
        ctx.close()
    browser.close()
