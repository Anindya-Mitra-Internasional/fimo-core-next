import {chromium} from 'playwright-core';
import pg from 'pg';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
const cwd='/workspace/fimo-core-next',origin='http://127.0.0.1:3108',api='http://127.0.0.1:3001';
const url='postgresql://postgres:local-test@127.0.0.1:35457/postgres';
const root=new pg.Client({connectionString:url});await root.connect();
const name='popup_'+randomUUID().replaceAll('-','');
await root.query('CREATE DATABASE '+name);
const databaseURL=url.replace(/postgres$/,name);
const db=new pg.Client({connectionString:databaseURL});
const env={...process.env,DATABASE_URL:databaseURL,WEB_ORIGIN:origin,API_INTERNAL_URL:api};
const start=(args,extra)=>spawn('node',args,{cwd,env:{...env,...extra},stdio:['ignore','ignore','inherit']});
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
const ctx=await browser.newContext({viewport:{width:1440,height:1200},deviceScaleFactor:1});await ctx.addCookies([{name:'fimo_session',value:'popup-test',url:origin}]);
const p=await ctx.newPage();p.setDefaultTimeout(8000);p.on('pageerror',console.error);
await p.goto(origin+'/branding/bookings?baru=1');const d=p.getByRole('dialog');
const button=(n)=>d.getByRole('button',{name:n});
await d.getByLabel('Nama brand').fill('QA 3D');await d.getByLabel('Tanggal mulai').fill('2030-01-01');await d.getByLabel('Tanggal selesai').fill('2030-01-31');
await d.getByRole('checkbox',{name:/114/}).check();await button(/Left Body.*200.000/).waitFor();
await button(/^Left Body/).click();
await d.screenshot({path:'/workspace/shared/render-booking/outdoor.png'});
await button('Indoor').click(); await button(/^Handgrip/).click();await button(/^Cover Kursi/).click();
await d.screenshot({path:'/workspace/shared/render-booking/indoor.png'});
}finally{await browser?.close();a.kill();w.kill();await db.end();await root.end()}
