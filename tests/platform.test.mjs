import assert from 'node:assert/strict';
import {before,after,it} from 'node:test';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {setTimeout as sleep} from 'node:timers/promises';
import {Pool} from 'pg';

const base=new URL(process.env.TEST_DATABASE_URL);
assert.ok(['localhost','127.0.0.1','[::1]'].includes(base.hostname));
const name='platform_'+randomUUID().replaceAll('-',''),dbUrl=new URL('/'+name,base).href;
const admin=new Pool({connectionString:base.href}),db=new Pool({connectionString:dbUrl});
const api='http://127.0.0.1:3001',web='http://127.0.0.1:14615';
const env={...process.env,WEB_ORIGIN:web,API_INTERNAL_URL:api,DATABASE_URL:dbUrl},children=[],tokens={};
async function start(args,port,url,status){
  const c=spawn(process.execPath,args,{env:{...env,PORT:String(port)},stdio:'inherit'});children.push(c);
  for(let i=0;i<200;i++){
    if(c.exitCode!==null)throw Error('Server exited');
    try{if((await fetch(url)).status===status)return;}catch{}
    await sleep(150);
  }
  throw Error('Server failed to start');
}
async function request(url,user){return fetch(url,{headers:{cookie:'fimo_session='+(tokens[user]??'')}});}
before(async()=>{
  await admin.query('CREATE DATABASE '+name);await start(['dist/api/main.js'],3001,api+'/api/session',401);
  await db.query("INSERT INTO roles VALUES('platform_reader')");
  for(const role of ['superadmin','platform_reader']){
    const [{id}]=(await db.query("INSERT INTO staff(username,display_name,role) VALUES($1,$1,$1) RETURNING id",[role])).rows;
    tokens[role]=randomBytes(32).toString('hex');
    await db.query("INSERT INTO staff_sessions VALUES($1,$2,now()+interval '1 hour')",[createHash('sha256').update(tokens[role]).digest('hex'),id]);
  }
  await db.query("INSERT INTO role_permissions SELECT 'platform_reader',code FROM permissions WHERE code=ANY($1::text[])",[['platform.search.view','agent.use','branding.bus.view','workspace.applications','workspace.app.gps']]);
  await db.query("INSERT INTO buses(no_polisi,operator) VALUES('SYN PLATFORM','Synthetic')");
  await start(['node_modules/next/dist/bin/next','start','web','-H','127.0.0.1','-p','14615'],14615,web+'/icon.svg',200);
});
after(async()=>{
  for(const c of children.reverse()){if(c.exitCode===null && !c.signalCode){const done=once(c,'exit');c.kill();await done;}}
  await db.end();await admin.query('DROP DATABASE IF EXISTS '+name);await admin.end();
});
it('returns live rows only for authorized Agent scopes and keeps audit admin-only',async()=>{
  const all=await (await request(api+'/api/agent','superadmin')).json();
  assert.equal(all.menu.length,9);
  for(const item of all.menu){const response=await request(api+'/api/agent?scope='+item.id,'superadmin');assert.equal(response.status,200);}
  const reader=await (await request(api+'/api/agent?scope=agent_branding_fleet','platform_reader')).json();
  assert.equal(reader.menu.length,1);assert.equal(reader.rows[0].no_polisi,'SYN PLATFORM');
  assert.equal((await request(api+'/api/agent?scope=agent_audit_recent','platform_reader')).status,403);
  assert.equal((await request(api+'/api/agent?scope=agent_claim_summary','platform_reader')).status,403);
});
it('uses effective grants in catalog and global search responses',async()=>{
  const search=await (await request(web+'/api/search?q=SYN','platform_reader')).json();
  assert.equal(search.groups[0].hits[0].title,'SYN PLATFORM');assert.deepEqual(search.spotlight.bookings,[]);
  const allowed=await (await request(web+'/api/search?q=GPS','platform_reader')).json();
  assert.ok(allowed.groups.some(g=>g.key==='workspace'));
  const denied=await (await request(web+'/api/search?q=Ticketing','platform_reader')).json();
  assert.deepEqual(denied.groups,[]);
  const html=await (await request(web+'/workspace/applications','platform_reader')).text();assert.ok(html.includes('GPS App'));assert.ok(!html.includes('Dashboard Ticketing'));
  assert.equal((await request(web+'/photo-stamp-overtime/index.html','platform_reader')).status,403);
});
it('renders all eight platform routes with the synthetic staff session, including embedded overtime',async()=>{
  for(const [route,text] of [['/','Dashboard'],['/home','Halo'],['/notifications','Notifikasi'],['/search?q=SYN','SYN PLATFORM'],
    ['/photo-stamp','Photo Stamp'],['/workspace/applications','Application Hub'],['/workspace/drive','Work Drive'],['/agent?scope=agent_branding_fleet','SYN PLATFORM']]){
    const res=await request(web+route,'superadmin');assert.equal(res.status,200,route);const html=await res.text();assert.ok(html.includes(text),route);assert.ok(!html.includes('id="__next_error__"'),route);
  }
  const app=await request(web+'/photo-stamp-overtime/index.html','superadmin');assert.equal(app.status,200);assert.match(await app.text(),/overtime/i);
});
it('renders light and dark Aurora, mobile navigation and authorized data in Chromium',async()=>{
  const c=spawn('python',['tests/browser/platform_ui.py'],{env:{...env,PLATFORM_ORIGIN:web,PLATFORM_SESSION:tokens.superadmin},stdio:'inherit'});
  const [code]=await once(c,'exit');assert.equal(code,0);
});
it('keeps staff workflows usable on compact screens and preserves payment inputs', async () => {
  const child = spawn('python3', ['tests/browser/staff_ux.py'], {
    env: {...env, PLATFORM_ORIGIN: web, PLATFORM_SESSION: tokens.superadmin},
    stdio: 'inherit',
  });
  const [code] = await once(child, 'exit');
  assert.equal(code, 0);
});
it('completes real login, forced password change, administration and logout on desktop and mobile',async()=>{
  await db.query("UPDATE staff SET password_hash=crypt('SyntheticBrowser123',gen_salt('bf',10)),must_change_password=true WHERE username='superadmin'");
  const c=spawn('python',['tests/browser/auth_ui.py'],{env:{...env,PLATFORM_ORIGIN:web},stdio:'inherit'});
  const [code]=await once(c,'exit');assert.equal(code,0);
});

