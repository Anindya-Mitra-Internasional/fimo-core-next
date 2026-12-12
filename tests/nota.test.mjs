import assert from 'node:assert/strict';
import {before,after,describe,it} from 'node:test';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {buildNotaDinasPdf} from '../dist/api/presentation/nota-pdf.js';
import {readFile} from 'node:fs/promises';
import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {Pool} from 'pg';
import {PDFDocument} from 'pdf-lib';

const pdfText=bytes=>execFileSync('pdftotext',['-','-'],{input:Buffer.from(bytes),encoding:'utf8'}).replace(/\s+/g,' ');
const url=new URL(process.env.TEST_DATABASE_URL);
assert.ok(['127.0.0.1','localhost','[::1]'].includes(url.hostname));
const name='nota_'+randomUUID().replaceAll('-',''),dbUrl=new URL('/'+name,url).href;
const admin=new Pool({connectionString:url.href}),pg=new Pool({connectionString:dbUrl});
const origin='http://127.0.0.1:13525';
const minio=new URL(process.env.TEST_MINIO_ENDPOINT);
assert.ok(['localhost','127.0.0.1','[::1]'].includes(minio.hostname));
process.env.MINIO_ENDPOINT=minio.href;process.env.MINIO_BUCKET='synthetic-'+randomUUID();
let child,actor,group,booking,id,pdfBytes,replacement;
const sessions={};
const sql=async (s,args)=>(await pg.query(s,args)).rows;
async function start(){
  child=spawn(process.execPath,['dist/api/main.js'],{env:{...process.env,PORT:'13525',WEB_ORIGIN:origin,DATABASE_URL:dbUrl},stdio:'inherit'});
  for(let i=0;i<120;i++){
    if(child.exitCode!==null)throw Error('Nest exited');
    try{if((await fetch(origin+'/api/session')).status===401)return;}catch{}
    await delay(100);
  }
  throw Error('Nest startup timed out');
}
async function stop(){if(child && child.exitCode===null && !child.signalCode){const exited=once(child,'exit');child.kill();await exited;}}
async function call(path,method='GET',body,role='manager'){
  return fetch(origin+'/api/branding/nota'+path,{method,headers:{origin,cookie:'fimo_session='+(sessions[role]??''),...(body instanceof FormData?{}:{'content-type':'application/json'})},body:body instanceof FormData?body:body===undefined?undefined:JSON.stringify(body)});
}
async function success(path,method,body,role){const r=await call(path,method,body,role);const data=await r.json();assert.ok(r.ok,JSON.stringify(data));return data;}
before(async()=>{
  await admin.query('CREATE DATABASE '+name);await start();
  for(const role of ['manager','reader','none']){
    await pg.query('INSERT INTO roles VALUES($1)',[role]);
    if(role!=='none')await pg.query("INSERT INTO role_permissions VALUES($1,'branding.documents.view')",[role]);
    if(role==='manager')await pg.query("INSERT INTO role_permissions VALUES($1,'branding.documents.manage')",[role]);
    const [r]=await sql('INSERT INTO staff(username,display_name,role) VALUES($1,$1,$1) RETURNING id',[role]);
    sessions[role]=randomBytes(32).toString('hex');
    await pg.query("INSERT INTO staff_sessions VALUES($1,$2,now()+interval '1 hour')",[createHash('sha256').update(sessions[role]).digest('hex'),r.id]);
    if(role==='manager')actor=r.id;
  }
  await pg.query("UPDATE staff SET job_title='SYN Manajer' WHERE id=$1",[actor]);
  const [g]=await sql("INSERT INTO booking_groups(brand_name,company_name,start_date,end_date) VALUES('SYN Nota','SYN PT',booking_today()+1,booking_today()+31) RETURNING id");group=g.id;
  const [bus]=await sql("INSERT INTO buses(no_polisi,hull_no,route,operator) VALUES('SYN NOTA','A901','5B','SYN Operator') RETURNING id");
  const [d]=await sql(`INSERT INTO booking_details(group_id,bus_id,placement,created_by,updated_by,pricing_snapshot) VALUES($1,$2,'FULL_BODY',$3,$3,
    '{"basePrice":"100000.00","ppn":"11000.00","totalWithPpn":"111000.00","monthlyRevenue":"100000.00","duration":1}') RETURNING id`,[group,bus.id,actor]);booking=d.id;
});
after(async()=>{await stop();await pg.end();await admin.query('DROP DATABASE IF EXISTS '+name);await admin.end();});

