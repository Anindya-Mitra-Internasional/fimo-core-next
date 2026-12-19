import assert from 'node:assert/strict';
import {before,after,it} from 'node:test';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {setTimeout as sleep} from 'node:timers/promises';
import {triggerBuild} from '../dist/api/cms/build.js';
import {item,publicationIssues,transport} from '../dist/api/cms/schema.js';
import {Pool} from 'pg';

const base=new URL(process.env.TEST_DATABASE_URL);
assert.ok(['localhost','127.0.0.1','[::1]'].includes(base.hostname));
const name='cms_'+randomUUID().replaceAll('-',''),dbUrl=new URL('/'+name,base).href;
const admin=new Pool({connectionString:base.href}),db=new Pool({connectionString:dbUrl});
const api='http://127.0.0.1:16387',web='http://127.0.0.1:14615';
const env={...process.env,CMS_CLOUDFLARE_DEPLOY_HOOK:'',MINIO_ENDPOINT:process.env.TEST_MINIO_ENDPOINT,MINIO_BUCKET:'cms-'+randomUUID(),WEB_ORIGIN:web,API_INTERNAL_URL:api,DATABASE_URL:dbUrl},children=[],tokens={};
async function start(args,port,url,status){
  const c=spawn(process.execPath,args,{env:{...env,PORT:String(port)},stdio:'inherit'});children.push(c);
  for(let i=0;i<200;i++){
    if(c.exitCode!==null)throw Error('Server exited');
    try{if((await fetch(url)).status===status)return;}catch{}
    await sleep(150);
  }
  throw Error('Server failed to start');
}
before(async()=>{
  assert.ok(['localhost','127.0.0.1','[::1]'].includes(new URL(env.MINIO_ENDPOINT).hostname));
  await admin.query('CREATE DATABASE '+name);await start(['dist/api/main.js'],16387,api+'/api/session',401);
  await db.query("INSERT INTO roles VALUES('platform_reader')");
  for(const role of ['superadmin','platform_reader']){
    const [{id}]=(await db.query("INSERT INTO staff(username,display_name,role) VALUES($1,$1,$1) RETURNING id",[role])).rows;
    tokens[role]=randomBytes(32).toString('hex');
    await db.query("INSERT INTO staff_sessions VALUES($1,$2,now()+interval '1 hour')",[createHash('sha256').update(tokens[role]).digest('hex'),id]);
  }
  await db.query("INSERT INTO role_permissions SELECT 'platform_reader',code FROM permissions WHERE code IN ('cms.view','cms.publish') ON CONFLICT DO NOTHING");
});
after(async()=>{
  for(const c of children.reverse()){if(c.exitCode===null && !c.signalCode){const done=once(c,'exit');c.kill();await done;}}
  await db.end();await admin.query('DROP DATABASE IF EXISTS '+name);await admin.end();
});

const pub=api+'/api/public/cms',snapshot=()=>fetch(pub+'/snapshot');
const staff=(path='',body,role='superadmin')=>fetch(api+'/api/cms'+path,{
 method:body?'POST':'GET',headers:{origin:web,cookie:'fimo_session='+tokens[role],
 ...(body instanceof FormData?{}:{'content-type':'application/json'})},
 body:body instanceof FormData?body:JSON.stringify(body)
});
async function ok(response){
 const r=await response, data=await r.json();
 if(!r.ok)assert.fail(JSON.stringify(data));
 return data;
}
const save=(revision,item)=>staff('/draft',{action:'save',revision,item});
const publish=(revision,restore,role)=>staff('/publish',{revision,restore},role);

