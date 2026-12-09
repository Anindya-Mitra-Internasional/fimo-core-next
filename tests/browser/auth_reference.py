import os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
out=Path(os.environ['EVIDENCE_DIR'])
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    for mode,width,height in [('desktop',1440,900),('mobile',390,844)]:
        for route,selector in [('/login','.auth-card'),('/change-password','.auth-card'),('/admin/users','main h1'),('/admin/users/'+os.environ['AUTH_TARGET_ID'],'main h1')]:
            boxes=[]
            for label,var in [('stable','STABLE_ORIGIN'),('rebuild','WEB_ORIGIN')]:
                base=os.environ[var];ctx=browser.new_context(viewport={'width':width,'height':height},reduced_motion='reduce')
                ctx.add_cookies([{'url':base,'name':'fimo_session','value':os.environ['PLATFORM_SESSION']},{'url':base,'name':'fixture_auth','value':'1'}])
                page=ctx.new_page();res=page.goto(base+route,wait_until='domcontentloaded');assert res.ok,(label,route,res.status)
                target=page.locator(selector).first;expect(target).to_be_visible();boxes.append(target.bounding_box())
                page.screenshot(path=str(out/f'auth-{mode}-{route.strip("/").replace("/","-")}-{label}.png'),animations='disabled')
                ctx.close()
            assert all(abs(boxes[0][k]-boxes[1][k])<2 for k in ['x','y','height']),(route,boxes)
            print('AUTH PARITY PASS',mode,route,flush=True)
    browser.close()
