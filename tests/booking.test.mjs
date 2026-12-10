import assert from 'node:assert/strict';
import { before, after, describe, it } from 'node:test';
import { randomUUID, createHash, randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { Pool } from 'pg';

const connection = new URL(process.env.TEST_DATABASE_URL);
assert.ok(['127.0.0.1','localhost','[::1]'].includes(connection.hostname));
const name = 'booking_' + randomUUID().replaceAll('-','');
const admin = new Pool({connectionString:connection.href});
const databaseUrl = new URL('/'+name,connection).href;
const pg = new Pool({connectionString:databaseUrl});
if(process.env.TEST_MINIO_ENDPOINT) {
  const endpoint=new URL(process.env.TEST_MINIO_ENDPOINT);
  assert.ok(['127.0.0.1','localhost','[::1]'].includes(endpoint.hostname));
  process.env.MINIO_ENDPOINT=endpoint.href;
  process.env.MINIO_BUCKET='synthetic-'+randomUUID();
}
const origin = 'http://127.0.0.1:13483';
const tokens = {};
let app, actor, firstBus, secondBus, groupId, groupEnd;
const rows = async (sql,values) => (await pg.query(sql,values)).rows;

async function newGroup(startDay,endDay) {
  const [g] = await rows(
    "INSERT INTO booking_groups(brand_name,start_date,end_date) VALUES($1,booking_today()+$2::int,booking_today()+$3::int) RETURNING id,start_date::text,end_date::text",
    ['SYN '+randomUUID(),startDay,endDay]);
  return g;
}
async function member(client,group,bus,status='BOOKING') {
  const result = await client.query(
    "INSERT INTO booking_details(group_id,bus_id,placement,status,created_by,updated_by) VALUES($1,$2,'FULL_BODY',$3,$4,$4) RETURNING id",
    [group,bus,status,actor]);
  return result.rows[0].id;
}
function available(role,query) {
  return fetch(origin+'/api/bookings/available?'+new URLSearchParams(query),{
    headers:{cookie:'fimo_session='+(tokens[role] ?? '')}
  });
}
before(async () => {
  await admin.query('CREATE DATABASE '+name);
  app=spawn(process.execPath,['dist/api/main.js'],{
    env:{...process.env,DATABASE_URL:databaseUrl,WEB_ORIGIN:origin,PORT:'13483'},stdio:'inherit'
  });
  for(let i=0;i<120;i++) {
    if(app.exitCode!==null) throw new Error('Nest exited during startup');
    try {if((await fetch(origin+'/api/session')).status===401) break;} catch {}
    await delay(100);
  }
  for(const [role,permission] of [['booking_adder','branding.booking.add_bus'],['booking_viewer','branding.booking.view'],['booking_manager','branding.booking.manage']]) {
    await pg.query('INSERT INTO roles VALUES($1)',[role]);
    await pg.query('INSERT INTO role_permissions VALUES($1,$2)',[role,permission]);
    const [user]=await rows('INSERT INTO staff(username,display_name,role) VALUES($1,$1,$1) RETURNING id',[role]);
    tokens[role]=randomBytes(32).toString('hex');
    await pg.query("INSERT INTO staff_sessions VALUES($1,$2,now()+interval '1 hour')",
      [createHash('sha256').update(tokens[role]).digest('hex'),user.id]);
    if(role==='booking_adder') actor=user.id;
    if(role==='booking_manager') await pg.query("INSERT INTO role_permissions VALUES('booking_manager','branding.booking.delete')");
  }
  const buses=await rows("INSERT INTO buses(no_polisi,operator) VALUES('SYN A','SYN Operator'),('SYN B','SYN Operator B') RETURNING id");
  [firstBus,secondBus]=buses.map(b=>b.id);
});
after(async () => {
  if(app && app.exitCode===null && !app.signalCode) { const exited=once(app,'exit'); app.kill(); await exited; }
  await pg.end(); await admin.query('DROP DATABASE IF EXISTS '+name); await admin.end();
});

describe('Booking SQL', () => {
  it('rejects inverted and 25-day periods, accepts 26–34 and counts inclusive calendar months after that',async () => {
    const [r]=await rows(`SELECT ARRAY[booking_duration('2024-01-01','2023-12-31'),booking_duration('2024-02-01','2024-02-25'),
      booking_duration('2024-02-01','2024-02-26'),booking_duration('2024-02-01','2024-03-05'),
      booking_duration('2024-12-31','2025-02-03')] durations`);
    assert.deepEqual(r.durations,[null,null,1,1,3]);
    await assert.rejects(newGroup(0,24),{code:'23514'});
  });
  it('uses the Jakarta date even if the database session uses another zone',async () => {
    const client=await pg.connect();
    try {
      await client.query('BEGIN');
      await client.query("SET LOCAL TIME ZONE 'Pacific/Honolulu'");
      const {rows:[r]}=await client.query("SELECT booking_today()=(statement_timestamp() AT TIME ZONE 'Asia/Jakarta')::date AS correct");
      assert.equal(r.correct,true);
    } finally {await client.query('ROLLBACK');client.release();}
  });
  it('normalizes group identity and assigns a Jakarta-month reference',async () => {
    const [r]=await rows(`INSERT INTO booking_groups(company_name,brand_name,start_date,end_date)
      VALUES (' SYN co ',' SYN kampanye ',booking_today()+1,booking_today()+27)
      RETURNING id,end_date::text,reference_no LIKE 'REF-'||to_char(booking_today(),'YYYYMM')||'-%' AS correct`);
    assert.equal(r.correct,true); groupId=r.id; groupEnd=r.end_date;
    await assert.rejects(pg.query(`INSERT INTO booking_groups(company_name,brand_name,start_date,end_date)
      VALUES('syn CO','syn KAMPANYE',booking_today()+1,booking_today()+27)`),{code:'23505'});
  });
  it('two independent transactions compete for one bus; exactly one holds the dates',async () => {
    const a=await pg.connect(), b=await pg.connect();
    try {
      await a.query('BEGIN');await b.query('BEGIN');
      await member(a,groupId,firstBus);
      const contender=assert.rejects(member(b,groupId,firstBus),{code:'23P01'});
      await a.query('COMMIT');await contender;
      const [count]=await rows('SELECT count(*)::int AS n FROM booking_details WHERE group_id=$1',[groupId]);
      assert.equal(count.n,1);
    } finally {await a.query('ROLLBACK');await b.query('ROLLBACK');a.release();b.release();}
  });
  it('one occupied bus aborts a multi-bus transaction including the new identity and usage',async () => {
    const client=await pg.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT lock_booking_buses($1::uuid[])',[[secondBus,firstBus]]);
      await member(client,groupId,secondBus);
      await assert.rejects(member(client,groupId,firstBus),{code:'23P01'});
    } finally {await client.query('ROLLBACK');client.release();}
    assert.deepEqual(await rows('SELECT 1 FROM bus_usage WHERE bus_id=$1',[secondBus]),[]);
  });
  it('treats a shared last day as overlapping and the next day as available',async () => {
    const [r]=await rows('SELECT booking_overlap($1,$2::date,$2::date+26) AS boundary, booking_overlap($1,$2::date+1,$2::date+27) AS adjacent',[firstBus,groupEnd]);
    assert.deepEqual(r,{boundary:true,adjacent:false});
  });
  it('historical and explicitly finished bookings retain identity without occupying availability', async () => {
    const old=await newGroup(-60,-30); await member(pg,old.id,secondBus);
    const current=await newGroup(130,160); const detail=await member(pg,current.id,secondBus,'SELESAI');
    const [r]=await rows(`SELECT booking_overlap($1,$2,$3) AS past,booking_overlap($1,$4,$5) AS finished,
       bus_operator_snapshot FROM booking_bus_identity WHERE booking_id=$6`,[secondBus,old.start_date,old.end_date,current.start_date,current.end_date,detail]);
    assert.deepEqual(r,{past:false,finished:false,bus_operator_snapshot:'SYN Operator B'});
  });
});
describe('Booking availability HTTP', () => {
  it('rejects anonymous, view-only and malformed requests',async () => {
    const period={start:groupEnd,end:groupEnd};
    assert.equal((await available('missing',period)).status,401);
    assert.equal((await available('booking_viewer',period)).status,403);
    assert.equal((await available('booking_adder',{start:'2026-02-30',end:groupEnd})).status,400);
  });
  it('eligible staff see only the free bus with current master identity',async () => {
    const result=await available('booking_adder',{start:groupEnd,end:groupEnd});
    assert.equal(result.status,200);
    assert.deepEqual((await result.json()).buses.map(b=>[b.id,b.no_polisi]),[[secondBus,'SYN B']]);
  });
});