const upload=(bytes)=>{const f=new FormData();f.set('file',new Blob([bytes],{type:'image/png'}),'synthetic.png');return f;};
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/d2kAAAAASUVORK5CYII=','base64');
describe('Nota Dinas SQL',()=>{
  it('allocates distinct consecutive Jakarta-day numbers before finalization, including concurrent creators',async()=>{
    const created=await Promise.all(Array.from({length:15},()=>sql('INSERT INTO notas(created_by,updated_by) VALUES($1,$1) RETURNING number',[actor])));
    const [date]=await sql("SELECT to_char(booking_today(),'MM.DD.') prefix,to_char(booking_today(),'YYYY') AS year");
    const expected=Array.from({length:15},(_,i)=>date.prefix+String(i+1).padStart(3,'0')+'/AMI/U.6.10/NDN/'+date.year);
    assert.deepEqual(created.map(x=>x[0].number).sort(),expected);
  });
  it('retains the counter after draft deletion and rejects renumbering',async()=>{
    const [prev]=await sql('SELECT id FROM notas ORDER BY number DESC LIMIT 1');
    await assert.rejects(pg.query("UPDATE notas SET number='SYN' WHERE id=$1",[prev.id]),{code:'23514'});
    await pg.query('DELETE FROM notas WHERE id=$1',[prev.id]);
    const [n]=await sql('INSERT INTO notas(created_by,updated_by) VALUES($1,$1) RETURNING number',[actor]);assert.match(n.number,/\.016\//);
  });
});
describe('Nota Dinas API and storage',()=>{
  it('numbers by document day, resets on Jan 1 and protects dates and exhausted serials',async()=>{
    const create=doc_date=>success('','POST',{doc_date});
    const first=await create('2030-12-30');
    assert.equal(first.number,'12.30.001/AMI/U.6.10/NDN/2030');
    assert.equal((await create('2030-12-31')).number,'12.31.001/AMI/U.6.10/NDN/2030');
    assert.equal((await create('2031-01-01')).number,'01.01.001/AMI/U.6.10/NDN/2031');
    assert.equal((await create('2030-12-30')).number,'12.30.002/AMI/U.6.10/NDN/2030');
    assert.equal((await call('/'+first.id,'PATCH',{doc_date:'2030-12-31'})).status,409);
    assert.equal((await call('','POST',{doc_date:'2031-02-29'})).status,400);
    await pg.query("INSERT INTO nota_daily_counters VALUES('2031-02-01',999)");
    assert.equal((await call('','POST',{doc_date:'2031-02-01'})).status,409);
  });
  it('seeds the daily sequence from existing numbers and reserves deleted legacy serials',async()=>{
    const c=await pg.connect();
    try{
      await c.query('BEGIN');
      await c.query('DROP TRIGGER nota_day_fixed ON notas; DROP FUNCTION lock_nota_day(); DROP TABLE nota_daily_counters');
      await c.query("INSERT INTO nota_counters VALUES('2030-12-01',8)");
      await c.query("INSERT INTO file_audit(actor_id,entity_id,action,occurred_at) VALUES($1,gen_random_uuid(),'nota.create','2030-12-27 18:00:00+00')",[actor]);
      await c.query(await readFile('db/migrations/0019_nota_daily.sql','utf8'));
      const result=await c.query("SELECT last_no FROM nota_daily_counters WHERE document_day BETWEEN '2030-12-28' AND '2030-12-31' ORDER BY document_day");
      assert.deepEqual(result.rows.map(r=>r.last_no),[8,2,1]);
    }finally{await c.query('ROLLBACK');c.release();}
  });
  it('denies missing sessions and unauthorized creation, and validates booking references',async()=>{
    assert.equal((await call('','GET',undefined,'anon')).status,401);assert.equal((await call('','GET',undefined,'none')).status,403);
    assert.equal((await call('','POST',{},'reader')).status,403);assert.equal((await call('','POST',{booking_id:randomUUID()})).status,400);
    const result=await success('','POST',{booking_id:booking,skema:'TIGA_TAHAP',termin_1:'SYN termin 1',termin_3:'SYN termin 3'});
    assert.equal(result.status,'DRAFT');id=result.id;
  });
  it('prints a group draft with appendices and preserves all other values on a partial edit',async()=>{
    await success('/'+id,'PATCH',{catatan:'SYN edit'});
    const m=await success('/'+id);assert.deepEqual(m.payment_terms.termin_deadlines,['SYN termin 1','','SYN termin 3']);
    assert.equal(m.status,'EDITED');assert.equal(m.values.total,'111000.00');
    const draft=await call('/'+id+'/pdf');assert.equal(draft.status,200);
    const bytes=await draft.arrayBuffer();
    assert.ok((await PDFDocument.load(bytes)).getPageCount()>=2);
    assert.match(pdfText(bytes),/Rute Yang Dilewati Jalur 5B.*Terminal Jombor/);
  });
  it('sorts unique frozen routes, paginates long detail and never substitutes a live route for a frozen blank',async()=>{
    const m=await success('/'+id);
    const row=bus_route_snapshot=>({...m.values.members[0],bus_route_snapshot,branding_buses:{route:'STALE'}});
    const render=rows=>buildNotaDinasPdf({...m,totals:m.values},rows);
    const bytes=await render([row('10'),row(' 2a '),row('2A'),row(null),row('1B'),
      {...row('6'),bus_route_detail_snapshot:'SYN halte '.repeat(700)+'AKHIR'}]);
    const text=pdfText(bytes);
    assert.deepEqual([...text.matchAll(/Rute Yang Dilewati Jalur (\w+)/g)].map(m=>m[1]),['1B','2A','6','10']);
    assert.match(text,/AKHIR/);
    assert.ok((await PDFDocument.load(bytes)).getPageCount()>2);
    assert.match(pdfText(await render([row(null)])),/Jalur bus belum tercatat/);
  });
  it('checks uploader, PNG content, size, presence and account signing privilege',async()=>{
    assert.equal((await call('/'+id+'/sign','POST',{})).status,400);
    assert.equal((await call('/signature','POST',upload(png),'reader')).status,403);
    assert.equal((await call('/signature','POST',upload(Buffer.from('SYN')))).status,400);
    assert.equal((await call('/signature','POST',upload(Buffer.alloc(1048577)))).status,413);
    await success('/signature','POST',upload(png));
    await pg.query('UPDATE staff SET can_sign=false WHERE id=$1',[actor]);
    assert.equal((await call('/'+id+'/sign','POST',{})).status,403);
    await pg.query('UPDATE staff SET can_sign=true WHERE id=$1',[actor]);
  });
  it('freezes signer name, job title, object, path and time before FINAL',async()=>{
    const r=await success('/'+id+'/sign','POST',{});assert.equal(r.signed_title,'SYN Manajer');
    const m=await success('/'+id);
    await pg.query("UPDATE staff SET display_name='SYN Nama Baru',job_title='SYN Jabatan Baru' WHERE id=$1",[actor]);
    await success('/signature','POST',upload(png));
    const fresh=await success('/'+id);for(const k of ['signed_by_name','signed_title','signature_object','signed_path','signed_at'])assert.equal(fresh[k],m[k]);
    await assert.rejects(pg.query("UPDATE notas SET signed_title='other' WHERE id=$1",[id]),{code:'23514'});
  });
  it('takes the effective total at FINAL, keeps the bytes stable and rejects later writes',async()=>{
    await pg.query("INSERT INTO booking_adjustments(group_id,computed_total,adjusted_total,reason,created_by) VALUES($1,111000,88800,'SYN Nego',$2)",[group,actor]);
    const result=await success('/'+id+'/final','POST',{});assert.equal(result.final_total,'88800.00');
    pdfBytes=Buffer.from(await (await call('/'+id+'/pdf')).arrayBuffer());
    assert.ok((await PDFDocument.load(pdfBytes)).getPageCount()>=2);
    await pg.query("UPDATE booking_adjustments SET is_active=false WHERE group_id=$1",[group]);
    await pg.query("UPDATE buses SET operator='SYN operator berubah'");
    const m=await success('/'+id);assert.equal(m.values.total,'88800.00');assert.equal(m.values.members[0].bus_operator_snapshot,'SYN Operator');
    for(const [path,method] of [['','PATCH'],['','DELETE'],['/sign','POST'],['/final','POST']])
      assert.equal((await call('/'+id+path,method,method==='DELETE'?undefined:{})).status,409);
    await assert.rejects(pg.query('DELETE FROM notas WHERE id=$1',[id]),{code:'55000'});
  });
  it('creates a separately numbered replacement, supports direct DRAFT to FINAL and permits draft deletion',async()=>{
    replacement=await success('','POST',{replaces:id});assert.equal(replacement.replaces,id);
    const n=await success('/'+replacement.id+'/final','POST',{});assert.equal(n.final_total,'111000.00');
    const free=await success('','POST',{});
    await success('/'+free.id+'/sign','POST',{});
    await sql("UPDATE staff SET job_title='SYN Penandatangan Kedua' WHERE id=$1",[actor]);
    await success('/'+free.id+'/sign','POST',{});
    assert.deepEqual((await sql('SELECT title FROM nota_signatures WHERE nota_id=$1 ORDER BY revision',[free.id])).map(s=>s.title),['SYN Jabatan Baru','SYN Penandatangan Kedua']);
assert.equal((await call('','POST',{replaces:free.id})).status,409);
    assert.equal((await call('/'+free.id,'DELETE')).status,200);
  });
  it('restarts Nest, reads the same PDF and persists replacement and signer snapshots',async()=>{
    await stop();await start();
    assert.deepEqual(Buffer.from(await (await call('/'+id+'/pdf','GET',undefined,'reader')).arrayBuffer()),pdfBytes);
    const fresh=await success('/'+id);assert.equal(fresh.signed_title,'SYN Manajer');
    assert.equal((await success('/'+replacement.id)).replaces,id);
    assert.equal((await sql("SELECT count(*)::int n FROM file_audit WHERE action='nota.final' AND entity_id=$1",[id]))[0].n,1);
  });
});
