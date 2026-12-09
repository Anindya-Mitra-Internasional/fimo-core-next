import assert from 'node:assert/strict';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { once } from 'node:events';
import { after, before, describe, it } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { Pool } from 'pg';

const adminUrl=new URL(process.env.TEST_DATABASE_URL);
assert.ok(['127.0.0.1','localhost','[::1]'].includes(adminUrl.hostname),'local PostgreSQL required');
const admin=new Pool({connectionString:adminUrl.href});
const name='bus_test_'+randomUUID().replaceAll('-','');
const url=new URL('/'+name,adminUrl);
const port=Number(process.env.TEST_API_PORT || 13471);
const origin='http://127.0.0.1:'+port;
let pg,server,log='',created,booking,oldBus,newBus;
const session={};
async function start() {
  server=spawn(process.execPath,['dist/api/main.js'],{
    env:{...process.env,DATABASE_URL:url.href,WEB_ORIGIN:origin,PORT:String(port)},stdio:['ignore','pipe','pipe'],
  });
  server.stdout.on('data',d=>log+=d);
  server.stderr.on('data',d=>log+=d);
  for (let i=0;i<120;i++) {
    if (server.exitCode!==null) throw Error(log);
    try { if((await fetch(origin+'/api/buses')).status===401) return; } catch {}
    await delay(100);
  }
  throw Error('API did not start: '+log);
}
async function stop() {
  if (!server || server.exitCode!==null || server.signalCode) return;
  const exited=once(server,'exit');
  server.kill('SIGTERM');
  await exited;
}
function api(role,method='GET',path='',body,override={}) {
  return fetch(origin+'/api/buses'+path,{method,headers:{
    'content-type':'application/json',cookie:'fimo_session='+(session[role]??''),origin,...override,
  },body:body && JSON.stringify(body)});
}
async function row(sql,params=[]) { return (await pg.query(sql,params)).rows[0]; }
async function seedStaff(role,perms) {
  if (role!=='superadmin') await pg.query('INSERT INTO roles VALUES($1)',[role]);
  for (const perm of perms) await pg.query('INSERT INTO role_permissions VALUES ($1,$2)',[role,perm]);
  const actor=await row("INSERT INTO staff(username,display_name,role) VALUES($1,$1,$1) RETURNING id",[role]);
  session[role]=randomBytes(32).toString('hex');
  const digest=createHash('sha256').update(session[role]).digest('hex');
  await pg.query("INSERT INTO staff_sessions VALUES ($1,$2,now()+interval '1 hour')",[digest,actor.id]);
}

before(async()=>{
  await admin.query('CREATE DATABASE '+name);
  pg=new Pool({connectionString:url.href});
  // Upgrade a real pre-operator booking whose master was renamed before migration.
  await pg.query(await readFile('db/migrations/0001_bus.sql','utf8'));
  await pg.query("CREATE TABLE schema_migrations (version text PRIMARY KEY)");
  await pg.query("INSERT INTO schema_migrations VALUES ('0001_bus')");
  await pg.query("INSERT INTO buses(no_polisi,operator) VALUES ('SYN LEGACY','Sebelum')");
  await pg.query("INSERT INTO booking_bus_identity(booking_id,bus_id) SELECT gen_random_uuid(),id FROM buses");
  await pg.query("UPDATE buses SET operator='Sesudah' WHERE no_polisi='SYN LEGACY'");
  await start();
  await seedStaff('none',[]);
  await seedStaff('reader',['branding.bus.view']);
  await seedStaff('manager',['branding.bus.view','branding.bus.manage']);
});
after(async()=>{
  await stop(); await pg?.end();
  await admin.query('DROP DATABASE IF EXISTS '+name);
  await admin.end();
});

