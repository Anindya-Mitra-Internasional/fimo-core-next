const {chromium}=require('playwright-core');
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});try{
const page=await b.newPage({viewport:{width:1100,height:680}});await page.setContent(require('fs').readFileSync('/workspace/shared/bus-medium-3d/index.html','utf8'));
const state=()=>page.locator('.model').evaluate(el=>el.style.transform);
const before=await state();await page.mouse.move(500,300);await page.mouse.down();await page.mouse.move(640,320);await page.mouse.up();if(await state()===before)throw Error('drag');
for(const label of ['Kanan','Depan','Belakang','Kiri'])await page.getByRole('button',{name:label,exact:true}).click();
if(await state()!==before)throw Error('reset');await page.screenshot({path:'/workspace/shared/bus-medium-3d/preview.png'});console.log('Drag and four views verified');
}finally{await b.close()}})()
