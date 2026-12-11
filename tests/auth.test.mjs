import assert from 'node:assert/strict';
import {before,after,it} from 'node:test';
import {Pool} from 'pg';
import {randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
const url=new URL(process.env.TEST_DATABASE_URL);
assert.equal(url.hostname,'127.0.0.1');
const name='auth_'+randomUUID().replaceAll('-',''),admin=new Pool({connectionString:url.href});
const pg=new Pool({connectionString:new URL('/'+name,url).href});
const origin='http://127.0.0.1:13641';let child,token;
if(process.env.TEST_MINIO_ENDPOINT){
 const minio=new URL(process.env.TEST_MINIO_ENDPOINT);assert.equal(minio.hostname,'127.0.0.1');
 process.env.MINIO_ENDPOINT=minio.href;process.env.MINIO_BUCKET='synthetic-auth-'+randomUUID();
}
const post=(path,body,cookie='')=>fetch(origin+'/api/auth/'+path,{method:'POST',redirect:'manual',headers:{origin,'content-type':'application/json',cookie},body:JSON.stringify(body)});
async function start(){
 child=spawn(process.execPath,['dist/api/main.js'],{env:{...process.env,DATABASE_URL:new URL('/'+name,url).href,WEB_ORIGIN:origin,PORT:'13641'},stdio:'inherit'});
 for(let i=0;i<100;i++){try{if((await fetch(origin+'/api/session')).status===401)return;}catch{}await delay(100);}
 throw Error('API startup timed out');
}
before(async()=>{
 await admin.query('CREATE DATABASE '+name);await start();
 const bootstrap=spawn(process.execPath,['scripts/bootstrap-admin.mjs'],{env:{...process.env,DATABASE_URL:new URL('/'+name,url).href},stdio:['pipe','inherit','inherit']});
 bootstrap.stdin.end(JSON.stringify({username:'synthetic',display_name:'Synthetic',password:'Synthetic123'}));
 assert.equal((await once(bootstrap,'exit'))[0],0);
});
after(async()=>{if(child?.exitCode===null){const done=once(child,'exit');child.kill();await done;}await pg.end();await admin.query('DROP DATABASE IF EXISTS '+name);await admin.end();});
it('accepts the matching synthetic bcrypt password and enforces first password change',async()=>{
 const response=await post('login',{username:'synthetic',password:'Synthetic123'});
 assert.equal(response.headers.get('location'),'/change-password?forced=1');
 token=response.headers.get('set-cookie').split(';')[0];
 assert.equal((await fetch(origin+'/api/buses',{headers:{cookie:token}})).status,428);
 const changed=await post('password',{current_password:'Synthetic123',new_password:'Synthetic456',confirm_password:'Synthetic456'},token);
 assert.equal(changed.headers.get('location'),'/home');
 const next=changed.headers.get('set-cookie').split(';')[0];assert.notEqual(next,token);
 assert.equal((await fetch(origin+'/api/session',{headers:{cookie:token}})).status,401);token=next;
 assert.equal((await fetch(origin+'/api/session',{headers:{cookie:token}})).status,200);
});
it('caps concurrent sessions at nine and expires every session within twenty hours',async()=>{
 await Promise.all(Array.from({length:12},()=>post('login',{username:'synthetic',password:'Synthetic456'})));
 const row=(await pg.query("SELECT count(*)::int count,bool_and(expires_at<=created_at+interval '20 hours 1 second') valid FROM staff_sessions")).rows[0];
 assert.equal(row.count,9);assert.equal(row.valid,true);
});
it('rejects wrong passwords and rate limits after ten failures',async()=>{
 for(let i=0;i<10;i++)assert.equal((await post('login',{username:'synthetic',password:'wrong'})).headers.get('location'),'/login?error=invalid');
 assert.equal((await post('login',{username:'synthetic',password:'Synthetic456'})).headers.get('location'),'/login?error=limited');
 assert.equal((await post('signup',{username:'public',password:'Synthetic123'})).status,404);
});
it('limits fifty failures per IP even across distinct usernames',async()=>{
 await pg.query('TRUNCATE login_attempts');
 for(let i=0;i<50;i++)assert.equal((await post('login',{username:'missing_'+i,password:'wrong'})).headers.get('location'),'/login?error=invalid');
 assert.equal((await post('login',{username:'synthetic',password:'Synthetic456'})).headers.get('location'),'/login?error=limited');
 await pg.query("UPDATE login_attempts SET occurred_at=clock_timestamp()-interval '16 minutes'");
 const result=await post('login',{username:'synthetic',password:'Synthetic456'});
 assert.equal(result.headers.get('location'),'/home');token=result.headers.get('set-cookie').split(';')[0];
});
it('rejects cross-origin login and revokes a logged-out session',async()=>{
 const response=await fetch(origin+'/api/auth/login',{method:'POST',headers:{origin:'https://untrusted.invalid','content-type':'application/json'},body:JSON.stringify({username:'synthetic',password:'Synthetic456'})});
 assert.equal(response.status,403);
 assert.equal((await post('logout',{},token)).headers.get('location'),'/login');
 assert.equal((await fetch(origin+'/api/session',{headers:{cookie:token}})).status,401);
});
it('creates read-only custom users and prevents unprivileged account administration',async()=>{
 const login=await post('login',{username:'synthetic',password:'Synthetic456'});token=login.headers.get('set-cookie').split(';')[0];
 const create=await fetch(origin+'/api/admin/users',{method:'POST',headers:{origin,cookie:token,'content-type':'application/json'},body:JSON.stringify({username:'restricted',display_name:'Synthetic restricted',password:'Restricted123'})});
 assert.equal(create.status,200);
 const row=(await pg.query("SELECT s.role,s.must_change_password,(SELECT count(*)::int FROM role_permissions p WHERE p.role=s.role) grants FROM staff s WHERE username='restricted'")).rows[0];
 assert.equal(row.must_change_password,true);assert.equal(row.grants,4);
 const first=await post('login',{username:'restricted',password:'Restricted123'});
 const change=await post('password',{current_password:'Restricted123',new_password:'Restricted456',confirm_password:'Restricted456'},first.headers.get('set-cookie').split(';')[0]);
 const restricted=change.headers.get('set-cookie').split(';')[0];
 assert.equal((await fetch(origin+'/api/admin/users',{headers:{cookie:restricted}})).status,403);
 assert.equal((await fetch(origin+'/api/buses',{headers:{cookie:restricted}})).status,403);
 for(const path of ['/branding/documents','/branding/nota','/spm/findings'])assert.equal((await fetch(origin+'/api'+path,{headers:{cookie:restricted}})).status,200);
 assert.equal((await fetch(origin+'/api/branding/clients',{method:'POST',headers:{origin,cookie:restricted,'content-type':'application/json'},body:JSON.stringify({brand_name:'Synthetic forbidden'})})).status,403);
 await pg.query("UPDATE module_registry SET enabled=false WHERE code='spm'");
 assert.equal((await fetch(origin+'/api/spm/findings',{headers:{cookie:restricted}})).status,403);
 await pg.query("UPDATE module_registry SET enabled=true WHERE code='spm'");

});
const updateUser=(id,body)=>fetch(origin+'/api/admin/users/'+id,{method:'POST',headers:{origin,cookie:token,'content-type':'application/json'},body:JSON.stringify(body)});
it('updates permissions immediately, preserves profile status, and records the target in audit',async()=>{
 const {id}=(await pg.query("SELECT id FROM staff WHERE username='restricted'")).rows[0];
 assert.equal((await updateUser(id,{action:'access','permission_branding.bus.view':'on'})).status,200);
 const login=await post('login',{username:'restricted',password:'Restricted456'}),cookie=login.headers.get('set-cookie').split(';')[0];
 assert.equal((await fetch(origin+'/api/buses',{headers:{cookie}})).status,200);
 assert.equal((await updateUser(id,{action:'profile',display_name:'Renamed synthetic',jabatan:'Synthetic role'})).status,200);
 assert.equal((await pg.query('SELECT active FROM staff WHERE id=$1',[id])).rows[0].active,true);
 assert.equal((await updateUser(id,{action:'access'})).status,200);
 assert.equal((await fetch(origin+'/api/buses',{headers:{cookie}})).status,403);
 assert.equal((await pg.query("SELECT count(*)::int n FROM auth_audit WHERE subject_id=$1 AND action='user.access'",[id])).rows[0].n,2);
});
it('resetting credentials revokes all sessions and forces password change',async()=>{
 const {id}=(await pg.query("SELECT id FROM staff WHERE username='restricted'")).rows[0];
 assert.equal((await updateUser(id,{action:'reset',password:'ResetSynthetic123'})).status,200);
 assert.equal((await pg.query('SELECT count(*)::int n FROM staff_sessions WHERE staff_id=$1',[id])).rows[0].n,0);
 assert.equal((await post('login',{username:'restricted',password:'ResetSynthetic123'})).headers.get('location'),'/change-password?forced=1');
});
it('deletes unused accounts while retaining authentication audit and prevents self deletion',async()=>{
 const {id}=(await pg.query("SELECT id FROM staff WHERE username='restricted'")).rows[0];
 assert.equal((await updateUser(id,{action:'delete'})).status,200);
 assert.equal((await pg.query('SELECT count(*)::int n FROM staff WHERE id=$1',[id])).rows[0].n,0);
 assert.equal((await pg.query("SELECT count(*)::int n FROM auth_audit WHERE subject_id=$1 AND action='user.delete'",[id])).rows[0].n,1);
 const self=(await pg.query("SELECT id FROM staff WHERE username='synthetic'")).rows[0].id;
 assert.equal((await updateUser(self,{action:'delete'})).status,400);
 await assert.rejects(pg.query('DELETE FROM staff WHERE id=$1',[self]),e=>e.code==='23514');
});
it('applies account restrictions and disabled modules to existing sessions including superadmin',async()=>{
 const {id}=(await pg.query("SELECT id FROM staff WHERE username='synthetic'")).rows[0];
 await pg.query("INSERT INTO staff_permission_limits VALUES($1,'branding.bus.view')",[id]);
 assert.equal((await fetch(origin+'/api/buses',{headers:{cookie:token}})).status,403);
 await pg.query('DELETE FROM staff_permission_limits WHERE staff_id=$1',[id]);
 await pg.query("UPDATE module_registry SET enabled=false WHERE code='branding'");
 assert.equal((await fetch(origin+'/api/buses',{headers:{cookie:token}})).status,403);
 const session=await (await fetch(origin+'/api/session',{headers:{cookie:token}})).json();
 assert.ok(!session.permissions.some(p=>p.startsWith('branding.')));
 await pg.query("UPDATE module_registry SET enabled=true WHERE code='branding'");
 assert.equal((await fetch(origin+'/api/buses',{headers:{cookie:token}})).status,200);
});
it('retains sessions, bcrypt credentials and permission settings across an API restart',async()=>{
 const before=(await pg.query('SELECT count(*)::int n FROM auth_audit')).rows[0].n;
 const stopped=once(child,'exit');child.kill();await stopped;await start();
 assert.equal((await fetch(origin+'/api/session',{headers:{cookie:token}})).status,200);
 assert.equal((await post('login',{username:'synthetic',password:'Synthetic456'})).headers.get('location'),'/home');
 assert.equal((await pg.query('SELECT count(*)::int n FROM auth_audit')).rows[0].n,before+1);
});
it('validates admin signature uploads and preserves stored signature bytes after removal', {skip:!process.env.TEST_MINIO_ENDPOINT},async()=>{
 const {id}=(await pg.query("SELECT id FROM staff WHERE username='synthetic'")).rows[0];
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/d2kAAAAASUVORK5CYII=','base64');
 const send=bytes=>{const f=new FormData();f.set('action','signature');f.set('file',new Blob([bytes],{type:'image/png'}),'synthetic.png');return fetch(origin+'/api/admin/users/'+id,{method:'POST',headers:{origin,cookie:token},body:f,redirect:'manual'});};
 assert.equal((await send(Buffer.from('not png'))).status,303);
 assert.equal((await pg.query('SELECT signature_object FROM staff WHERE id=$1',[id])).rows[0].signature_object,null);
 assert.equal((await send(png)).status,303);
 const object=(await pg.query('SELECT signature_object FROM staff WHERE id=$1',[id])).rows[0].signature_object;assert.ok(object);
 const image=await fetch(origin+'/api/admin/users/'+id+'/signature',{headers:{cookie:token}});
 assert.equal(image.status,200);assert.deepEqual(Buffer.from(await image.arrayBuffer()),png);
 assert.equal((await updateUser(id,{action:'sign-toggle',can_sign:'false'})).status,200);
 assert.equal((await pg.query('SELECT can_sign FROM staff WHERE id=$1',[id])).rows[0].can_sign,false);
 assert.equal((await updateUser(id,{action:'signature-remove'})).status,200);
 assert.equal((await fetch(origin+'/api/admin/users/'+id+'/signature',{headers:{cookie:token}})).status,404);
 assert.equal((await pg.query("SELECT state FROM file_objects WHERE id=$1",[object])).rows[0].state,'READY');
});
it('refuses bootstrapping a second active superadmin',async()=>{
 const bootstrap=spawn(process.execPath,['scripts/bootstrap-admin.mjs'],{env:{...process.env,DATABASE_URL:new URL('/'+name,url).href},stdio:['pipe','ignore','ignore']});
 bootstrap.stdin.end(JSON.stringify({username:'second_root',display_name:'Synthetic second',password:'Synthetic123'}));
 assert.equal((await once(bootstrap,'exit'))[0],1);
 assert.equal((await pg.query("SELECT count(*)::int n FROM staff WHERE role='superadmin' AND active")).rows[0].n,1);
});

it('seeds approved read defaults for custom and grants current and future permissions to superadmin',async()=>{
 const rows=await pg.query("SELECT permission FROM role_permissions WHERE role='custom' ORDER BY permission");
 assert.deepEqual(rows.rows.map(r=>r.permission),['branding.documents.view','photo_stamp.view','platform.home.view','spm.view']);
 const missing=await pg.query("SELECT code FROM permissions EXCEPT SELECT permission FROM role_permissions WHERE role='superadmin'");
 assert.equal(missing.rowCount,0);
 await pg.query("INSERT INTO permissions VALUES('synthetic.future','branding')");
 assert.equal((await pg.query("SELECT FROM role_permissions WHERE role='superadmin' AND permission='synthetic.future'")).rowCount,1);
});
it('records module toggles from the settings API and direct SQL',async()=>{
 const cookie=(await post('login',{username:'synthetic',password:'Synthetic456'})).headers.get('set-cookie')?.split(';')[0];
 assert.ok(cookie);
 const url=origin+'/api/admin/modules/spm';
 const res=await fetch(url,{method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify({enabled:'false'})});
 assert.equal(res.status,200);
 const history=await pg.query("SELECT staff_id,db_actor,previous_enabled,enabled FROM module_state_history WHERE module='spm' ORDER BY id DESC LIMIT 1");
 assert.ok(history.rows[0].staff_id);assert.equal(history.rows[0].enabled,false);
 await pg.query("UPDATE module_registry SET enabled=true WHERE code='spm'");
 const latest=await pg.query("SELECT * FROM module_state_history WHERE module='spm' ORDER BY id DESC LIMIT 1");
 assert.equal(latest.rows[0].staff_id,null);assert.equal(latest.rows[0].previous_enabled,false);
});