describe('SQL live',()=>{
  it('registers both permissions and grants both by default only to superadmin',async()=>{
    assert.deepEqual((await pg.query("SELECT permission FROM role_permissions WHERE role='superadmin' AND permission LIKE 'branding.bus.%' ORDER BY permission")).rows.map(r=>r.permission),['branding.bus.manage','branding.bus.view']);
    assert.equal((await row("SELECT count(*)::int n FROM permissions WHERE code LIKE 'branding.bus.%'")).n,2);
    assert.equal((await row("SELECT count(*)::int n FROM schema_migrations WHERE version IN ('0001_bus','0002_booking_operator')")).n,2);
  });
  it('keeps an unproven historical operator NULL across a migration',async()=>{
    const saved=await row("SELECT b.operator,s.bus_operator_snapshot FROM buses b JOIN booking_bus_identity s ON s.bus_id=b.id WHERE b.no_polisi='SYN LEGACY'");
    assert.deepEqual(saved,{operator:'Sesudah',bus_operator_snapshot:null});
  });
  it('freezes all six master attributes and capture time; unknown operator stays NULL',async()=>{
    oldBus=(await row("INSERT INTO buses(no_polisi,fleet_no,hull_no,route,bus_type,operator) VALUES ('AB HIST','F1','H1','R1','T1',NULL) RETURNING id")).id;
    newBus=(await row("INSERT INTO buses(no_polisi,operator) VALUES ('AB NEW','Vendor Outsourcing SDM') RETURNING id")).id;
    booking=randomUUID();
    const captured=await row('INSERT INTO booking_bus_identity(booking_id,bus_id) VALUES ($1,$2) RETURNING *',[booking,oldBus]);
    assert.deepEqual([captured.bus_no_polisi_snapshot,captured.bus_fleet_no_snapshot,captured.bus_hull_no_snapshot,captured.bus_route_snapshot,captured.bus_type_snapshot,captured.bus_operator_snapshot],['AB HIST','F1','H1','R1','T1',null]);
    await pg.query("UPDATE buses SET operator='Operator Baru',no_polisi='AB RENAMED' WHERE id=$1",[oldBus]);
    assert.deepEqual(await row('SELECT * FROM booking_bus_identity WHERE booking_id=$1',[booking]),captured);
  });
  it('rejects direct edits to frozen operator and timestamp',async()=>{
    for (const change of ["bus_operator_snapshot='edited'","snapshot_at=clock_timestamp()"])
      await assert.rejects(pg.query('UPDATE booking_bus_identity SET '+change+' WHERE booking_id=$1',[booking]),{code:'23514'});
  });
  it('recaptures on reassignment, retains the previous bus and protects usage history',async()=>{
    const before=await row('SELECT snapshot_at FROM booking_bus_identity WHERE booking_id=$1',[booking]);
    const after=await row('UPDATE booking_bus_identity SET bus_id=$1 WHERE booking_id=$2 RETURNING *',[newBus,booking]);
    assert.equal(after.bus_operator_snapshot,'Vendor Outsourcing SDM');
    assert.ok(after.snapshot_at >= before.snapshot_at);
    assert.equal((await row('SELECT count(*)::int n FROM bus_usage WHERE source_id=$1',[booking])).n,2);
    await assert.rejects(pg.query('DELETE FROM bus_usage WHERE bus_id=$1',[oldBus]),{code:'23514'});
    await assert.rejects(pg.query('DELETE FROM buses WHERE id=$1',[oldBus]),{code:'23503'});
  });
});

