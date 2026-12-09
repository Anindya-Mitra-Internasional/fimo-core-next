import assert from 'node:assert/strict';
import {before,after,it,describe} from 'node:test';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {Pool} from 'pg';

const adminUrl=new URL(process.env.TEST_DATABASE_URL);
assert.ok(['127.0.0.1','localhost','[::1]'].includes(adminUrl.hostname));
const name='pricing_'+randomUUID().replaceAll('-','');
const admin=new Pool({connectionString:adminUrl.href});
const url=new URL('/'+name,adminUrl).href;
const pg=new Pool({connectionString:url});
const origin='http://127.0.0.1:13482';
let child,actor;
const tokens={};
async function start(){
  child=spawn(process.execPath,['dist/api/main.js'],{env:{...process.env,DATABASE_URL:url,PORT:'13482',WEB_ORIGIN:origin},stdio:'ignore'});
  for(let i=0;i<100;i++){
    if(child.exitCode!==null) throw Error('Nest exited '+child.exitCode);
    try{if((await fetch(origin+'/api/session')).status===401)return;}catch{}
    await delay(100);
  }
  throw Error('Nest did not start');
}
async function stop(){if(child?.exitCode===null && !child.signalCode){const done=once(child,'exit');child.kill();await done;}}
async function request(role,path='versions',body){
  return fetch(origin+'/api/pricing/'+path,{method:body?'POST':'GET',headers:{origin,'content-type':'application/json',cookie:'fimo_session='+(tokens[role]??'')},body:body&&JSON.stringify(body)});
}
const tier=(placement,durations)=>({mediaBus:'Bus Uji',spaceIklan:placement,durations});
const data={entries:[tier('Left Body',{'1':'10.50','3':'30.50'}),tier('Right Body',{'1':'21.99'}),
  tier('Full Back Body',{'1':'0'}),tier('Indoor A',{'3':'9007199254740993.50'})],ppnEnabled:true};
async function sqlQuote(space,duration){
  return (await pg.query("SELECT pricing_quote(1,NULL,$1,$2) value",[space,duration])).rows[0].value;
}
before(async()=>{
 await admin.query('CREATE DATABASE '+name);await start();
 for(const role of ['reader','manager','none']){
   await pg.query('INSERT INTO roles VALUES ($1)',[role]);
   if(role!=='none')await pg.query("INSERT INTO role_permissions VALUES($1,'branding.pricing.view')",[role]);
   if(role==='manager')await pg.query("INSERT INTO role_permissions VALUES($1,'branding.pricing.manage')",[role]);
   const [{id}]=(await pg.query("INSERT INTO staff(username,display_name,role) VALUES($1,$1,$1) RETURNING id",[role])).rows;
   if(role==='manager')actor=id;
   tokens[role]=randomBytes(32).toString('hex');
   await pg.query("INSERT INTO staff_sessions VALUES($1,$2,now()+interval '1 hour')",[createHash('sha256').update(tokens[role]).digest('hex'),id]);
 }
});
after(async()=>{await stop();await pg.end();await admin.query('DROP DATABASE IF EXISTS '+name);await admin.end();});

