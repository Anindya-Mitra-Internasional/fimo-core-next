import assert from 'node:assert/strict';
import {Pool} from 'pg';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createServer} from 'node:net';
import {setTimeout as delay} from 'node:timers/promises';
const base=new URL(process.env.TEST_DATABASE_URL);
assert.equal(base.hostname,'127.0.0.1');
const name='popup_'+randomUUID().replaceAll('-','');
const dbURL=new URL('/'+name,base).href,admin=new Pool({connectionString:base.href}),db=new Pool({connectionString:dbURL});
const origin='http://127.0.0.1:14631',api='http://127.0.0.1:3001';
const env={...process.env,DATABASE_URL:dbURL,POPUP_DATABASE_URL:dbURL,WEB_ORIGIN:origin,API_INTERNAL_URL:api,NEXT_TELEMETRY_DISABLED:'1'};
const children=[];let created=false;
async function start(args,url){
 const child=spawn(process.execPath,args,{env,stdio:['ignore','ignore','inherit']});children.push(child);
 for(let i=0;i<150;i++){if(child.exitCode!==null)throw Error('Server exited');try{await fetch(url);return;}catch{}await delay(100);}
 throw Error('Server startup timed out');
}
try{
 for(const port of [3001,14631]){const server=createServer();server.listen(port,'127.0.0.1');await once(server,'listening');await new Promise(r=>server.close(r));}
 await admin.query('CREATE DATABASE '+name);created=true;
 await start(['dist/api/main.js'],api+'/api/session');
 const people={};
 for(const role of ['superadmin','custom']){
  const token=randomBytes(32).toString('hex');
  const {rows:[staff]}=await db.query("INSERT INTO staff(username,display_name,role,password_hash) VALUES($1,$2,$3,crypt('SyntheticPopup123',gen_salt('bf',10))) RETURNING id",['popup_'+role,'Synthetic '+role,role]);
  await db.query("INSERT INTO staff_sessions(digest,staff_id,expires_at) VALUES($1,$2,now()+interval '1 hour')",[createHash('sha256').update(token).digest('hex'),staff.id]);
  people[role]={id:staff.id,token};
 }
 const {rows:[bus]}=await db.query("INSERT INTO buses(no_polisi) VALUES('AB SYNTHETIC POPUP') RETURNING id");
 env.POPUP_FIXTURES=JSON.stringify({...people,bus:bus.id});
 env.WEB_ORIGIN='http://localhost:3000'; // Simulate a stale web setting. Nest still requires the exact browser Origin.
 await start(['node_modules/next/dist/bin/next','start','web','-H','127.0.0.1','-p','14631'],origin+'/login');
 env.WEB_ORIGIN=origin;
 const test=spawn('python3',['tests/browser/popup.py'],{env,stdio:'inherit'});children.push(test);
 assert.equal((await once(test,'exit'))[0],0);
}finally{
 for(const child of children.reverse())if(child.exitCode===null){const stopped=once(child,'exit');child.kill();await stopped;}
 await db.end();if(created)await admin.query('DROP DATABASE '+name);await admin.end();
}