describe('API live',()=>{
  it('rejects anonymous and unissued identity, denies a session without grants',async()=>{
    assert.equal((await api('anon')).status,401);
    assert.equal((await api('anon','GET','',undefined,{'x-user-id':'superadmin'})).status,401);
    assert.equal((await api('none')).status,403);
  });
  it('applies an account restriction to Bus search and the navigation context',async()=>{
    const reader=await row("SELECT id FROM staff WHERE username='reader'");
    await pg.query("INSERT INTO staff_permission_limits VALUES ($1,'branding.bus.view')",[reader.id]);
    try {
      for (const path of ['?q=SYN','/context']) assert.equal((await api('reader','GET',path)).status,403);
      assert.equal((await api('manager','GET','?q=SYN')).status,200);
    } finally {
      await pg.query('DELETE FROM staff_permission_limits WHERE staff_id=$1',[reader.id]);
    }
  });
  it('reader can search and read but cannot create, edit or delete',async()=>{
    assert.equal((await api('reader')).status,200);
    assert.equal((await api('reader','GET','/'+oldBus)).status,200);
    for(const [method,path] of [['POST',''],['PATCH','/'+oldBus],['DELETE','/'+oldBus]])
      assert.equal((await api('reader',method,path,{no_polisi:'DENIED'})).status,403);
    assert.equal((await row('SELECT count(*)::int n FROM bus_audit')).n,0);
  });
  it('creates with plate only, normalizes, rejects duplicate and invalid data',async()=>{
    const response=await api('manager','POST','',{no_polisi:'  ab 101 zz '});
    assert.equal(response.status,201);
    created=await response.json();
    assert.equal(created.no_polisi,'AB 101 ZZ');
    for(const key of ['operator','bus_type','fleet_no']) assert.equal(created[key],null);
    assert.equal((await api('manager','POST','',{no_polisi:'ab 101 zz'})).status,409);
    assert.equal((await api('manager','POST','',{no_polisi:' '})).status,400);
    assert.equal((await api('manager','PATCH','/'+created.id,{})).status,400);
  });
  it('partial edits preserve fields; search covers operator, color, hull and plate',async()=>{
    await api('manager','PATCH','/'+created.id,{fleet_no:'Fleet01',hull_no:'Hull02',operator:'Operator Demo'});
    const res=await api('manager','PATCH','/'+created.id,{color:'Merah'});
    const data=await res.json();
    assert.equal(data.fleet_no,'Fleet01'); assert.equal(data.hull_no,'Hull02'); assert.equal(data.operator,'Operator Demo');
    for(const q of ['operator demo','merah','hull02','ab 101'])
      assert.equal((await (await api('reader','GET','?q='+encodeURIComponent(q))).json())[0].id,created.id);
  });
  it('rejects cross-origin writes, returns 404 for missing records',async()=>{
    assert.equal((await api('manager','DELETE','/'+created.id,undefined,{origin:'https://other.invalid'})).status,403);
    assert.equal((await api('manager','DELETE','/'+randomUUID())).status,404);
  });
  it('returns 409 for assigned, previously assigned, photo, finding and other usage',async()=>{
    for (const bus of [oldBus,newBus]) assert.equal((await api('manager','DELETE','/'+bus)).status,409);
    for (const source of ['photo','finding','report']) {
      const bus=await (await api('manager','POST','',{no_polisi:'SYN '+source})).json();
      await pg.query('INSERT INTO bus_usage VALUES ($1,$2,$3)',[bus.id,source,randomUUID()]);
      assert.equal((await api('manager','DELETE','/'+bus.id)).status,409);
    }
  });
  it('deletes unused bus and retains create, edits and delete audit with actual actor',async()=>{
    assert.equal((await api('manager','DELETE','/'+created.id)).status,204);
    assert.equal((await api('reader','GET','/'+created.id)).status,404);
    const events=await pg.query('SELECT a.action,s.username FROM bus_audit a JOIN staff s ON s.id=a.actor_id WHERE bus_id=$1 ORDER BY a.id',[created.id]);
    assert.deepEqual(events.rows.map(r=>r.action),['create','update','update','delete']);
    assert.ok(events.rows.every(r=>r.username==='manager'));
  });
  it('rolls back the master change when the audit write fails',async()=>{
    await pg.query("ALTER TABLE bus_audit ADD CHECK(changes->>'no_polisi' IS DISTINCT FROM 'ROLLBACK')");
    assert.equal((await api('manager','POST','',{no_polisi:'ROLLBACK'})).status,500);
    assert.equal((await row("SELECT count(*)::int n FROM buses WHERE no_polisi='ROLLBACK'")).n,0);
  });
});

describe('Restart',()=>{
  it('restarts Nest, rereads master, frozen identity, usage, audit and migration ledger',async()=>{
    const snapshot=await row('SELECT * FROM booking_bus_identity WHERE booking_id=$1',[booking]);
    const audit=await row('SELECT count(*)::int n FROM bus_audit');
    const pid=server.pid;
    await stop(); await start(); assert.notEqual(server.pid,pid);
    assert.equal((await (await api('reader','GET','/'+oldBus)).json()).no_polisi,'AB RENAMED');
    assert.deepEqual(await row('SELECT * FROM booking_bus_identity WHERE booking_id=$1',[booking]),snapshot);
    assert.equal((await api('manager','DELETE','/'+oldBus)).status,409);
    assert.deepEqual(await row('SELECT count(*)::int n FROM bus_audit'),audit);
    assert.equal((await row("SELECT count(*)::int n FROM schema_migrations WHERE version IN ('0001_bus','0002_booking_operator')")).n,2);
    console.log('restart',pid,'->',server.pid,'master',oldBus,'booking',booking,'audit rows',audit.n);
  });
});