it('seeds the website as a private, validated draft',async()=>{
 assert.equal((await snapshot()).status,404);
 assert.equal((await fetch(api+'/api/cms')).status,401);
 const {data,issues}=await ok(staff());
 assert.deepEqual(issues,[]);
 const of=k=>data.filter(x=>x.kind===k);
 assert.deepEqual(['news','stop','route','trial','fare','media'].map(k=>of(k).length),[3,519,20,21,5,14]);
 assert.equal(of('route').flatMap(x=>x.body.stops).length,994);
 assert.equal(of('stop').filter(x=>x.body.lat===null).length,2);
 assert.deepEqual(of('fare').map(({body:b})=>[b.regular,b.electric]),[[3500,null],[2700,2700],[500,500],[2000,2000],[2000,2000]]);
 assert.equal(of('fare').filter(x=>x.body.card).length,4);
});
it('checks loops, coordinates, card balances, references and integer rupiah',async()=>{
 const {data}=await ok(staff());
 const first=k=>data.find(x=>x.kind===k);
 const fare=first('fare');
 fare.body.regular=-1;assert.equal(item.safeParse(fare).success,false);
 fare.body.regular=0.5;assert.equal(item.safeParse(fare).success,false);
 first('route').body.stops=['missing','p2-471'];
 first('stop').body.lat=null;
 data.find(x=>x.kind==='fare'&&x.body.card).body.card.balance=999999;
 const errors=publicationIssues(data).join(' ');
 for(const text of ['missing','kembali','pasangan koordinat','Saldo'])assert.ok(errors.includes(text));
});
it('requires an extra grant for transport publish and rollback, rejects stale edits and keeps the draft',async()=>{
 const {revision:r,data}=await ok(staff());
 const route=data.find(x=>x.kind==='route');
 assert.equal((await staff('/draft',{action:'save',item:route,revision:r},'platform_reader')).status,403);
 assert.equal((await publish(r,undefined,'platform_reader')).status,403);
 const first=await ok(publish(r));
 assert.equal(first.build,'disabled');
 route.body.minutes++;
 const results=await Promise.all([save(r+1,route),save(r+1,route)]);
 assert.deepEqual(results.map(r=>r.status).sort(),[201,409]);
 assert.equal((await ok(snapshot())).data.find(x=>x.kind==='route').body.minutes,route.body.minutes-1);
 await ok(publish(r+2));
 assert.equal((await publish(r+3,first.version,'platform_reader')).status,403);
 const restored=await ok(publish(r+3,first.version));
 assert.equal(restored.version,first.version+2);
 const current=await ok(snapshot());
 assert.deepEqual(Object.keys(current).sort(),['data','publishedAt','schemaVersion','version']);
 assert.equal(current.data.find(x=>x.kind==='route').body.minutes,route.body.minutes-1);
 assert.equal((await ok(staff())).sensitive,true);
 await ok(publish(r+4));
 await assert.rejects(db.query('DELETE FROM cms_publications'));
 assert.equal((await db.query("SELECT count(*) FROM cms_audit WHERE action='rollback'")).rows[0].count,'1');
});
it('blocks broken drafts and isolates uploaded media until active publication',async()=>{
 if(!(await ok(staff())).history.length)await ok(publish(0));
 const {revision:r}=await ok(staff());
 const form=new FormData();
 form.set('file',new Blob(['%PDF-1.4 synthetic'],{type:'application/pdf'}),'synthetic.pdf');
 const source=await ok(staff('/media',form));
 const asset=()=>fetch(pub+'/media/'+source.assetId);
 const row={kind:'media',position:99,id:'test',body:{title:'Test',alt:'Synthetic',source}};
 await ok(save(r,row));
 assert.equal((await asset()).status,404);
 const before=(await ok(snapshot())).version;
 await ok(publish(r+1,undefined,'platform_reader'));
 assert.equal(await (await asset()).text(),'%PDF-1.4 synthetic');
 await ok(publish(r+2,before,'platform_reader'));
 assert.equal((await asset()).status,404);
 await ok(staff('/draft',{action:'delete',kind:'stop',id:'p2-471',revision:r+3}));
 assert.equal((await publish(r+4)).status,400);
 assert.ok((await ok(snapshot())).data.some(x=>x.id==='p2-471'));
});
it('accepts only fixed aggregate dimensions without identifiers',async()=>{
 const preflight=await fetch(pub+'/events',{method:'OPTIONS',headers:{origin:'https://transjogja.anindya.co.id'}});
 assert.equal(preflight.status,204);
 assert.equal(preflight.headers.get('access-control-allow-origin'),'https://transjogja.anindya.co.id');
 const send=(body,origin='https://transjogja.anindya.co.id')=>fetch(pub+'/events',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)});
 const event={event:'visit',feature:'home'};
 assert.equal((await send(event,web)).status,403);
 assert.equal((await send({...event,ip:'synthetic'})).status,400);
 for(const response of await Promise.all([send(event),send(event)]))assert.equal(response.status,204);
 assert.equal((await ok(staff())).stats[0].hits,'2');
});

it('covers linked card artwork and map changes with the transport grant',async()=>{
 const {data}=await ok(staff());
 const protectedRows=transport(data);
 for(const id of ['reguler','peta-jaringan','uji-coba-l2']){
  assert.ok(protectedRows.some(row=>row.kind==='media'&&row.id===id));
 }
 assert.ok(!protectedRows.some(row=>row.id==='run26'));
});
it('rejects internal fields, unsafe URLs and missing editor origin',async()=>{
 const {revision,data}=await ok(staff());
 const row=data.find(x=>x.kind==='setting');
 assert.equal((await save(revision,{...row,body:{...row.body,object_key:'synthetic'}})).status,400);
 assert.equal((await save(revision,{...row,body:{...row.body,href:'javascript:void(0)'}})).status,400);
 const r=await fetch(api+'/api/cms/draft',{method:'POST',headers:{cookie:'fimo_session='+tokens.superadmin,'content-type':'application/json'},body:JSON.stringify({revision,action:'save',item:row})});
 assert.equal(r.status,403);
 assert.equal((await ok(staff())).revision,revision);
});

it('keeps deployment optional and reports hook failures without network access',async()=>{
 const target='https://api.cloudflare.com/client/v4/pages/webhooks/deploy_hooks/synthetic';
 const fail=async()=>{throw Error('synthetic failure');};
 assert.equal(await triggerBuild('',fail),'disabled');
 assert.equal(await triggerBuild('https://invalid.example/',fail),'invalid');
 assert.equal(await triggerBuild(target,fail),'failed');
 assert.equal(await triggerBuild(target,async()=>new Response(null,{status:503})),'failed');
 assert.equal(await triggerBuild(target,async()=>new Response(null,{status:202})),'accepted');
});
