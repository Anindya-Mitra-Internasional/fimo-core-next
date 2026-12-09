import assert from 'node:assert/strict';
import {before,after,it} from 'node:test';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {once} from 'node:events';
import {spawn} from 'node:child_process';
import {setTimeout as sleep} from 'node:timers/promises';
import {Pool} from 'pg';
import {PDFDocument} from 'pdf-lib';

const url=new URL(process.env.TEST_DATABASE_URL);
assert.ok(['127.0.0.1','localhost','[::1]'].includes(url.hostname));
const name='claim_'+randomUUID().replaceAll('-',''),dbUrl=new URL('/'+name,url).href;
const admin=new Pool({connectionString:url.href}),db=new Pool({connectionString:dbUrl});
if(process.env.TEST_MINIO_ENDPOINT){
  const endpoint=new URL(process.env.TEST_MINIO_ENDPOINT);
  assert.ok(['localhost','127.0.0.1','[::1]'].includes(endpoint.hostname));
  process.env.MINIO_ENDPOINT=endpoint.href;process.env.MINIO_BUCKET='synthetic-'+randomUUID();
}
const origin='http://127.0.0.1:13601',sessions={},actors={};let child,vehicle,regulation,category,claim,archived,item,revenue;
async function start(){
  child=spawn(process.execPath,['dist/api/main.js'],{env:{...process.env,PORT:'13601',WEB_ORIGIN:origin,DATABASE_URL:dbUrl},stdio:'inherit'});
  for(let i=0;i<120;i++){
    if(child.exitCode!==null)throw Error('Nest startup failed');
    try{if((await fetch(origin+'/api/session')).status===401)return;}catch{}
    await sleep(100);
  }
  throw Error('Nest startup timed out');
}
async function stop(){if(child?.exitCode===null && !child.signalCode){const done=once(child,'exit');child.kill();await done;}}
async function call(path,actor='owner',body){
  return fetch(origin+'/api/claim/'+path,{method:body===undefined?'GET':'POST',headers:{origin,cookie:'fimo_session='+(sessions[actor]??''),
    'content-type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
}
async function ok(path,actor,body){
  const r=await call(path,actor,body),v=await r.json();assert.ok(r.ok,JSON.stringify(v));return v;
}
const change=(actor,body)=>call('claims/'+claim,actor,body);
const approved=(actor,body)=>ok('claims/'+claim,actor,body);
const create=()=>ok('claims','owner',{vehicle_type_id:vehicle,regulation_version_id:regulation,period_month:2,period_year:2030,
  operator_name:'SYN Angkutan',pic_name:'SYN PIC',pic_position:'SYN Jabatan'});
before(async()=>{
  await admin.query('CREATE DATABASE '+name);await start();
  await db.query("INSERT INTO roles VALUES('no_grants')");
  for(const actor of ['owner','verifier','approver','none']){
    actors[actor]=(await db.query('INSERT INTO staff(username,display_name,role) VALUES($1,$1,$2) RETURNING id',[actor,actor==='none'?'no_grants':'superadmin'])).rows[0].id;
    sessions[actor]=randomBytes(32).toString('hex');
    await db.query("INSERT INTO staff_sessions VALUES($1,$2,now()+interval '1 hour')",[createHash('sha256').update(sessions[actor]).digest('hex'),actors[actor]]);
  }
});
after(async()=>{await stop();await db.end();await admin.query('DROP DATABASE IF EXISTS '+name);await admin.end();});

it('denies anonymous and ungranted accounts, publishes the claim permissions',async()=>{
  assert.equal((await call('claims','unknown')).status,401);
  assert.equal((await call('claims','none')).status,403);
  assert.equal((await db.query("SELECT count(*) FROM permissions WHERE module='claim'")).rows[0].count,'11');
});
it('creates the category tree and allocates 15 unique monthly numbers concurrently',async()=>{
  vehicle=(await ok('master','owner',{_entity:'vehicle',code:'T',name:'SYN Type'})).id;
  regulation=(await ok('master','owner',{_entity:'regulation',code:'R',title:'SYN Regulation'})).id;
  category=(await ok('master','owner',{_entity:'category',vehicle_type_id:vehicle,regulation_version_id:regulation,
    code:'1.1',name:'SYN direct',category_type:'DIRECT_COST',is_input:true})).id;
  const doc=(await ok('master','owner',{_entity:'doctype',code:'PDF',name:'SYN document'})).id;
  await ok('master','owner',{_entity:'requirement',cost_category_id:category,document_type_id:doc,is_mandatory:true});
  const rows=await Promise.all(Array.from({length:15},create));assert.equal(new Set(rows.map(r=>r.claim_number)).size,15);
  claim=rows[0].id;archived=rows[1].id;
  assert.equal((await db.query('SELECT allocations FROM claim_counters')).rows[0].allocations,15);
  item=(await ok('claims/'+claim)).items[0].id;
});
it('calculates tax and profit in numeric, records missing evidence as a warning, commits submit snapshot',async()=>{
  await approved('owner',{_action:'items',items:[{id:item,nominal_base:'1000.05',tax_type:'PPN_11'}]});
  await approved('owner',{_action:'revenues',revenues:[{revenue_code:'TK',revenue_name:'SYN tiket',category:'TICKET',nominal:'25.75'}]});
  const b=await ok('claims/'+claim);assert.equal(b.claim.total_operational_cost,'1187.76');assert.equal(b.claim.calculated_subsidy,'1162.01');
  assert.equal(b.validation.isValid,true);assert.equal(b.validation.itemIssues.length,1);revenue=b.revenues[0].id;
  await approved('owner',{_action:'submit'});assert.equal((await ok('claims/'+claim)).claim.status,'IN_REVIEW');
});
const verified=()=>({_action:'verified',items:[{id:item,amount:'1000.00'}],revenues:[{id:revenue,amount:'24.25'}]});
it('rejects self-verification including superadmins, validates all rows before any change',async()=>{
  assert.equal((await change('owner',verified())).status,403);
  assert.equal((await change('verifier',{...verified(),revenues:[]})).status,400);
  assert.equal((await change('verifier',{...verified(),revenues:[{id:revenue,amount:'100'}]})).status,400);
  assert.equal((await ok('claims/'+claim)).items[0].verified_amount,null);
});
it('returns rejected claims for revision and preserves the new submission version',async()=>{
  await approved('verifier',{_action:'reject',review_notes:'SYN periksa bukti'});
  assert.equal((await ok('claims/'+claim)).claim.status,'REVISION_REQUIRED');
  await approved('owner',{_action:'submit',revision_reason:'SYN diperbaiki'});
  const b=await ok('claims/'+claim);assert.equal(b.versions.length,2);assert.equal(b.claim.current_version,2);
});
it('saves verified values by atomic bulk upsert, blocks approval by verifier',async()=>{
  await approved('verifier',verified());
  const b=await ok('claims/'+claim);assert.equal(b.items[0].verified_amount,'1000.00');assert.equal(b.revenues[0].verified_amount,'24.25');
  assert.equal(b.claim.calculated_verified_subsidy,'1045.75');assert.equal(b.claim.calculated_subsidy,'1162.01');
  assert.equal((await change('verifier',{_action:'approve'})).status,403);
});
it('allows one concurrent approval, preserves proposed/verified values and separates monitoring fines',async()=>{
  const results=await Promise.all([change('approver',{_action:'approve'}),change('approver',{_action:'approve'})]);
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  const [month]=(await ok('claims?scope=reports')).periods;assert.equal(month.disbursed,'1045.75');assert.equal(month.monitoring_net,'1045.75');
  assert.equal((await change('owner',{_action:'items',items:[{id:item,nominal_base:'2',tax_type:'NONE'}]})).status,409);
  await assert.rejects(db.query('UPDATE claim_revenues SET nominal=0 WHERE id=$1',[revenue]));
  await approved('approver',{_action:'complete'});
});
it('archives draft while retaining items and audit, and keeps completed snapshot after restart',async()=>{
  await ok('claims/'+archived,'owner',{_action:'archive'});
  assert.ok((await ok('claims/'+archived)).claim.archived_at);
  assert.ok(!(await ok('claims')).claims.some(c=>c.id===archived));
  await assert.rejects(db.query('DELETE FROM claims WHERE id=$1',[archived]));
  await stop();await start();
  const b=await ok('claims/'+claim);assert.equal(b.claim.status,'COMPLETED');assert.equal(b.claim.calculated_verified_subsidy,'1045.75');
  assert.equal((await db.query("SELECT count(*) FROM claim_versions WHERE claim_id=$1",[claim])).rows[0].count,'3');
});

it('includes an approved SPM fine once per violation month without reducing booked subsidy',async()=>{
  const bus=(await db.query("INSERT INTO buses(no_polisi,operator) VALUES('SYN KLAIM','PT AMI') RETURNING id")).rows[0].id;
  const batch=(await db.query("INSERT INTO spm_batches(digest,source,file_name,row_count,actor_id) VALUES('synthetic-claim','DISHUB','claim.csv',1,$1) RETURNING id",[actors.owner])).rows[0].id;
  const finding=(await db.query("INSERT INTO spm_findings(batch_id,bus_id,source_identifier,occurred_date,violation_code,status) VALUES($1,$2,'SYN KLAIM','2030-02-05','OP-009','Disetujui') RETURNING id",[batch,bus])).rows[0].id;
  await db.query("INSERT INTO spm_penalties(finding_id,actor_id) VALUES($1,$2)",[finding,actors.approver]);
  const month=(await ok('claims?scope=reports')).periods.find(p=>p.period==='2030-02');
  assert.equal(month.disbursed,'1045.75');assert.equal(month.fines,'500000.00');assert.equal(month.monitoring_net,'-498954.25');
  assert.equal((await ok('claims/'+claim)).claim.calculated_verified_subsidy,'1045.75');
});
it('exports the frozen approved amount and retains identical PDF after restart',async()=>{
  const pdf=await call('claims/'+claim+'/pdf'),csv=await call('claims/'+claim+'/summary');
  assert.equal(pdf.status,200);const bytes=Buffer.from(await pdf.arrayBuffer());
  assert.equal(bytes.subarray(0,5).toString(),'%PDF-');assert.match(await csv.text(),/1162.01/);
  await stop();await start();assert.deepEqual(Buffer.from(await (await call('claims/'+claim+'/pdf')).arrayBuffer()),bytes);
});

it('stores private PDF evidence in MinIO and rejects a download through another claim',async()=>{
  const parent=(await create()).id;
  const bundle=await ok('claims/'+parent);
  const item=bundle.items[0],type=bundle.requirements[0].document_type_id;
  const doc=await PDFDocument.create();doc.addPage();const bytes=Buffer.from(await doc.save());
  const form=new FormData();form.set('claim_item_id',item.id);form.set('document_type_id',type);
  form.set('file',new Blob([bytes],{type:'application/pdf'}),'synthetic.pdf');
  const res=await fetch(origin+'/api/claim/claims/'+parent+'/documents',{method:'POST',redirect:'manual',
    headers:{origin,cookie:'fimo_session='+sessions.owner},body:form});
  assert.equal(res.status,303);assert.ok(res.headers.get('location').includes('?ok='));
  const evidence=(await ok('claims/'+parent)).documents[0];assert.equal(evidence.page_count,1);
  assert.equal((await call('claims/'+claim+'/documents/'+evidence.id)).status,404);
  await stop();await start();const stored=await call('claims/'+parent+'/documents/'+evidence.id);
  assert.deepEqual(Buffer.from(await stored.arrayBuffer()),bytes);
});
