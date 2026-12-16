import assert from 'node:assert/strict';
import {after,before,it} from 'node:test';
import {createHash,generateKeyPairSync,randomUUID} from 'node:crypto';
import {Pool} from 'pg';
import {parseTab} from '../dist/api/operasional/parser.js';
import sheets from '../dist/api/operasional/sheets.js';

const months='Jan Feb Mar Apr Mei Jun Jul Agu Sep Okt Nov Des'.split(' ');
const row=(label,v)=>[label,...months.map(()=>v)];
const cases=[
  ['Load Factor','52,0%',52],['Ritase','1.234',1234],['Head Way','0:13',13],
  ['Kec Rata2','21,8',21.8],['RTT',85,85],['Km Tempuh','3.121,5',3121.5],
  ['Jml Penumpang',8502,8502],['Pendapatan',391,391],
];
function fixture(){
  return new Map(cases.map(([tab,v])=>[tab,{range:"'"+tab+"'!A1:M5",majorDimension:'ROWS',
    values:[['Tahun 2025'],...(tab==='Pendapatan'?
      [['Tipe Pembayaran','Ukuran',...months],['Kartu',...row('Jumlah transaksi',v)],['Kartu',...row('Nominal',987654321)]]:
      [['Trayek',...months],row('1A',v)])]}]));
}
for(const [tab,,expected] of cases)it('reads synthetic values.get for '+tab,()=>{
  const {points,warnings}=parseTab(tab,fixture().get(tab));
  assert.equal(points.length,12);
  assert.equal(points[0].value,expected);
  assert.equal(points[11].periode,'2025-12-01');
  assert.deepEqual(warnings,[]);
});
it('accepts adjacent year groups, reports blank/error cells and preserves explicit zero',()=>{
  const {points,warnings}=parseTab('RTT',{values:[['','2024',...Array(11).fill(''),'2025'],
    ['Trayek',...months,...months],['2B','',0,'#N/A',...Array(21).fill('1:20')]]});
  assert.equal(points[0].value,0);
  assert.equal(points.at(-1).value,80);
  assert.equal(points.at(-1).periode,'2025-12-01');
  assert.equal(warnings.length,2);
});
it('rejects ambiguous payments and changed month headings',()=>{
  assert.throws(()=>parseTab('Pendapatan',{values:[['2025'],['Tipe Pembayaran',...months],row('Kartu',987654321)]}));
  assert.throws(()=>parseTab('Ritase',{values:[['2025'],['Trayek','Jan','Mar'],['A',2,3]]}));
});
it('reads yearly blocks and ignores the nominal section even when cells are plain integers',()=>{
  const data={values:[['Jumlah transaksi 2024'],['Pembayaran',...months],row('QRIS',70),
    ['Nominal 2024'],['Pembayaran',...months],row('QRIS',987654321),
    ['Jumlah transaksi 2025'],['Pembayaran',...months],row('QRIS',81)]};
  const {points}=parseTab('Pendapatan',data);
  assert.equal(points.length,24);
  assert.equal(points[12].value,81);
  assert.ok(points.every(p=>p.value<100));
  data.values.push(['2026'],['Pembayaran','Bulan berubah']);
  assert.throws(()=>parseTab('Pendapatan',data));
});
it('uses exactly eight allowed ranges and a read-only scope with mocked HTTP',async t=>{
  const key=generateKeyPairSync('rsa',{modulusLength:2048}).privateKey.export({format:'pem',type:'pkcs8'});
  process.env.GOOGLE_SERVICE_ACCOUNT_JSON=JSON.stringify({client_email:'mock@example.invalid',private_key:key});
  process.env.OPERASIONAL_SPREADSHEET_ID='synthetic';
  const seen=[];
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    if(url==='https://oauth2.googleapis.com/token'){
      const payload=JSON.parse(Buffer.from(options.body.get('assertion').split('.')[1],'base64url'));
      assert.equal(payload.scope,'https://www.googleapis.com/auth/spreadsheets.readonly');
      return Response.json({access_token:'mock'});
    }
    const path=decodeURIComponent(new URL(url).pathname);
    if(path==='/v4/spreadsheets/synthetic')return Response.json({
      properties:{title:'Ringkasan Sintetis Th. 2025'},
      sheets:cases.map(([tab],i)=>({properties:{title:(i+1)+'. '+tab}}))});
    const actual=path.match(/^\/v4\/spreadsheets\/synthetic\/values\/'([^']+)'$/)[1];
    const tab=actual.replace(/^\d+\. /,'');
    seen.push(actual);
    return Response.json(fixture().get(tab));
  });
  assert.equal((await sheets.readSheets()).size,8);
  assert.deepEqual(seen,cases.map(([tab],i)=>(i+1)+'. '+tab));
});

