import {chromium} from 'playwright-core';
import pg from 'pg';
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
const dir='/workspace/fimo-core-next';
const origin='http://127.0.0.1:3108', api='http://127.0.0.1:3001';
const db=new pg.Client({connectionString:'postgresql://postgres:local-test@127.0.0.1:35432/postgres'});
const env={...process.env,DATABASE_URL:db.connectionParameters.connectionString??'postgresql://postgres:local-test@127.0.0.1:35432/postgres',WEB_ORIGIN:origin,API_INTERNAL_URL:api};
const {default:PG}=await import('embedded-postgres');
const cluster=new PG({databaseDir:'/tmp/fimo-recap-qa/pgdata',port:35432,user:'postgres',password:'local-test',persistent:true});
await cluster.start();
const a=spawn('node',['dist/api/main.js'],{cwd:dir,env:{...env,PORT:'3001'},stdio:['ignore','ignore','inherit']});
const w=spawn('node',['node_modules/next/dist/bin/next','start','web','-H','127.0.0.1','-p','3108'],{cwd:dir,env,stdio:['ignore','ignore','inherit']});
let browser;
try{
await db.connect();
await db.query("INSERT INTO staff(username,display_name,role) VALUES('recapqa','Rekap QA','superadmin') ON CONFLICT DO NOTHING");
await db.query("INSERT INTO staff_sessions(digest,staff_id,expires_at) SELECT encode(digest('recap-test-session','sha256'),'hex'),id,now()+interval '1 hour' FROM staff WHERE username='recapqa' ON CONFLICT(digest) DO UPDATE SET expires_at=excluded.expires_at");
await db.query("INSERT INTO buses(no_polisi,hull_no,route) SELECT 'QA-'||i,i::text,CASE WHEN i=1 THEN '1A' ELSE '2B' END FROM generate_series(1,15) i ON CONFLICT DO NOTHING");
for(const [material,start,end,state] of [['Materi Lama',-18,12,'BERJALAN'],['Materi Baru',13,50,'BOOKING']]){
await db.query(`WITH g AS (INSERT INTO booking_groups(company_name,brand_name,start_date,end_date) VALUES('Klien QA',$1,booking_today()+$2::int,booking_today()+$3::int) ON CONFLICT DO NOTHING RETURNING id)
INSERT INTO booking_details(group_id,bus_id,placement,status,created_by,updated_by) SELECT g.id,b.id,'SIDE_BODY',$4,s.id,s.id FROM g,buses b,staff s WHERE b.no_polisi='QA-1' AND s.username='recapqa'`,[material,start,end,state]);}
browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
const ctx=await browser.newContext({viewport:{width:1920,height:1000},deviceScaleFactor:1});await ctx.addCookies([{name:'fimo_session',value:'recap-test-session',url:origin}]);
for(let i=0;i<60;i++){try{if((await fetch(api+'/api/session')).status===401 && (await fetch(origin+'/login')).ok)break;}catch{}await new Promise(r=>setTimeout(r,250));}
const page=await ctx.newPage();await page.goto(origin+'/branding/rekap-bus');
console.log('Initial page',page.url(),(await page.locator('body').innerText()).slice(0,200));
await page.getByRole('heading',{name:'Rekap Bus Branding Live'}).waitFor();
await page.locator('.fleet-entry').first().waitFor();
await page.locator('section:has(> .fleet-heading)').screenshot({path:'/workspace/shared/rekap-preview/tabel.png',animations:'disabled'});
await page.getByRole('button',{name:/Materi Lama/}).click();
await page.locator('dialog').screenshot({path:'/workspace/shared/rekap-preview/rincian.png',animations:'disabled'});
} finally{await browser?.close();await db.end();a.kill();w.kill();await cluster.stop();}