const write = (role,path,method,data) => fetch(origin+'/api/bookings'+path,{
  method, headers:{origin,cookie:'fimo_session='+tokens[role],'content-type':'application/json'},
  body:data && JSON.stringify(data),
});
describe('Booking writes',()=>{
  let inputs,detail,finished;
  it('commits mixed pricing atomically and freezes both priced and NULL snapshots',async()=>{
    await pg.query("UPDATE buses SET media_bus=CASE id WHEN $1 THEN 'Media Uji' ELSE 'Media Lain' END",[firstBus]);
    const client=await pg.connect();
    try {
      await client.query('BEGIN');
      await client.query("INSERT INTO pricing_rows(version,media,placement,months,price) VALUES(1,'Media Uji','Full Body',1,125000)");
      await client.query("INSERT INTO pricing_versions VALUES(1,true,11,$1)",[actor]);
      await client.query('COMMIT');
    } finally {client.release();}
    const [period]=await rows('SELECT (booking_today()+500)::text AS start_date,(booking_today()+529)::text AS end_date');
    inputs={...period,brand_name:'SYN campaign',members:[firstBus,secondBus].map(bus_id=>({bus_id,placement:'FULL_BODY'}))};
    assert.equal((await write('booking_viewer','','POST',inputs)).status,403);
    const response=await write('booking_manager','','POST',inputs);
    const data=await response.json();assert.equal(response.status,201,JSON.stringify(data));
    assert.equal(data.details.length,2);
    assert.equal(data.details[0].pricing_snapshot.basePrice,'125000.00');assert.equal(data.details[0].warning,null);
    assert.equal(data.details[1].pricing_snapshot,null);assert.match(data.details[1].warning,/Media/);
    [detail,finished]=data.details.map(d=>d.id);
    const [r]=await rows('SELECT count(*)::int n FROM booking_audit WHERE group_id=$1',[data.group_id]);assert.equal(r.n,2);
    for(const id of [detail,finished]) await assert.rejects(pg.query("UPDATE booking_details SET pricing_snapshot='{}' WHERE id=$1",[id]),{code:'23514'});
  });
  it('keeps completed bookings read-only through both HTTP and SQL',async()=>{
    assert.equal((await write('booking_manager','/'+finished+'/status','PATCH',{status:'SELESAI'})).status,200);
    assert.equal((await write('booking_manager','/'+finished+'/status','PATCH',{status:'BERJALAN'})).status,403);
    assert.equal((await write('booking_manager','/'+finished,'DELETE')).status,403);
    // The history guard must also win if the proposed change would overlap another bus.
    await assert.rejects(pg.query("UPDATE booking_details SET bus_id=$2,status='BERJALAN' WHERE id=$1",[finished,firstBus]),{code:'55000'});
    await assert.rejects(pg.query("UPDATE booking_details SET notes='SYN edit' WHERE id=$1",[finished]),{code:'55000'});
    const [r]=await rows("SELECT count(*)::int n FROM booking_audit WHERE detail_id=$1 AND action='booking.status'",[finished]);assert.equal(r.n,1);
  });
  it('rejects short periods and discards conflicting new group, details and audit',async()=>{
    const [before]=await rows('SELECT count(*)::int n FROM booking_groups');
    const body={...inputs,brand_name:'SYN conflict',members:[...inputs.members].reverse()};
    assert.equal((await write('booking_manager','','POST',body)).status,409);
    assert.equal((await write('booking_manager','','POST',{...body,end_date:body.start_date})).status,400);
    const [after]=await rows('SELECT count(*)::int n FROM booking_groups');assert.equal(after.n,before.n);
  });
  it('blocks a booking in history by Jakarta date even when the stored status is BOOKING',async()=>{
    const g=await newGroup(-190,-160);const id=await member(pg,g.id,firstBus);
    assert.equal((await write('booking_manager','/'+id+'/status','PATCH',{status:'PROSES'})).status,403);
    assert.equal((await write('booking_manager','/'+id,'DELETE')).status,403);
  });
});
describe('Booking override and effective values',()=>{
  let group,original;
  before(async()=>{
    const [row]=await rows("SELECT group_id,pricing_snapshot FROM booking_details d JOIN booking_groups g ON g.id=d.group_id WHERE brand_name='SYN campaign' AND pricing_snapshot IS NOT NULL");
    group=row.group_id;original=row.pricing_snapshot;
    await pg.query("INSERT INTO role_permissions VALUES('booking_manager','branding.total.override')");
  });
  it('rejects an ungranted override and invalid amounts before writing the ledger',async()=>{
    assert.equal((await write('booking_viewer','/'+group+'/adjustments','POST',{adjusted_total:'1',reason:'SYN'})).status,403);
    assert.equal((await write('booking_manager','/'+group+'/adjustments','POST',{adjusted_total:123.45,reason:'SYN'})).status,400);
    assert.deepEqual(await rows('SELECT 1 FROM booking_adjustments'),[]);
  });
  it('serializes simultaneous overrides, and records each reason with one active ratio',async()=>{
    const path='/'+group+'/adjustments';
    const responses=await Promise.all(['69375.00','34687.50'].map(adjusted_total=>write('booking_manager',path,'POST',{adjusted_total,reason:'SYN nego'})));
    for(const r of responses) assert.equal(r.status,201,JSON.stringify(await r.json()));
    const ledger=await rows('SELECT adjusted_total,ratio,is_active FROM booking_adjustments WHERE group_id=$1',[group]);
    assert.equal(ledger.length,2);assert.equal(ledger.filter(a=>a.is_active).length,1);
    const [active]=ledger.filter(a=>a.is_active);
    const [detail]=await rows('SELECT pricing_snapshot,effective_snapshot FROM booking_values WHERE group_id=$1 AND pricing_snapshot IS NOT NULL',[group]);
    assert.deepEqual(detail.pricing_snapshot,original);assert.equal(detail.effective_snapshot.totalWithPpn,active.adjusted_total);
    const feed=await write('booking_viewer','','GET');
    assert.equal(feed.status,200);
    const members=(await feed.json()).filter(r=>r.transaction_id===group);
    assert.equal(members.length,2);
    for(const m of members) assert.equal(m.group_total,active.adjusted_total);
  });
  it('removing an override restores original amounts and keeps earlier entries',async()=>{
    const path='/'+group+'/adjustments';
    assert.equal((await write('booking_manager',path,'POST',{action:'remove'})).status,201);
    assert.equal((await write('booking_manager',path,'POST',{action:'remove'})).status,404);
    const data=await (await write('booking_viewer',path,'GET')).json();assert.equal(data.items.length,2);
    assert.ok(data.items.every(i=>i.is_active===false));
    const [detail]=await rows('SELECT effective_snapshot FROM booking_values WHERE group_id=$1 AND pricing_snapshot IS NOT NULL',[group]);
    assert.equal(detail.effective_snapshot.totalWithPpn,original.totalWithPpn);
    await assert.rejects(pg.query("UPDATE booking_adjustments SET reason='SYN rewrite' WHERE group_id=$1",[group]),{code:'23514'});
  });
});

