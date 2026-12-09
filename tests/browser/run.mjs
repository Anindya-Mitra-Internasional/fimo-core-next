import assert from 'node:assert/strict';
import { createHash,randomBytes,randomUUID } from 'node:crypto';
import { execFileSync,spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { mkdir,mkdtemp,readFile,writeFile,symlink,rm } from 'node:fs/promises';
import { dirname,join,resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { setTimeout as delay } from 'node:timers/promises';
import { Pool } from 'pg';

const pin='a07373c52568aa878d426fcf0f459cf0860e7a18';
const authOnly=process.argv.includes('--auth-only');
const stable=process.env.FIMO_STABLE_DIR;
assert.ok(stable,'FIMO_STABLE_DIR is required');
const adminUrl=new URL(process.env.TEST_DATABASE_URL);
assert.ok(['127.0.0.1','localhost','[::1]'].includes(adminUrl.hostname));
const admin=new Pool({connectionString:adminUrl.href});
const name='bus_browser_'+randomUUID().replaceAll('-','');
const url=new URL('/'+name,adminUrl);
const folder=await mkdtemp(join(tmpdir(),'bus-reference-'));
const evidence=process.env.EVIDENCE_DIR || await mkdtemp(join(tmpdir(),'bus-browser-evidence-'));
const origin='http://127.0.0.1:14131', reference='http://127.0.0.1:14132';
const env={...process.env,DATABASE_URL:url.href,WEB_ORIGIN:origin,STABLE_ORIGIN:reference,
  NEXT_TELEMETRY_DISABLED:'1',API_INTERNAL_URL:'http://127.0.0.1:3001',
  FIXTURE_ROWS:join(folder,'fixtures.json'),EVIDENCE_DIR:evidence};
if(process.env.TEST_MINIO_ENDPOINT){const m=new URL(process.env.TEST_MINIO_ENDPOINT);assert.ok(['localhost','127.0.0.1','[::1]'].includes(m.hostname));env.MINIO_ENDPOINT=m.href;env.MINIO_BUCKET='synthetic-'+randomUUID();}
const children=[];
async function serve(exe,args,address,status,extra={}) {
  const child=spawn(exe,args,{env:{...env,...extra},stdio:['ignore','inherit','inherit']});
  children.push(child);
  for(let i=0;i<160;i++) {
    if(child.exitCode!==null) throw Error(exe+' exited '+child.exitCode);
    try{if((await fetch(address)).status===status) return;}catch{}
    await delay(150);
  }
  throw Error('Startup timed out: '+address);
}
async function put(file,contents) {
  const path=join(folder,file);
  await mkdir(dirname(path),{recursive:true});
  await writeFile(path,contents);
}
async function prepareReference() {
  const components='ThemeToggle GlobalSearch MobileNav NavLinks AccountMenu AppFooter BottomNav AgentFab Splash NavProgress NotificationCenter Logo ToastStack PwaRegister ConfirmDelete'.split(' ');
  const files=['app/(app)/claim/layout.tsx',...['new','master','verify','kanban','reports','list'].map(n=>'app/(app)/claim/'+n+'/page.tsx'),'app/(app)/claim/page.tsx','components/dashboard/ClaimKanban.tsx','app/(app)/spm/page.tsx',...['reconciliation','rates','penalties'].map(n=>'app/(app)/spm/'+n+'/page.tsx'),'lib/spm.ts','components/spm/spm-data.ts',...['SpmPrototype','SpmPager','WorkflowPrototype','RatesTable'].map(n=>'components/spm/'+n+'.tsx'),'app/layout.tsx','app/(app)/layout.tsx','app/(app)/branding/layout.tsx','app/(app)/branding/page.tsx','app/(app)/branding/buses/page.tsx','app/(app)/branding/pricing/page.tsx','lib/branding.ts','lib/branding-server.ts','app/globals.css','app/icon.svg','tsconfig.json','package.json',
    ...['bookings','kanban','history','documents','rekap-bus','pendapatan','pendapatan/klaim'].map(page=>'app/(app)/branding/'+page+'/page.tsx'),
    ...['BusPicker','CollapsibleSection','datatable/StatusBadge','dashboard/BrandingTransactionTable','dashboard/OverrideTotalModal','dashboard/AddBusModal','dashboard/BrandingLetterDownload','dashboard/Kanban','dashboard/BrandingKanban','dashboard/Dash','dashboard/CountUp','dashboard/BrandingPeriodFilter','dashboard/BrandingInsights','dashboard/NotaSignModal','dashboard/BrandingDocumentsTable','laporan/MonthRecapTable','laporan/ReportExportMenu','laporan/BrandingIncomeClaimBuilder'].map(name=>'components/'+name+'.tsx'),
    ...['claim.ts','laporan.ts','branding-adjust.ts','branding-activity.ts','dashboard-kpi.ts','notifications.ts','bus-recap-filter.ts','branding-income-claims.ts','report-pdf.ts','transjogja-logo.ts','vendor/jszip.ts','vendor/jszip.min.js'].map(name=>'lib/'+name),
    ...components.map(n=>'components/'+n+'.tsx'),
    ...['BulkSelection.tsx','DataTable.tsx','TablePagination.tsx','TableToolbar.tsx','types.ts'].map(n=>'components/datatable/'+n)];
  if(process.argv.includes('--platform-only'))files.push('app/(app)/page.tsx',...['home','search','workspace/applications','workspace/drive','notifications','photo-stamp','agent'].map(p=>'app/(app)/'+p+'/page.tsx'),
    'lib/search.ts','components/workspace/catalog.ts',...['AgentChat','dashboard/TrendChart','dashboard/DashboardTilt','workspace/ApplicationCatalog','workspace/WorkDriveCatalog'].map(n=>'components/'+n+'.tsx'));
  for(const file of files) await put(file,execFileSync('git',['-C',stable,'show',pin+':'+file]));
  if(authOnly)for(const file of ['app/login/page.tsx','app/change-password/page.tsx','app/(app)/admin/users/page.tsx','app/(app)/admin/users/[id]/page.tsx','components/LoginMascots.tsx','components/AccountActions.tsx','components/ModuleAccessMatrix.tsx'])await put(file,execFileSync('git',['-C',stable,'show',pin+':'+file]));
  for(const [name,path] of [['auth','lib/auth.ts'],['modules','lib/modules.ts'],['rows','lib/supabase/server.ts']])
    await put(path,await readFile('tests/browser/reference/'+name+'.ts'));
  await put('lib/module-access.ts','export function canRead(){return true;} export function visibleWorkspaceSlugs(){return undefined;} export function workspaceShortcutVisible(){return true;}');
  await put('lib/supabase/admin.ts','export function createAdminClient(){throw Error("Synthetic reference is read only");}');
  if(authOnly){
    await put('components/workspace/catalog.ts',execFileSync('git',['-C',stable,'show',pin+':components/workspace/catalog.ts']));
    await put('lib/module-access.ts',execFileSync('git',['-C',stable,'show',pin+':lib/module-access.ts']));
    await put('lib/user-authored.ts','export async function hasAuthoredData(){return false;}');
    await put('lib/supabase/admin.ts',await readFile('tests/browser/reference/admin.ts'));
  }
  await put('fixtures.json','[]');
  await put('pricing.json','null');
  await put('bookings.json','[]');
  await put('notas.json','[]');
  await put('next.config.mjs','export default {devIndicators:false,reactStrictMode:false,typescript:{ignoreBuildErrors:true},experimental:{cpus:2}};');
  // Source components are pinned. Use the same installed UI dependencies for both renderers.
  await symlink(resolve('node_modules'),join(folder,'node_modules'),'dir');
}
let created=false;
try {
  // Never point the browser or synthetic writes at an existing process.
  for (const port of [3001,14131,14132]) {
    const probe=createServer();
    probe.listen(port,'127.0.0.1');
    await once(probe,'listening');
    const closed=once(probe,'close'); probe.close(); await closed;
  }
  await mkdir(evidence,{recursive:true});
  await prepareReference();
  await admin.query('CREATE DATABASE '+name);
  created=true;
  await serve(process.execPath,['dist/api/main.js'],'http://127.0.0.1:3001/api/buses',401,{PORT:'3001'});
  const pool=new Pool({connectionString:url.href});
  const tokens={};
  try {
    if(process.argv.includes('--platform-only')||authOnly){
      const token=randomBytes(32).toString('hex'),role='superadmin';
      const [staff]=(await pool.query("INSERT INTO staff(username,display_name,role) VALUES('synthetic_platform','Staf Uji',$1) RETURNING id",[role])).rows;
      await pool.query("INSERT INTO staff_sessions VALUES($1,$2,now()+interval '1 hour')",[createHash('sha256').update(token).digest('hex'),staff.id]);
      tokens.platform=token;
    }
    for(const role of ['manager','reader','none','pricing_manager','pricing_reader','booking_manager','spm_manager','claim_manager']){
      await pool.query('INSERT INTO roles VALUES ($1)',[role]);
      const perms=role==='none'?[]:['branding.bus.view'];
      if(role==='claim_manager')perms.push(...(await pool.query("SELECT code FROM permissions WHERE module='claim'")).rows.map(x=>x.code));
      if(role==='manager' || role==='pricing_manager') perms.push('branding.bus.manage');
      if(role.startsWith('pricing_')) perms.push('branding.pricing.view');
      if(role==='pricing_manager') perms.push('branding.pricing.manage');
      if(role==='spm_manager') perms.push('spm.view','spm.manage','branding.bus.manage');
      if(role==='booking_manager') perms.push('branding.bus.manage','branding.booking.view','branding.booking.manage','branding.booking.delete','branding.booking.add_bus','branding.total.override','branding.documents.view','branding.documents.manage','branding.reports.view','branding.dashboard.view');
      for(const perm of perms) await pool.query('INSERT INTO role_permissions VALUES ($1,$2)',[role,perm]);
      const user=await pool.query("INSERT INTO staff(username,display_name,role) VALUES ($1,'Staf Uji',$2) RETURNING id",[role==='manager'?'staf_uji':'uji_'+role,role]);
      tokens[role]=randomBytes(32).toString('hex');
      await pool.query("INSERT INTO staff_sessions VALUES ($1,$2,now()+interval '1 hour')",[createHash('sha256').update(tokens[role]).digest('hex'),user.rows[0].id]);
    }
    if(authOnly){
      const rows=(await pool.query('SELECT id,username,display_name,role,active,created_at,must_change_password,job_title AS jabatan,can_sign FROM staff ORDER BY username')).rows;
      await put('users.json',JSON.stringify(rows));
      env.AUTH_TARGET_ID=rows.find(r=>r.role==='none').id;
    }
  }finally{await pool.end();}
  const next=resolve('node_modules/next/dist/bin/next');
  const localArgs=['-H','127.0.0.1'];
  await serve(process.execPath,[next,'start','web',...localArgs,'-p','14131'],origin+'/icon.svg',200);
  execFileSync(process.execPath,[next,'build',folder,'--webpack'],{env,stdio:'inherit'});
  await serve(process.execPath,[next,'start',folder,...localArgs,'-p','14132'],reference+'/branding/buses',200);
  if(authOnly){
    const child=spawn('python',['tests/browser/auth_reference.py'],{env:{...env,PLATFORM_SESSION:tokens.platform},stdio:'inherit'});
    const [code]=await once(child,'exit');assert.equal(code,0);
  }else if(process.argv.includes('--platform-only')){
    const child=spawn('python',['tests/browser/platform_reference.py'],{env:{...env,PLATFORM_SESSION:tokens.platform},stdio:'inherit'});
    const [code]=await once(child,'exit');assert.equal(code,0);
  }else{
  if(!process.argv.includes('--claim-only')) {
  if(!process.argv.includes('--nota-only')) {
  if(!process.argv.includes('--spm-only')) {
  if(!process.argv.includes('--booking-only')) {
  const compare=spawn('python',['tests/browser/compare.py'],{env:{...env,BUS_TEST_SESSIONS:JSON.stringify(tokens)},stdio:'inherit'});
  const [code]=await once(compare,'exit');
  assert.equal(code,0,'browser comparison failed');
  const pricing=spawn('python',['tests/browser/pricing.py'],{env:{...env,BUS_TEST_SESSIONS:JSON.stringify(tokens)},stdio:'inherit'});
  const [pricingCode]=await once(pricing,'exit');
  assert.equal(pricingCode,0,'pricing browser comparison failed');
  }
  const booking=spawn('python',['tests/browser/booking.py'],{env:{...env,BUS_TEST_SESSIONS:JSON.stringify(tokens)},stdio:'inherit'});
  const [bookingCode]=await once(booking,'exit');assert.equal(bookingCode,0,'booking browser comparison failed');
  }
  const spm=spawn('python',['tests/browser/spm.py'],{env:{...env,BUS_TEST_SESSIONS:JSON.stringify(tokens)},stdio:'inherit'});
  const [spmCode]=await once(spm,'exit');assert.equal(spmCode,0,'SPM comparison failed');
  }
  const nota=spawn('python',['tests/browser/nota.py'],{env:{...env,BUS_TEST_SESSIONS:JSON.stringify(tokens)},stdio:'inherit'});
  const [notaCode]=await once(nota,'exit');assert.equal(notaCode,0,'Nota comparison failed');
  }
  const claim=spawn('python',['tests/browser/claim.py'],{env:{...env,BUS_TEST_SESSIONS:JSON.stringify(tokens)},stdio:'inherit'});
  const [claimCode]=await once(claim,'exit');assert.equal(claimCode,0,'Claim comparison failed');
  }
  console.log('Browser evidence:',evidence);
} finally {
  for (const child of children.reverse()) {
    if(child.exitCode===null && !child.signalCode) {const exited=once(child,'exit');child.kill('SIGTERM');await exited;}
  }
  if(created) await admin.query('DROP DATABASE '+name+' WITH (FORCE)');
  await admin.end();
  await rm(folder,{recursive:true,force:true});
}