describe('API',()=>{
 it('denies missing identity and grants, reader cannot publish',async()=>{
   assert.equal((await request('unknown')).status,401);assert.equal((await request('none')).status,403);
   assert.equal((await request('reader','versions',data)).status,403);assert.deepEqual(await (await request('reader')).json(),[]);
 });
 it('publishes the first version and attributes the publication',async()=>{
   const r=await request('manager','versions',data);assert.equal(r.status,201);assert.deepEqual(await r.json(),{version:1});
   assert.equal((await pg.query('select actor_id from pricing_publish_audit')).rows[0].actor_id,actor);
 });
 it('normalizes duplicate tuple and rolls back every tier and the audit',async()=>{
   const r=await request('manager','versions',{...data,entries:[...data.entries,tier(' LEFT BODY ',{'1':'120000'})]});
   assert.equal(r.status,409);
   for(const table of ['pricing_versions','pricing_publish_audit'])assert.equal((await pg.query('select count(*)::int n from '+table)).rows[0].n,1);
   assert.equal((await pg.query('select count(*)::int n from pricing_rows')).rows[0].n,5);
 });
 it('validates decimals, duration keys, bounds and locked PPN',async()=>{
   for(const durations of [{'0':'1'},{'1':'-1'},{'1':'1.005'},{'1':123},{'1':'1000000000000000000.00'}]){
     assert.equal((await request('manager','versions',{...data,entries:[tier('X',durations)]})).status,400);
   }
   assert.equal((await request('manager','versions',{...data,ppnPercent:'12'})).status,400);
 });
 it('orders concurrent publications, retains previous Indoor prices and supports PPN off',async()=>{
   const prices=['6.00','7.00'];
   const result=await Promise.all(prices.map(p=>request('manager','versions',{entries:[tier('Indoor A',{'1':p})],ppnEnabled:false})));
   const versions=await Promise.all(result.map(async r=>{assert.equal(r.status,201);return (await r.json()).version;}));
   assert.deepEqual([...versions].sort(),[2,3]);
   for(const [index,version] of versions.entries()){
     const q=await request('reader','quote',{version,space:'Indoor A',duration:1});
     const data=await q.json();assert.equal(data.basePrice,prices[index]);assert.equal(data.ppn,'0');
   }
   assert.equal((await (await request('reader','versions/1')).json()).entries[3].durations[3],'9007199254740993.50');
 });
 it('returns scoped detail, safe sort, quote errors and unknown version',async()=>{
   assert.equal((await request('none','versions/1')).status,403);assert.equal((await request('reader','versions/99')).status,404);
   assert.equal((await request('reader','quote',{version:1,space:'Indoor A',duration:2})).status,400);
   assert.equal((await request('reader','versions/1?sort=d3&dir=desc')).status,200);
 });
});
describe('SQL',()=>{
 it('freezes versions, prevents late tier insertion, and freezes audit',async()=>{
   for(const sql of ["update pricing_versions set ppn_enabled=false","delete from pricing_rows","delete from pricing_publish_audit","insert into pricing_rows(version,media,placement,months,price) values(1,'New','New',2,1)"])
     await assert.rejects(pg.query(sql),{code:'23514'});
 });
 it('computes exact Side Body plus one-month fallback, rounded tax and revenue',async()=>{
   const q=await sqlQuote('Side Body',3);assert.equal(q.basePrice,'96.47');assert.equal(q.ppn,'11');
   assert.equal(q.totalWithPpn,'107.47');assert.equal(q.monthlyRevenue,'32');assert.match(q.pricingNote,/3 ×/);
 });
 it('preserves explicit zero and Back Body alias',async()=>{const q=await sqlQuote('Back Body',1);assert.equal(q.basePrice,'0.00');assert.equal(q.pricingNote,'');});
 it('computes large decimals and half rupiah rounding inside PostgreSQL',async()=>{
   const q=await sqlQuote('Indoor A',3);assert.equal(q.basePrice,'9007199254740993.50');assert.equal(q.monthlyRevenue,'3002399751580331');
   await assert.rejects(pg.query("select pricing_quote(1,'Unknown','Indoor A',3)"),{code:'22023'});
 });
});
describe('Restart',()=>{it('rereads the same quote, versions, and audit after replacing Nest',async()=>{
 const q=await sqlQuote('Side Body',3),pid=child.pid;await stop();await start();assert.notEqual(child.pid,pid);
 assert.deepEqual(await (await request('reader','quote',{version:1,space:'Side Body',duration:3})).json(),q);
 assert.equal((await (await request('reader')).json()).length,3);assert.equal((await pg.query('select count(*)::int n from pricing_publish_audit')).rows[0].n,3);
});});