it('limits calendar dates and keeps branding events within the effective permission set',async()=>{
  tokens.superadmin=randomBytes(32).toString('hex');
  await db.query("INSERT INTO staff_sessions(digest,staff_id,expires_at) SELECT $1,id,now()+interval '1 hour' FROM staff WHERE username='superadmin'",[createHash('sha256').update(tokens.superadmin).digest('hex')]);
  const path=api+'/api/dashboard/calendar?start=2030-01-01&end=2030-02-01';
  await db.query("INSERT INTO booking_groups(reference_no,brand_name,start_date,end_date) VALUES('REF-CALENDAR','Kalender Uji','2030-01-01','2030-01-31')");
  assert.equal((await request(path,'anonymous')).status,401);
  assert.equal((await request(path,'platform_reader')).status,403);
  await db.query("INSERT INTO role_permissions VALUES('platform_reader','platform.dashboard.view')");
  assert.deepEqual(await (await request(path,'platform_reader')).json(),[]);
  const events=await (await request(path,'superadmin')).json();
  assert.deepEqual(events.map(row=>row.day),['2030-01-01','2030-01-31']);
  assert.ok(events.every(row=>row.href==='/branding/bookings?ref=REF-CALENDAR'));
  assert.equal((await request(path.replace('2030-02-01','2031-02-01'),'superadmin')).status,400);
});

const appearanceUrl = api + '/api/preferences/appearance';
const original = {style:'ux2', background:'mist'};
const choice = {style:'classic', background:'plain'};
function saveAppearance(value, origin=web, token=tokens.platform_reader) {
  return fetch(appearanceUrl, {method:'PUT', headers:{
    cookie:'fimo_session='+token, origin, 'content-type':'application/json',
  }, body:JSON.stringify(value)});
}

it('defaults to UX 2 and persists appearance for the same account on another session only', async()=>{
  const read = async role => (await request(appearanceUrl,role)).json();
  assert.deepEqual(await read('platform_reader'),original);
  const session=randomBytes(32).toString('hex');
  tokens.secondDevice=session;
  await db.query("INSERT INTO staff_sessions SELECT $1,id,now()+interval '1 hour' FROM staff WHERE username='platform_reader'",
    [createHash('sha256').update(session).digest('hex')]);
  const result=await saveAppearance(choice);
  assert.equal(result.status,200);
  assert.deepEqual(await result.json(),choice);
  assert.deepEqual(await read('secondDevice'),choice);
  assert.deepEqual(await read('superadmin'),original);
  const audit=await db.query("SELECT 1 FROM auth_audit a JOIN staff s ON a.subject_id=s.id WHERE a.action='appearance.save' AND a.actor_id=s.id AND s.username='platform_reader'");
  assert.equal(audit.rowCount,1);
  assert.equal((await saveAppearance(original)).status,200);
});

it('checks identity, origin and first-login restrictions on appearance preferences',async()=>{
  assert.equal((await request(appearanceUrl,'anonymous')).status,401);
  assert.equal((await saveAppearance(choice,web,'unknown')).status,401);
  assert.equal((await saveAppearance(choice,'https://invalid.example')).status,403);
  await db.query("UPDATE staff SET must_change_password=true WHERE username='platform_reader'");
  try {
    assert.equal((await saveAppearance(choice)).status,428);
    assert.equal((await request(appearanceUrl,'platform_reader')).status,428);
  } finally { await db.query("UPDATE staff SET must_change_password=false WHERE username='platform_reader'"); }
});

it('rejects unknown styles, extra staff selectors and invalid JSON preferences in PostgreSQL',async()=>{
  for(const input of [{...choice,staff_id:randomUUID()},{...choice,style:'other'},{...choice,background:'other'},{}])
    assert.equal((await saveAppearance(input)).status,400);
  await assert.rejects(db.query("UPDATE staff SET ui_theme='{}' WHERE username='platform_reader'"),{code:'23514'});
  assert.deepEqual(await (await request(appearanceUrl,'platform_reader')).json(),original);
});
