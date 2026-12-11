const {chromium}=require('playwright-core'),fs=require('fs'),assert=require('assert');
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});try{
const p=await b.newPage({viewport:{width:1400,height:950}});await p.setContent(fs.readFileSync('/workspace/shared/booking-prototipe/index.html','utf8'));
await p.frameLocator('#model').locator('canvas').first().waitFor();await p.locator('#modal').screenshot({path:'/workspace/shared/booking-prototipe/outdoor.png'});
await p.locator('#inside').click();await p.locator('#insideplan [aria-label="Akrilik Tengah"]').click();assert.match(await p.locator('#availability').innerText(),/2 dari 3/);await p.locator('#add').click();assert.equal(await p.locator('#total').innerText(),'Rp9.672.000');await p.locator('#modal').screenshot({path:'/workspace/shared/booking-prototipe/indoor.png'});
await p.locator('#save').click();assert.match(await p.locator('#saved').innerText(),/2 penempatan/);await p.locator('#launch').click();assert.equal(await p.locator('#fleet input:checked').count(),3);console.log('PASS');}finally{await b.close()}})();
