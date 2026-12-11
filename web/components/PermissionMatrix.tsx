import ActionForm from '@/components/ActionForm';
import {StatusBadge} from './datatable/StatusBadge';
const names:Record<string,string>={branding:'Branding TransJogja',claim:'Klaim Subsidi',spm:'Denda SPM',photo_stamp:'Photo Stamp',workspace:'Workspace',agent:'AI Agent',platform:'Platform'};
export default function PermissionMatrix({userId,permissions,canManage}:{userId:string;permissions:{code:string;module:string;granted:boolean;denied:boolean}[];canManage:boolean}){
 return <ActionForm method="post" action={'/api/admin/users/'+userId}>
  <input type="hidden" name="action" value="access"/>
  <p className="muted small-text">Izin yang tidak diaktifkan tidak memberikan akses. Perubahan berlaku pada sesi yang sedang berjalan.</p>
  <div className="mx-grid">
  {Array.from(new Set(permissions.map(p=>p.module))).map(module=>{
   const on=permissions.some(p=>p.module===module&&p.granted&&!p.denied);
   return <section key={module} className={'mx-card '+(on?'is-on':'')}>
   <header className="mx-head"><strong>{names[module]||module}</strong><StatusBadge tone={on?'ok':'neutral'}>{on?'Tampil':'Tersembunyi'}</StatusBadge></header>
   <div className="mx-features"><div className="mx-features-title">Izin</div>
   {permissions.filter(p=>p.module===module).map(p=><div key={p.code} className="mx-feature"><label className="mx-switch">
    <input type="checkbox" name={'permission_'+p.code} defaultChecked={p.granted&&!p.denied} disabled={!canManage}/>
    <span className="mx-track"><span className="mx-knob"/></span><span className="mx-switch-label">{p.code}</span>
   </label></div>)}
   </div></section>;
  })}</div>
  {canManage&&<div className="mx-savebar"><span className="muted small-text">Perubahan berlaku pada login/muat ulang berikutnya.</span><button type="submit" className="btn primary">Simpan akses modul</button></div>}
 </ActionForm>;
}
