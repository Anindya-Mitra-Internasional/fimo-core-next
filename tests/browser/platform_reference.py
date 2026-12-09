import os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
out=Path(os.environ['EVIDENCE_DIR'])
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    for mode,width,height,theme in [('desktop',1440,900,'light'),('mobile',390,844,'dark')]:
        for route,selector in [('/','main h1'),('/home','main h1'),('/search','main h3'),('/workspace/applications','main h1'),('/workspace/drive','main h1'),('/photo-stamp','main h2'),('/agent','main h3')]:
            boxes=[]
            for label,var in [('stable','STABLE_ORIGIN'),('rebuild','WEB_ORIGIN')]:
                base=os.environ[var];ctx=browser.new_context(viewport={'width':width,'height':height},reduced_motion='reduce')
                ctx.add_cookies([{'url':base,'name':'fimo_session','value':os.environ['PLATFORM_SESSION']},{'url':base,'name':'fixture_platform','value':'1'},{'url':base,'name':'oms-theme','value':theme}])
                page=ctx.new_page();res=page.goto(base+route,wait_until='domcontentloaded')
                assert res.ok,(route,label,res.status)
                heading=page.locator(selector).first;expect(heading).to_be_visible();boxes.append(heading.bounding_box())
                page.screenshot(path=str(out/f'platform-{mode}-{route.strip("/").replace("/","-") or "dashboard"}-{label}.png'),animations='disabled')
                ctx.close()
            assert all(abs(boxes[0][k]-boxes[1][k])<2 for k in ['x','y','height']), (route,boxes)
            print('PLATFORM PASS',mode,route,flush=True)
    browser.close()
