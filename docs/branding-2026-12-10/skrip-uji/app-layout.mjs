import {chromium} from 'playwright-core';
import pg from 'pg';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
const cwd='/workspace/fimo-core-next',origin='http://127.0.0.1:3108',api='http://127.0.0.1:3001';
const url='postgresql://postgres:local-test@127.0.0.1:35608/postgres';
const root=new pg.Client({connectionString:url});await root.connect();
const name='popup_'+randomUUID().replaceAll('-','');
await root.query('CREATE DATABASE '+name);
const databaseURL=url.replace(/postgres$/,name);
const db=new pg.Client({connectionString:databaseURL});
const env={...process.env,DATABASE_URL:databaseURL,WEB_ORIGIN:origin,API_INTERNAL_URL:api};
const start=(args,extra)=>spawn('node',args,{cwd,env:{...env,...extra},stdio:['ignore','ignore','inherit']});
const {createServer}=await import('node:http');
const objects=new Map();
const store=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(req.method==='HEAD'){res.end();return}
  if(url.searchParams.has('versioning')){res.end('<Status>Enabled</Status>');return}
  if(req.method==='PUT'){const data=[];for await(const part of req)data.push(part);objects.set(url.pathname,Buffer.concat(data));res.setHeader('x-amz-version-id','test');res.end();return}
  if(objects.has(url.pathname)){res.end(objects.get(url.pathname));return}res.writeHead(404);res.end();
});
await new Promise(r=>store.listen(35125,'127.0.0.1',r));
Object.assign(env,{MINIO_ENDPOINT:'http://127.0.0.1:35125',MINIO_ACCESS_KEY:'test',MINIO_SECRET_KEY:'test'});
const a=start(['dist/api/main.js'],{PORT:'3001'}), w=start(['node_modules/next/dist/bin/next','start','web','-H','127.0.0.1','-p','3108']);
let browser;
try{
for(let i=0;i<80;i++){try{if((await fetch(api+'/api/session')).status===401 && (await fetch(origin+'/login')).ok)break}catch{}await new Promise(r=>setTimeout(r,250))}
await db.connect();
await db.query("INSERT INTO staff(username,display_name,role) VALUES('popupqa','QA','superadmin')");
await db.query("INSERT INTO staff_sessions(digest,staff_id,expires_at) SELECT encode(digest('popup-test','sha256'),'hex'),id,now()+interval '1 hour' FROM staff");
await db.query("INSERT INTO buses(no_polisi,hull_no,route,media_bus) VALUES('QA A','114','1A','Medium'),('QA B','115','1B','Medium')");
await db.query("BEGIN");
await db.query("INSERT INTO pricing_rows(version,media,placement,months,price,row_order) VALUES(1,'Medium','Left Body',1,200000,1)");
await db.query("INSERT INTO pricing_versions(version,ppn_enabled,published_by) SELECT 1,false,id FROM staff");
await db.query("COMMIT");
browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
const ctx=await browser.newContext({viewport:{width:1440,height:1140}});await ctx.addCookies([{name:'fimo_session',value:'popup-test',url:origin}]);
const p=await ctx.newPage();p.setDefaultTimeout(8000);p.on('pageerror',console.error);
await p.goto(origin+'/branding/bookings?baru=1');const d=p.getByRole('dialog');
const button=(n)=>d.getByRole('button',{name:n});
async function dates(brand){
 await d.getByLabel('Nama brand').fill(brand);await d.getByLabel('Tanggal mulai').fill('2030-01-01');await d.getByLabel('Tanggal selesai').fill('2030-01-31');
}
await dates('Transit Digital');
await button('App').click();
const pop=d.getByRole('checkbox',{name:'Pop Up',exact:true}),home=d.getByRole('checkbox',{name:'Home Slide App',exact:true});
const popCard=d.getByRole('checkbox',{name:'Pilih Pop Up',exact:true}),homeCard=d.getByRole('checkbox',{name:'Pilih Home Slide App',exact:true});
await popCard.click();await home.click();assert(await homeCard.isChecked());
assert((await pop.boundingBox()).x<(await popCard.boundingBox()).x);
assert((await d.getByLabel('Durasi iklan').boundingBox()).y<(await popCard.boundingBox()).y);
assert(await pop.isChecked());assert(await home.isChecked());
assert((await pop.boundingBox()).y<(await home.boundingBox()).y);
await d.getByLabel('Durasi iklan').selectOption('3');assert.match(await d.innerText(),/6.270.000/);
await d.getByLabel('Durasi iklan').selectOption('1');await pop.click();
await d.getByLabel(/Home Slide App · Nilai/).fill('2000000');
await d.getByLabel('Jatuh tempo sesuai PKS').fill('2030-01-31');await button('Simpan transaksi').click();await p.waitForURL(/ok=booking/);
await p.goto(origin+'/branding/bookings?baru=1');await dates('Campuran Digital');
await d.getByRole('checkbox',{name:/114/}).check();await button(/^Left Body.*200.000/).click();
await button('App').click();assert(await home.isDisabled());assert(await homeCard.isDisabled());assert(await pop.isEnabled());await popCard.click();
assert(await pop.isChecked());await d.locator('section').filter({hasText:'Simulasi aplikasi · 2D'}).screenshot({path:'/workspace/shared/render-branding-app/layout-phone.png',animations:'disabled'});
await d.locator('section').filter({hasText:'Simulasi aplikasi · 2D'}).locator('..').screenshot({path:'/workspace/shared/render-branding-app/layout-durasi-jenis.png',animations:'disabled'});
await d.getByLabel(/Pop Up · Nilai/).fill('1000000');await d.getByLabel(/Left Body · Nilai/).fill('20000000');
await d.getByLabel('Jatuh tempo sesuai PKS').fill('2030-01-31');await button('Simpan transaksi').click();await p.waitForURL(/ok=booking/);
let bookings=await db.query('select * from branding_app_bookings order by package');assert.equal(bookings.rowCount,2);
assert.equal(bookings.rows[0].gross,1300000);
await p.goto(origin+'/branding/pricing?tab=app');
await p.getByRole('spinbutton',{name:'Home Slide App + Pop Up 1 bulan',exact:true}).fill('2500000');await p.getByRole('button',{name:'Simpan tarif App'}).click();await p.getByText('Tarif disimpan.').waitFor();
await p.goto(origin+'/branding/pricing?tab=denda');await p.getByLabel('App (% per hari)').fill('1.5');await p.getByLabel('Berlaku mulai').fill('2026-01-01');await p.getByRole('button',{name:'Simpan tarif'}).click();await p.getByText('Tarif disimpan.').waitFor();
await p.goto(origin+'/branding/pendapatan/klaim');
await p.locator('tr').filter({hasText:'Transit Digital'}).getByRole('checkbox').check();
await p.getByLabel(/Tanggal uang diterima/).fill('2030-02-03');await p.getByLabel('Bulan laporan',{exact:true}).fill('2030-02');
await p.getByRole('button',{name:'Pratinjau PDF'}).click();await p.getByRole('button',{name:/Setujui, simpan/}).click();await p.getByText(/Laporan berhasil disimpan/).first().waitFor();
const result=await db.query('select snapshot,amount from income_items');assert.equal(Number(result.rows[0].amount),2060000);assert.equal(result.rows[0].snapshot.buses,0);assert.equal(Number(result.rows[0].snapshot.appPenalty),60000);
console.log('PASS Chromium App-only and mixed, 2D simulator, slot overlap, both price settings, frozen prices and App income claim.');
}finally{await browser?.close();a.kill();w.kill();await db.end();await root.end();store.close()}