const url=new URL(process.env.TEST_DATABASE_URL);
assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname));
const admin=new Pool({connectionString:url.href});
const dbName='ops_'+randomUUID().replaceAll('-','');
process.env.DATABASE_URL=new URL('/'+dbName,url).href;
let db,app,origin,source;
const cookies={};
before(async()=>{
  await admin.query('CREATE DATABASE '+dbName);
  const {pool,migrate}=await import('../dist/api/db.js');
  db=pool;
  await migrate();
  const {OperationalController}=await import('../dist/api/operasional/controller.js');
  const {Module}=await import('@nestjs/common');
  const {NestFactory}=await import('@nestjs/core');
  class TestModule{}
  Module({controllers:[OperationalController]})(TestModule);
  app=await NestFactory.create(TestModule,{logger:false});
  await app.listen(0,'127.0.0.1');
  origin=process.env.WEB_ORIGIN=await app.getUrl();
  for(const role of ['superadmin','custom']){
    const token=randomUUID();
    const {rows:[user]}=await db.query('INSERT INTO staff(username,display_name,role) VALUES($1,$1,$1) RETURNING id',[role]);
    await db.query("INSERT INTO staff_sessions VALUES($1,$2,now()+interval '1 hour')",[createHash('sha256').update(token).digest('hex'),user.id]);
    cookies[role]='fimo_session='+token;
  }
});
after(async()=>{
  await app?.close();await db?.end();
  await admin.query('DROP DATABASE IF EXISTS '+dbName);
  await admin.end();
});
const call=(method='GET',role='superadmin')=>fetch(origin+'/operasional'+(method==='POST'?'/refresh':''),{
  headers:{cookie:cookies[role]??'',origin},method,
});
it('checks session, distinct permissions and module status for both routes',async()=>{
  for(const method of ['GET','POST']){
    assert.equal((await call(method,'anon')).status,401);
    assert.equal((await call(method,'custom')).status,403);
  }
  await db.query("INSERT INTO role_permissions VALUES('custom','operasional.view')");
  assert.equal((await call('GET','custom')).status,200);
  assert.equal((await call('POST','custom')).status,403);
  await db.query("UPDATE module_registry SET enabled=false WHERE code='operasional'");
  for(const method of ['GET','POST'])assert.equal((await call(method)).status,403);
  await db.query("UPDATE module_registry SET enabled=true WHERE code='operasional'");
});
it('upserts once, preserves previous values on warnings and rolls back malformed tabs',async t=>{
  source=fixture();
  t.mock.method(sheets,'readSheets',async()=>source);
  const update=async()=> (await call('POST')).json();
  const data=async()=> (await call()).json();
  for(let i=0;i<2;i++)assert.deepEqual(await update(),{status:'success',written:96,warningCount:0});
  const first=await data();
  assert.equal(first.periode,'2025-12');
  assert.equal(first.facts.length,84);
  assert.equal(first.payments.length,12);
  assert.ok(first.payments.every(p=>p.value===391));
  source.get('RTT').values[2][1]='';
  source.get('RTT').values[2][2]=100;
  assert.equal((await update()).status,'warning');
  const result=await data();
  const rtt=m=>result.facts.find(p=>p.metric==='rtt_menit'&&p.month===m).value;
  assert.equal(rtt('2025-01'),85);
  assert.equal(rtt('2025-02'),100);
  source.get('RTT').values[2][2]=900;
  source.delete('Pendapatan');
  assert.equal((await update()).status,'failed');
  const end=await data();
  assert.equal(end.last.status,'failed');
  assert.deepEqual(end.facts,result.facts);
  const log=await db.query('SELECT * FROM operasional_refresh_log');
  assert.doesNotMatch(JSON.stringify([end,log.rows]),/987654321/);
});

it('reads paired Penumpang|Nominal columns and never the nominal values',()=>{
  const head=['No','Jenis Transaksi'],sub=['',''],vals=['1','QRIS UMUM'];
  for(const m of months){head.push(m.toUpperCase(),'');sub.push('Penumpang','Nominal');vals.push('1.234','987654321');}
  const {points}=parseTab('Pendapatan',{values:[head,sub,vals]},'2026');
  assert.equal(points.length,12);
  assert.ok(points.every(p=>p.value===1234&&p.periode.startsWith('2026-')));
});
it('skips a duplicated month header column and stops at the next block',()=>{
  const head=['No','Jalur',...months.slice(0,7),'Jul',...months.slice(7)];
  const data={values:[head,['1','1A',...Array(13).fill('50,0%')],['1','1A',...Array(13).fill('99,0%')]]};
  const {points}=parseTab('Load Factor',data,'2026');
  assert.equal(points.length,12);
  assert.ok(points.every(p=>p.value===50));
});