describe('Adding a bus to an existing group',()=>{
  const add=(role,group,bus,placement='FULL_BODY')=>write(role,'/'+group+'/buses','POST',{bus_id:bus,placement});
  async function bus(media) {
    const [r]=await rows('INSERT INTO buses(no_polisi,media_bus) VALUES ($1,$2) RETURNING id',['SYN '+randomUUID().slice(0,12).toUpperCase(),media]);
    return r.id;
  }
  let group,noPrice,matching;
  it('applies the current tariff to the first priced addition and leaves old NULL snapshots frozen',async()=>{
    group=await newGroup(700,730);noPrice=await bus('Unknown');
    await member(pg,group.id,noPrice);
    matching=await bus('Media Uji');
    const r=await add('booking_adder',group.id,matching);
    const data=await r.json();assert.equal(r.status,201,JSON.stringify(data));assert.equal(data.priced,true);
    const prices=await rows('SELECT bus_id,pricing_snapshot FROM booking_details WHERE group_id=$1',[group.id]);
    assert.equal(prices.find(b=>b.bus_id===matching).pricing_snapshot.basePrice,'125000.00');
    assert.equal(prices.find(b=>b.bus_id===noPrice).pricing_snapshot,null);
  });
  it('copies the original sibling snapshot, even for a bus without a mapped tariff',async()=>{
    const newId=await bus('Unknown');
    const r=await add('booking_adder',group.id,newId,'BACK_BODY');assert.equal(r.status,201);
    const [row]=await rows('SELECT a.pricing_snapshot=b.pricing_snapshot AS same FROM booking_details a JOIN booking_details b ON a.group_id=b.group_id WHERE a.bus_id=$1 AND b.bus_id=$2',[newId,matching]);
    assert.equal(row.same,true);
  });
  it('prefers a priced sibling of the same placement and applies the active override only once',async()=>{
    const group=await newGroup(890,920);
    for(const [placement,price] of [['FULL_BODY','600'],['BACK_BODY','400']]){
      await pg.query(`INSERT INTO booking_details(group_id,bus_id,placement,created_by,updated_by,pricing_snapshot)
        VALUES ($1,$2,$3,$4,$4,jsonb_build_object('basePrice',$5::text,'monthlyRevenue',$5::text,'totalWithPpn',$5::text,'ppn','0'))`,
        [group.id,await bus(null),placement,actor,price]);
    }
    await pg.query("INSERT INTO booking_adjustments(group_id,computed_total,adjusted_total,reason,created_by) VALUES($1,1000,500,'SYN ratio',$2)",[group.id,actor]);
    const r=await add('booking_adder',group.id,await bus(null),'BACK_BODY');
    assert.equal(r.status,201);
    const [v]=await rows("SELECT pricing_snapshot->>'basePrice' AS original,effective_snapshot->>'basePrice' AS effective FROM booking_values WHERE id=$1",[(await r.json()).id]);
    assert.deepEqual(v,{original:'400',effective:'200.00'});
  });
  it('records an unpriced addition with a warning and preserves its frozen bus operator',async()=>{
    const empty=await newGroup(740,770);await member(pg,empty.id,noPrice);
    const newId=await bus('Unknown');
    const r=await add('booking_adder',empty.id,newId);const payload=await r.json();
    assert.equal(r.status,201);assert.equal(payload.priced,false);assert.match(payload.warn,/Media/);
    const [row]=await rows('SELECT pricing_snapshot,bus_no_polisi_snapshot FROM booking_details d JOIN booking_bus_identity i ON i.booking_id=d.id WHERE d.id=$1',[payload.id]);
    assert.equal(row.pricing_snapshot,null);assert.match(row.bus_no_polisi_snapshot,/^SYN /);
  });
  it('rejects duplicate members and ungranted callers without adding audit rows',async()=>{
    const before=await rows('SELECT id FROM booking_audit WHERE group_id=$1 ORDER BY id',[group.id]);
    assert.equal((await add('booking_adder',group.id,matching)).status,409);
    assert.equal((await add('booking_viewer',group.id,matching)).status,403);
    assert.deepEqual(await rows('SELECT id FROM booking_audit WHERE group_id=$1 ORDER BY id',[group.id]),before);
  });
});
if(process.env.TEST_MINIO_ENDPOINT) describe('Private MinIO documents',()=>{
  let record,doc,photoId,pdf;
  async function call(path,role,init={}) {
    return fetch(origin+'/api/branding/'+path,{...init,headers:{cookie:'fimo_session='+tokens[role],origin,...init.headers}});
  }
  function upload(record_id,blob,name,type='INVOICE'){
    const body=new FormData();body.set('record_id',record_id);body.set('doc_type',type);body.set('file',blob,name);return body;
  }
  before(async()=>{
    const {PDFDocument}=await import('pdf-lib');
    const document=await PDFDocument.create();document.addPage().drawText('Synthetic invoice');
    pdf=await document.save();
    for(const permission of ['branding.documents.view','branding.documents.manage'])
      await pg.query("INSERT INTO role_permissions VALUES('booking_manager',$1)",[permission]);
  });
  it('rejects ungranted callers and creates a normalized client record',async()=>{
    assert.equal((await call('documents','booking_adder')).status,403);
    const init={method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({brand_name:'SYN Archive'})};
    const response=await call('clients','booking_manager',init);
    assert.equal(response.status,201);record=(await response.json()).id;
    assert.equal((await call('clients','booking_manager',init)).status,409);
  });
  it('uploads a PDF and reads exactly the committed, checksummed version',async()=>{
    const response=await call('documents','booking_manager',{method:'POST',body:upload(record,new Blob([pdf],{type:'application/pdf'}),'SYN-invoice.pdf')});
    const payload=await response.json();assert.equal(response.status,201,JSON.stringify(payload));doc=payload.id;
    const saved=await call('documents/'+doc+'/content','booking_manager');
    assert.equal(saved.headers.get('content-type'),'application/pdf');assert.deepEqual(new Uint8Array(await saved.arrayBuffer()),pdf);
    const [obj]=await rows('SELECT f.* FROM file_objects f JOIN admin_documents d ON d.object_id=f.id WHERE d.id=$1',[doc]);
    assert.ok(obj.version_id && obj.version_id!=='null');assert.equal(obj.state,'READY');
  });
  it('uploads a newer revision and archives it without erasing historical bytes',async()=>{
    const response=await call('documents','booking_manager',{method:'POST',body:upload(record,new Blob([pdf],{type:'application/pdf'}),'SYN-v2.pdf')});
    assert.equal(response.status,201);const newer=(await response.json()).id;
    assert.deepEqual((await (await call('documents','booking_manager')).json()).docs.map(d=>d.id),[newer]);
    assert.equal((await call('documents/'+newer,'booking_manager',{method:'DELETE'})).status,200);
    const old=await call('documents/'+doc+'/content','booking_manager');assert.deepEqual(new Uint8Array(await old.arrayBuffer()),pdf);
  });
  it('rejects oversized or wrongly typed files, allows a synthetic PNG and records durable bus usage',async()=>{
    for(const blob of [new Blob(['no PDF'],{type:'application/pdf'}),new Blob([new Uint8Array(2*1024*1024+1)],{type:'application/pdf'})]){
      assert.equal((await call('documents','booking_manager',{method:'POST',body:upload(record,blob,'bad.pdf')})).status,400);
    }
    const form=new FormData();
    form.set('bus_id',firstBus);
    form.set('file',new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/d2kAAAAASUVORK5CYII=','base64')],{type:'image/png'}),'SYN.png');
    const response=await call('photos','booking_manager',{method:'POST',body:form});assert.equal(response.status,201);
    photoId=(await response.json()).id;assert.equal((await rows("SELECT bus_id FROM bus_usage WHERE source='photo' AND source_id=$1",[photoId]))[0].bus_id,firstBus);
  });
  it('rejects a bad FK after upload and reclaims the abandoned object metadata',async()=>{
    const r=await call('documents','booking_manager',{method:'POST',body:upload(randomUUID(),new Blob([pdf],{type:'application/pdf'}),'SYN-bad-target.pdf')});
    assert.equal(r.status,404);
    assert.deepEqual(await rows("SELECT state FROM file_objects WHERE state<>'READY'"),[]);
  });
});

if(process.env.TEST_MINIO_ENDPOINT) describe('Income claim PDF',()=>{
  let selection,report,fingerprint,finalBytes;
  async function income(path='',method='GET',body) {
    return fetch(origin+'/api/branding/income'+path,{method,headers:{origin,'content-type':'application/json',
      cookie:'fimo_session='+tokens.booking_manager},body:body && JSON.stringify(body)});
  }
  before(async()=>{
    for(const permission of ['branding.booking.view','branding.reports.view'])await pg.query("INSERT INTO role_permissions VALUES('booking_manager',$1) ON CONFLICT DO NOTHING",[permission]);
    const data=await (await income()).json();
    const item=data.items.find(i=>i.brandName==='SYN campaign');assert.ok(item);
    selection={action:'preview',reportMonth:'2026-12',itemKeys:[item.key]};
  });
  it('returns a printable preview with a fingerprint and rejects a stale finalization',async()=>{
    const r=await income('/reports','POST',selection);assert.equal(r.status,201);
    fingerprint=r.headers.get('x-fimo-preview-fingerprint');assert.match(fingerprint,/^[a-f0-9]{64}$/);
    const {PDFDocument}=await import('pdf-lib');const pdf=await PDFDocument.load(await r.arrayBuffer());assert.ok(pdf.getPageCount()>=2);
    const bad=await income('/reports','POST',{...selection,action:'finalize',previewFingerprint:'bad'});assert.equal(bad.status,409);
  });
  it('freezes the approved PDF, member identities and amounts, and rejects duplicate revenue months',async()=>{
    const body={...selection,action:'finalize',previewFingerprint:fingerprint};
    const r=await income('/reports','POST',body);assert.equal(r.status,201);
    report=r.headers.get('x-fimo-report-id');finalBytes=Buffer.from(await r.arrayBuffer());
    const again=await income('/reports','POST',{...body,reportMonth:'2027-01'});assert.equal(again.status,409);
    const [i]=await rows('SELECT snapshot FROM income_items WHERE report_id=$1',[report]);assert.equal(i.snapshot.members[0].operator,'SYN Operator');
    await assert.rejects(pg.query('DELETE FROM income_items WHERE report_id=$1',[report]),{code:'23514'});
    const saved=await income('/reports/'+report);assert.deepEqual(Buffer.from(await saved.arrayBuffer()),finalBytes);
  });
  it('restarts Nest and reads the same FINAL bytes, members and audit from storage',async()=>{
    const pid=app.pid;const exited=once(app,'exit');app.kill();await exited;
    app=spawn(process.execPath,['dist/api/main.js'],{env:{...process.env,DATABASE_URL:databaseUrl,WEB_ORIGIN:origin,PORT:'13483'},stdio:'ignore'});
    for(let i=0;i<100;i++){try{if((await fetch(origin+'/api/session')).status===401)break;}catch{}await delay(100);}
    assert.notEqual(pid,app.pid);
    const r=await income('/reports/'+report);assert.deepEqual(Buffer.from(await r.arrayBuffer()),finalBytes);
    assert.equal((await rows("SELECT count(*)::int n FROM file_audit WHERE entity_id=$1 AND action='income.finalize'",[report]))[0].n,1);
  });
});
describe('Notifications and live recaps',()=>{
  let reminder,soon;
  const call=(role,path,method='GET',data)=>fetch(origin+'/api/'+path,{method,headers:{origin,cookie:'fimo_session='+tokens[role],'content-type':'application/json'},body:data && JSON.stringify(data)});
  before(async()=>{
    soon=await newGroup(-25,4);await member(pg,soon.id,secondBus);
    for(const permission of ['branding.reports.view','branding.booking.view'])await pg.query("INSERT INTO role_permissions VALUES('booking_manager',$1) ON CONFLICT DO NOTHING",[permission]);
  });
  it('emits one H7 reminder, deduplicates concurrent reads, and respects recipient permissions',async()=>{
    const [a,b]=await Promise.all([call('booking_viewer','notifications'),call('booking_viewer','notifications')]);
    const selected=(feed)=>feed.notifications.filter(n=>n.event_type==='branding.expiration.h7');
    const first=selected(await a.json()),second=selected(await b.json());
    assert.equal(first.length,1);assert.equal(first[0].id,second[0].id);reminder=first[0].id;
    const hidden=await (await call('booking_adder','notifications')).json();assert.equal(hidden.totalCount,0);
    assert.equal((await call('booking_adder','notifications/'+reminder+'/state','PATCH',{action:'ignore'})).status,404);
  });
  it('keeps read/ignore actions private per user, and retires an explicitly finished group',async()=>{
    assert.equal((await call('booking_viewer','notifications/'+reminder+'/state','PATCH',{action:'ignore'})).status,200);
    assert.equal((await call('booking_viewer','notifications/read-all','POST',{})).status,201);
    const mine=await (await call('booking_viewer','notifications')).json(),other=await (await call('booking_manager','notifications')).json();
    assert.ok(mine.notifications.find(n=>n.id===reminder).ignored_at);assert.equal(other.notifications.find(n=>n.id===reminder).ignored_at,null);
    const [id]=await rows('SELECT id FROM booking_details WHERE group_id=$1',[soon.id]);
    assert.equal((await write('booking_manager','/'+id.id+'/status','PATCH',{status:'SELESAI'})).status,200);
    const active=await (await call('booking_viewer','notifications')).json();assert.ok(!active.notifications.some(n=>n.id===reminder));
    const history=await (await call('booking_viewer','notifications?history=1')).json();assert.ok(history.notifications.some(n=>n.id===reminder));
  });
  it('exports live fleet and income from PostgreSQL to PDF, XLSX and CSV',async()=>{
    const live=await (await call('booking_manager','branding/recap/buses')).json();
    assert.equal(live.liveBookingCount,live.rows.filter(b=>b.active).length);
    for(const kind of ['months','buses']){
      for(const [format,magic] of [['pdf','%PDF'],['xlsx','PK'],['csv','"No"']]){
        const r=await call('booking_manager','branding/recap/'+kind+'/export?format='+format);
        assert.equal(r.status,200);assert.ok(Buffer.from(await r.arrayBuffer()).subarray(0,32).includes(magic));
      }
    }
  });
  it('requires overview permission and hides protected datasets independently',async()=>{
    const path='branding/overview?start=2026-01-01&end=2026-12-31';
    assert.equal((await call('booking_viewer',path)).status,403);
    await pg.query("INSERT INTO role_permissions VALUES('booking_adder','branding.dashboard.view')");
    const data=await (await call('booking_adder',path)).json();
    assert.deepEqual(data,{buses:[],bookings:[],trend:[],reminders:[],records:[],docs:[],total:'0'});
  });
  it('applies a mixed-group Kanban transition only to its live members',async()=>{
    const [g]=await rows("SELECT id FROM booking_groups WHERE brand_name='SYN campaign'");
    assert.equal((await write('booking_manager','/'+g.id+'/group-status','POST',{status:'PROSES'})).status,403);
    const moved=await write('booking_manager','/'+g.id+'/group-status','POST',{status:'PROSES',skip_completed:true});assert.equal(moved.status,201);
    assert.deepEqual(await moved.json(),{ok:true,moved:1,skipped:1,statusCounts:{PROSES:1,SELESAI:1}});
  });
  it('moves a bus, updates its identity exactly once and preserves original pricing and prior usage',async()=>{
    const [d]=await rows("SELECT d.id,d.bus_id,d.pricing_snapshot,g.brand_name,g.company_name,g.start_date::text,g.end_date::text FROM booking_details d JOIN booking_groups g ON g.id=d.group_id WHERE g.brand_name='SYN campaign' AND d.status='PROSES'");
    const [b]=await rows("INSERT INTO buses(no_polisi,operator) VALUES ('SYN EDIT','SYN pengganti') RETURNING id");
    const form={brand_name:d.brand_name,company_name:d.company_name,start_date:d.start_date,end_date:d.end_date,bus_id:b.id,placement:'SIDE_BODY',notes:'SYN edit',booking_date:null};
    const result=await write('booking_manager','/'+d.id,'PATCH',form);assert.equal(result.status,200,JSON.stringify(await result.json()));
    const [fresh]=await rows('SELECT i.bus_operator_snapshot,d.pricing_snapshot FROM booking_details d JOIN booking_bus_identity i ON i.booking_id=d.id WHERE d.id=$1',[d.id]);
    assert.equal(fresh.bus_operator_snapshot,'SYN pengganti');assert.deepEqual(fresh.pricing_snapshot,d.pricing_snapshot);
    assert.equal((await rows("SELECT bus_id FROM bus_usage WHERE source_id=$1 AND source='booking'",[d.id])).length,2);
  });
  if(process.env.TEST_MINIO_ENDPOINT)it('creates one expiration letter for concurrent downloads and retains the exact PDF',async()=>{
    const r=await rows('SELECT reference_no,end_date::text FROM booking_groups WHERE id=$1',[soon.id]);const path='branding/expiration/'+r[0].reference_no+'/pdf?end='+r[0].end_date;
    const [first,second]=await Promise.all([call('booking_manager',path,'POST'),call('booking_manager',path,'POST')]);
    assert.equal(first.status,201);assert.equal(second.status,201);
    const bytes=Buffer.from(await first.arrayBuffer());assert.deepEqual(Buffer.from(await second.arrayBuffer()),bytes);
    assert.deepEqual(Buffer.from(await (await call('booking_manager',path)).arrayBuffer()),bytes);
    assert.equal((await rows('SELECT count(*)::int n FROM expiration_letters WHERE group_id=$1',[soon.id]))[0].n,1);
  });
});

it('reserves individual indoor and outdoor slots, including overlapping end dates',async()=>{
    const [bus]=await rows("INSERT INTO buses(no_polisi) VALUES('SYN SLOTS') RETURNING id");
    const first=await newGroup(1100,1130), next=await newGroup(1130,1160);
    const reserve=(group,code)=>pg.query(`INSERT INTO booking_details(group_id,bus_id,placement,created_by,updated_by)
      VALUES($1,$2,$3,$4,$4)`,[group.id,bus.id,code,actor]);
    await reserve(first,'LEFT_BODY');
    await reserve(next,'RIGHT_BODY');
    await reserve(first,'HANDGRIP');
    await reserve(next,'SEAT_COVER');
    for(const slot of ['FULL_BODY','SIDE_BODY','LEFT_BODY','HANDGRIP'])
      await assert.rejects(reserve(next,slot),{code:'23P01'});
    await reserve(next,'BACK_BODY');
  });

it('stores one PKS schedule per reference and moves only the finalized installment',async()=>{
  const [bus]=await rows("INSERT INTO buses(no_polisi) VALUES('SYN PKS') RETURNING id");
  const body={brand_name:'SYN Termin',start_date:'2041-01-01',end_date:'2041-02-28',
    members:['LEFT_BODY','HANDGRIP'].map(placement=>({bus_id:bus.id,placement})),
    plan:{values:['20000000','10000000'],installments:[
      {due:'2041-01-31',principal:'12000000'},{due:'2041-02-28',principal:'18000000'}]}};
  const invalid=structuredClone(body);
  invalid.plan.installments[1].principal='17999999';
  assert.equal((await write('booking_manager','','POST',invalid)).status,400);
  assert.deepEqual(await rows("SELECT FROM booking_groups WHERE brand_name='SYN Termin'"),[]);
  const res=await write('booking_manager','','POST',body);
  const group=await res.json();assert.equal(res.status,201,JSON.stringify(group));
  const [p]=await rows('SELECT outdoor::text,indoor::text FROM branding_payment_plans WHERE group_id=$1',[group.group_id]);
  assert.deepEqual(p,{outdoor:'20000000',indoor:'10000000'});
  const terms=await rows('SELECT key,installment_id,amount::text FROM income_candidates WHERE id=$1 ORDER BY ordinal',[group.group_id]);
  assert.deepEqual(terms.map(t=>t.amount),['12000000','18000000']);
  async function penalties(dates){
    return rows('SELECT * FROM installment_penalties($1::jsonb) ORDER BY settled',[JSON.stringify(dates)]);
  }
  const [jan]=await penalties({[terms[0].key]:'2041-02-03'});
  assert.deepEqual([jan.days,jan.outdoor_penalty,jan.indoor_penalty],[3,'600000','150000']);
  const [early]=await penalties({[terms[0].key]:'2041-01-20'});
  assert.equal(early.days,0);
  const overlap=await penalties({[terms[0].key]:'2041-03-03',[terms[1].key]:'2041-03-05'});
  assert.deepEqual(overlap.map(t=>t.days),[31,2]);
  const [report]=await rows(`WITH f AS (INSERT INTO file_objects(object_key,checksum,size,mime,file_name,created_by)
    VALUES('synthetic-pks',repeat('a',64),1,'application/pdf','synthetic.pdf',$1) RETURNING id)
    INSERT INTO income_reports(report_month,title,total,object_id,created_by)
    SELECT '2041-02-01','SYN report',12000000,id,$1 FROM f RETURNING id`,[actor]);
  await pg.query(`INSERT INTO income_items(report_id,group_id,installment_id,revenue_month,amount,snapshot)
    VALUES($1,$2,$3,'2041-01-01',19750000,'{"settled":"2041-03-03","principal":"12000000","outdoorPenalty":"6200000","indoorPenalty":"1550000"}')`,[report.id,group.group_id,terms[0].installment_id]);
  const [remaining]=await penalties({[terms[1].key]:'2041-03-05'});
  assert.deepEqual([remaining.days,remaining.outdoor_penalty,remaining.indoor_penalty],[2,'400000','100000']);
  const entries=await rows(`SELECT m.key,g FROM monthly_recap m CROSS JOIN jsonb_array_elements(m.groups) g WHERE g->>'brand'='SYN Termin' ORDER BY g->>'ordinal'`);
  assert.deepEqual(entries.map(e=>[e.key,e.g.reportId]),[['2041-02',report.id],['2041-02',null]]);
});

it('books digital areas by period independently of buses and snapshots the App amounts',async()=>{
  const book=(brand,pkg='HOME_SLIDE',members=[],start='2043-01-01',end='2043-01-31')=>write('booking_manager','','POST',{
    brand_name:brand,start_date:start,end_date:end,members,
    apps:[{package:pkg,months:1,gross:pkg==='POPUP'?null:pkg==='HOME_SLIDE'?1300000:2200000,value:'1000000'}],
    plan:{values:members.map(()=>'3000000'),installments:[{due:'2043-01-31',principal:members.length?'4000000':'1000000'}]}
  });
  const races=await Promise.all([book('Digital A'),book('Digital race')]);
  assert.deepEqual(races.map(r=>r.status).sort(),[201,409]);
  const first=await races.find(r=>r.status===201).json();
  const mixed=await book('Campuran Pop Up','POPUP',[{bus_id:firstBus,placement:'HANDGRIP'}]);
  assert.equal(mixed.status,201);
  const m=await mixed.json();
  for(const [group,buses,principal,indoor] of [[first,0,1000000,0],[m,1,4000000,3000000]]){
    const [term]=await rows('SELECT key,buses,amount FROM income_candidates WHERE id=$1',[group.group_id]);
    assert.equal(term.buses,buses);
    assert.equal(Number(term.amount),principal);
    const [fee]=await rows('SELECT * FROM branding_claim_penalties($1::jsonb)',[JSON.stringify({[term.key]:'2043-02-03'})]);
    assert.equal(Number(fee.app_penalty),30000);
    assert.equal(Number(fee.indoor_penalty),indoor*.005*3);
  }
  assert.equal((await book('Digital C','HOME_POPUP')).status,409);
  const changed=await write('booking_manager','/'+first.group_id+'/group-status','POST',{status:'SELESAI'});
  assert.equal(changed.status,201);
  assert.equal((await book('Digital bebas','HOME_SLIDE')).status,201);
  assert.equal((await book('Batas beririsan','HOME_SLIDE',[],'2043-01-31','2043-02-27')).status,409);
  assert.equal((await book('Bulan berikut','HOME_POPUP',[],'2043-02-01','2043-02-28')).status,201);
  assert.equal((await book('Pop Up bentrok','POPUP',[],'2043-02-01','2043-02-28')).status,409);
});
