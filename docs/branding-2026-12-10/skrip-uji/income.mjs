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
const {createServer}=await import('node:http');
const {randomUUID,createHash}=await import('node:crypto');
const {createRequire}=await import('node:module');const require=createRequire(dir+'/package.json');
const {PDFDocument,degrees}=require('pdf-lib');
const sample=await PDFDocument.create();
for(const rotation of [0,90,180,270]){const p=sample.addPage([842,595]);p.drawText('Bukti sintetis '+rotation,{x:55,y:300});p.setRotation(degrees(rotation));}
const attachment=Buffer.from(await sample.save());const objects=new Map();let recovered=false;
const store=createServer(async(req,res)=>{
 const url=new URL(req.url,'http://local');const key=url.pathname;
 if(req.method==='HEAD'){res.end();return;}
 if(url.searchParams.has('versioning')){res.end('<Status>Enabled</Status>');return;}
 if(req.method==='PUT'){let chunks=[];for await(const part of req)chunks.push(part);objects.set(key,Buffer.concat(chunks));res.setHeader('x-amz-version-id','synthetic');res.end();return;}
 if(key.endsWith('/invoice') && recovered&&!url.searchParams.has('versionId')){res.end(attachment);return;}
 if(objects.has(key)){res.end(objects.get(key));return;}res.writeHead(404);res.end();
});
await new Promise(r=>store.listen(35124,'127.0.0.1',r));
Object.assign(env,{MINIO_ENDPOINT:'http://127.0.0.1:35124',MINIO_ACCESS_KEY:'local',MINIO_SECRET_KEY:'synthetic'});
const a=spawn('node',['dist/api/main.js'],{cwd:dir,env:{...env,PORT:'3001'},stdio:['ignore','ignore','inherit']});
const w=spawn('node',['node_modules/next/dist/bin/next','start','web','-H','127.0.0.1','-p','3108'],{cwd:dir,env,stdio:['ignore','ignore','inherit']});
let browser;
try{
await db.connect();
await db.query("INSERT INTO staff(username,display_name,role) VALUES('recapqa','Rekap QA','superadmin') ON CONFLICT DO NOTHING");
await db.query("INSERT INTO staff_sessions(digest,staff_id,expires_at) SELECT encode(digest('recap-test-session','sha256'),'hex'),id,now()+interval '1 hour' FROM staff WHERE username='recapqa' ON CONFLICT(digest) DO UPDATE SET expires_at=excluded.expires_at");
const ref=randomUUID(),company='PT Uji '+ref.slice(0,6);
const scalar=async(q,params=[])=> (await db.query(q,params)).rows[0].id;
const actor=await scalar("select id from staff where username='recapqa'");
const bus=await scalar("insert into buses(no_polisi) values($1) returning id",['SYN '+ref.slice(0,8).toUpperCase()]);
const gid=await scalar("insert into booking_groups(brand_name,company_name,start_date,end_date) values('Uji Februari',$1,'2026-02-01','2026-02-28') returning id",[company]);
await db.query("insert into booking_details(group_id,bus_id,placement,status,pricing_snapshot,created_by,updated_by) values($1,$2,'FULL_BODY','SELESAI',$3,$4,$4)",[gid,bus,{monthlyRevenue:1750000},actor]);
const client=await scalar("insert into branding_clients(brand_name,company_name) values('Uji Februari',$1) returning id",[company]);
const obj=await scalar("insert into file_objects(object_key,version_id,checksum,size,mime,file_name,state,created_by) values($1,'missing-version',$2,$3,'application/pdf','invoice-feb.pdf','READY',$4) returning id",[ref+'/invoice',createHash('sha256').update(attachment).digest('hex'),attachment.length,actor]);
await db.query("insert into admin_documents(record_id,doc_type,object_id) values($1,'INVOICE',$2)",[client,obj]);
browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
const ctx=await browser.newContext({viewport:{width:1920,height:1000},deviceScaleFactor:1});await ctx.addCookies([{name:'fimo_session',value:'recap-test-session',url:origin}]);
for(let i=0;i<60;i++){try{if((await fetch(api+'/api/session')).status===401 && (await fetch(origin+'/login')).ok)break;}catch{}await new Promise(r=>setTimeout(r,250));}
const req=(action,fingerprint)=>ctx.request.post(origin+'/api/branding/income/reports',{headers:{Origin:origin},data:{action,previewFingerprint:fingerprint,itemKeys:[gid+'::2026-02'],reportMonth:'2026-12'}});
let r=await req('preview');assert.equal(r.status(),201,await r.text().then(t=>t.slice(0,80)));assert.equal(r.headers()['x-fimo-missing-attachments'],'1');assert.equal(r.headers()['x-fimo-preview-fingerprint'],undefined);
recovered=true;r=await req('preview');assert.equal(r.status(),201);const fp=r.headers()['x-fimo-preview-fingerprint'];assert.ok(fp);
recovered=false;r=await req('finalize',fp);assert.equal(r.status(),409);recovered=true;r=await req('finalize',fp);assert.equal(r.status(),201);const bytes=await r.body();
const pdf=await PDFDocument.load(bytes);assert.equal(pdf.getPageCount(),6);for(const p of pdf.getPages()){assert.ok(Math.abs(p.getWidth()-595.28)<0.1 && Math.abs(p.getHeight()-841.89)<0.1);assert.equal(p.getRotation().angle,0)}
const pdfPath='/workspace/shared/klaim-pendapatan/contoh-a4.pdf';writeFileSync(pdfPath,bytes);
const extracted=execFileSync('pdftotext',[pdfPath,'-'],{encoding:'utf8'});assert.ok(!extracted.includes('Nominal menggunakan')&&!extracted.includes('Rincian branding terpilih'));assert.match(extracted,/Bukti sintetis 270/);
const page=await ctx.newPage();await page.goto(origin+'/branding/pendapatan/klaim');await page.getByRole('button',{name:'Desember 2026',exact:false}).first().click();await page.getByText(company,{exact:true}).first().waitFor();await page.getByRole('heading',{name:'Klaim dilaporkan per bulan'}).waitFor();
const summary=(await (await ctx.request.get(origin+'/api/branding/income')).json()).monthly.find(r=>r.month==='2026-12');assert.equal(Number(summary.companies.find(c=>c.name===company).amount),1750000);
await page.goto(origin+'/branding/rekap-bus');await page.locator('.fleet-matrix').waitFor();assert.ok(await page.getByRole('columnheader',{name:'Indoor',exact:true}).isVisible());
console.log('PASS February preview missing + recovered, incomplete final blocked, saved 6 A4 portrait pages with rotated attachments, chart and company breakdown by report month, live recap.');
} finally{await browser?.close();await db.end();a.kill();w.kill();store.close();await cluster.stop();}
