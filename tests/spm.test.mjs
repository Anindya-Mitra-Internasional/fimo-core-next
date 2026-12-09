import assert from 'node:assert/strict';
import {before,after,describe,it} from 'node:test';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {Pool} from 'pg';
import {PDFDocument} from 'pdf-lib';

const url=new URL(process.env.TEST_DATABASE_URL);
assert.ok(['127.0.0.1','localhost','[::1]'].includes(url.hostname));
const name='spm_'+randomUUID().replaceAll('-',''),dbUrl=new URL('/'+name,url).href;
const admin=new Pool({connectionString:url.href}),pg=new Pool({connectionString:dbUrl});
const origin='http://127.0.0.1:13524';
let child,ami,jtt,actor,first,second,third,penalty;
const sessions={};
const sql=async (s,args)=>(await pg.query(s,args)).rows;
async function start(){
  child=spawn(process.execPath,['dist/api/main.js'],{env:{...process.env,PORT:'13524',WEB_ORIGIN:origin,DATABASE_URL:dbUrl},stdio:'inherit'});
  for(let i=0;i<120;i++){
    if(child.exitCode!==null)throw Error('Nest exited');
    try{if((await fetch(origin+'/api/session')).status===401)return;}catch{}
    await delay(100);
  }
  throw Error('Nest startup timed out');
}
async function stop(){if(child && child.exitCode===null && !child.signalCode){const exited=once(child,'exit');child.kill();await exited;}}
async function call(path,method='GET',body,role='manager'){
  return fetch(origin+'/api/spm/'+path,{method,headers:{origin,cookie:'fimo_session='+(sessions[role]??''),'content-type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
}
async function success(path,method,body,role){const r=await call(path,method,body,role);const data=await r.json();assert.ok(r.ok,JSON.stringify(data));return data;}
const finding=(fleet,code,time,minutes)=>({date:'2026-12-03',fleet,code,time,durationMinutes:minutes,sourceRef:'SYN '+fleet+' '+time,evidence:'SYN inspection'});
const ingest=(source,rows,operatorName)=>success('findings','POST',{source,rows,operatorName,fileName:'SYN.csv'});
before(async()=>{
  await admin.query('CREATE DATABASE '+name);await start();
  for(const role of ['manager','reader','none']){
    await pg.query('INSERT INTO roles VALUES($1)',[role]);
    if(role!=='none')await pg.query("INSERT INTO role_permissions VALUES($1,'spm.view')",[role]);
    if(role==='manager')await pg.query("INSERT INTO role_permissions VALUES($1,'spm.manage')",[role]);
    const [r]=await sql('INSERT INTO staff(username,display_name,role) VALUES($1,$1,$1) RETURNING id',[role]);
    sessions[role]=randomBytes(32).toString('hex');
    await pg.query("INSERT INTO staff_sessions VALUES($1,$2,now()+interval '1 hour')",[createHash('sha256').update(sessions[role]).digest('hex'),r.id]);
    if(role==='manager')actor=r.id;
  }
  [ami,jtt]=(await sql("INSERT INTO buses(no_polisi,hull_no,operator) VALUES('SYN AMI','A901','PT AMI'),('SYN JTT','J901','PT JTT') RETURNING id")).map(b=>b.id);
});
after(async()=>{await stop();await pg.end();await admin.query('DROP DATABASE IF EXISTS '+name+' WITH (FORCE)');await admin.end();});

describe('SPM SQL',()=>{
  it('seeds all 53 regulatory rates and locks the five specified codes',async()=>{
    assert.equal((await sql('SELECT count(*)::int n FROM spm_rates'))[0].n,53);
    for(const [code,amount] of Object.entries({'OP-001':'500000.00','OP-006':'500000.00','OP-009':'500000.00','OP-021':'1000000.00','OP-028':'500000.00'})){
      assert.equal((await sql('SELECT amount FROM spm_rates WHERE kode_pelanggaran=$1',[code]))[0].amount,amount);
      await assert.rejects(pg.query('UPDATE spm_rates SET amount=NULL WHERE kode_pelanggaran=$1',[code]),{code:'23514'});
    }
  });
  it('supports minutes over midnight and preserves missing times',async()=>{
    const [r]=await sql("SELECT spm_elapsed('23:30','02:30') midnight,spm_elapsed(NULL,'02:30') missing");
    assert.deepEqual(r,{midnight:180,missing:null});
  });
});
describe('SPM API',()=>{
  it('separates unauthenticated, denied, read-only and management access',async()=>{
    assert.equal((await call('rates','GET',undefined,'anonymous')).status,401);
    assert.equal((await call('findings','GET',undefined,'none')).status,403);
    assert.equal((await success('rates','GET',undefined,'reader')).rates.length,53);
    assert.equal((await call('findings','POST',{},'reader')).status,403);
    assert.equal((await call('penalties','POST',{},'reader')).status,403);
    assert.equal((await call('mapping-buses','GET',undefined,'reader')).status,403);
  });
  it('repeated and concurrent Dishub imports preserve one batch and three findings',async()=>{
    const rows=[finding('A901','OP-006','09:00',350),finding('A901','OP-006','10:00',350),finding('J901','OP-021','12:00',null)];
    const [a,b]=await Promise.all([ingest('DISHUB',rows),ingest('DISHUB',rows)]);
    assert.deepEqual(a,b);assert.equal(a.inserted,3);
    const all=(await success('findings?page=1&per=10&month=2026-12&sort=date&dir=asc')).findings;
    [first,second,third]=rows.map(row=>all.find(f=>f.time===row.time).id);
    assert.equal(all.find(f=>f.id===first).status,'Klarifikasi Diajukan');
    assert.equal((await sql("SELECT count(*)::int n FROM spm_audit WHERE action='spm.import'"))[0].n,1);
  });
  it('rejects any attempt to fine NULL or 179 operator minutes, including direct SQL',async()=>{
    for(const duration of [null,179]){
      await ingest('OPERATOR',[finding('A901','OP-006','09:00',duration)],'PT AMI');
      const d=await success('findings/'+first,'PATCH',{status:'Disetujui'});assert.equal(d.status,'Klarifikasi Diajukan');
      await assert.rejects(pg.query('INSERT INTO spm_penalties(finding_id,actor_id) VALUES($1,$2)',[first,actor]),{code:'23514'});
    }
  });
  it('requires manual AMI mapping for a vendor and keeps separate reporting and physical operators',async()=>{
    const r=await ingest('OPERATOR',[finding('A901','OP-006','10:00',180)],'Vendor Outsourcing SDM');
    assert.equal(r.stillViolation,1);
    const before=await success('findings/'+second,'PATCH',{status:'Disetujui'});assert.equal(before.bus_id,null);
    assert.equal((await call('findings/'+second,'PATCH',{busId:jtt})).status,400);
    await success('findings/'+second,'PATCH',{busId:ami});
    const f=(await success('findings')).findings.find(f=>f.id===second);
    assert.deepEqual([f.eligible,f.operator,f.mappedOperator,f.operatorDurationMin],[true,'Vendor Outsourcing SDM','PT AMI',180]);
  });
  it('calculates numeric totals and freezes one snapshot under concurrent determination',async()=>{
    await success('findings/'+third,'PATCH',{status:'Disetujui',quantity:'2.25'});
    const metrics=await success('overview?year=2026&month=12');
    assert.equal(metrics.total,'2750000.00');assert.equal(metrics.operators['Vendor Outsourcing SDM'].total,'500000.00');
    const results=await Promise.all([success('penalties','POST',{year:'2026'}),success('penalties','POST',{year:'2026'})]);
    assert.equal(results.reduce((n,r)=>n+r.created,0),2);
    const all=await success('penalties?year=2026');penalty=all.penalties.find(p=>p.findingId===second).id;
    assert.equal(all.penalties.find(p=>p.findingId===third).amount,'2250000.00');
    await pg.query("UPDATE buses SET hull_no='SYN NEW' WHERE id=$1",[ami]);
    assert.equal((await success('penalties')).penalties.find(p=>p.id===penalty).fleet,'A901');
    assert.equal((await call('findings/'+second,'PATCH',{quantity:'4'})).status,409);
  });
  it('retains clarification in the report and excludes it from summary totals',async()=>{
    const {summary,count}=await success('reconciliation/summary');assert.equal(count,2);
    assert.deepEqual(summary.map(r=>r.total).sort(),['2250000.00','500000.00']);
    const report=await call('reconciliation/report?month=2026-12','GET',undefined,'reader');
    assert.equal(report.status,200);const pdf=await PDFDocument.load(await report.arrayBuffer());
    assert.ok(pdf.getPageCount()>=2);assert.equal((await call('reconciliation/report?month=2026-11')).status,404);
  });
  it('freezes final documents and keeps distinct historical bus usage',async()=>{
    await success('penalties/'+penalty,'PATCH',{docStatus:'Finalized'});
    assert.equal((await call('penalties/'+penalty,'PATCH',{docStatus:'Draft'})).status,409);
    await assert.rejects(pg.query('UPDATE spm_penalties SET amount=0 WHERE id=$1',[penalty]),{code:'23514'});
    assert.equal((await sql("SELECT count(*)::int n FROM bus_usage WHERE source='spm' AND bus_id=$1",[ami]))[0].n,2);
  });
  it('retains an unmatched operator row and reconciles it exactly once when resubmitted after Dishub',async()=>{
    const row={...finding('J901','OP-001','14:00',null),date:'2027-01-03'};
    const a=await ingest('OPERATOR',[row],'PT JTT');
    assert.equal(a.unmatched,1);
    assert.equal((await sql('SELECT payload FROM spm_pending_rows WHERE batch_id=$1',[a.batchId])).length,1);
    await ingest('DISHUB',[row]);
    const b=await ingest('OPERATOR',[row],'PT JTT');assert.equal(b.matched,1);assert.equal(b.unmatched,0);
    assert.deepEqual(b,await ingest('OPERATOR',[row],'PT JTT'));
    assert.equal((await sql('SELECT payload FROM spm_pending_rows WHERE batch_id=$1',[a.batchId])).length,0);
  });
  it('keeps a configurable tariff snapshot and rejects changes to mandatory rates',async()=>{
    const input={kode_pelanggaran:'SYN-TEST',deskripsi_pelanggaran:'SYN tarif',amount:'100000.75'};
    await success('rates','POST',input);
    const row={...finding('J901','SYN-TEST','17:00',null),date:'2028-01-05'};
    await ingest('DISHUB',[row]);
    const {findings:[f]}=await success('findings?year=2028');
    await success('findings/'+f.id,'PATCH',{status:'Disetujui',quantity:'2'});
    await success('penalties','POST',{year:'2028'});
    await success('rates','POST',{...input,amount:'999'});
    const {penalties:[fine]}=await success('penalties?year=2028');assert.equal(fine.amount,'200001.50');
    const [snap]=await sql("SELECT snapshot->>'rate' original,monitoring_only FROM spm_penalties WHERE id=$1",[fine.id]);
    assert.equal(snap.original,'100000.75');assert.equal(snap.monitoring_only,true);
    assert.equal((await call('rates','POST',{...input,kode_pelanggaran:'OP-021',amount:'999'})).status,400);
  });
  it('restarts the API and reads the committed snapshot, decision and audit',async()=>{
    await stop();await start();const {penalties}=await success('penalties','GET',undefined,'reader');
    const p=penalties.find(p=>p.id===penalty);assert.deepEqual([p.amount,p.docStatus],['500000.00','Finalized']);
    assert.equal((await sql("SELECT count(*)::int n FROM spm_audit WHERE entity_id=$1 AND action='spm.penalty.status'",[penalty]))[0].n,1);
  });
});
