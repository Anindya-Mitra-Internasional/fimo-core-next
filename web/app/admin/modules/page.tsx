import AccessTabs from '@/components/AccessTabs';
import {withRequestFeedback} from '@/lib/page-feedback';
import ActionForm from '@/components/ActionForm';
import StaffShell from '@/components/StaffShell';
import {apiRequest} from '@/lib/bus';
import {requireContext} from '@/lib/platform';

async function ModulesPage(){
  const ctx=await requireContext('platform.roles.manage');
  const response=await apiRequest('/admin/modules');
  if(!response.ok)throw Error('Gagal membaca pengaturan modul.');
  const {modules,history}=await response.json() as {
    modules:{code:string;enabled:boolean}[];
    history:{module:string;enabled:boolean;changed_at:string;actor:string}[];
  };
  return <StaffShell><AccessTabs staff={ctx} active="modules" /><p className="subtitle">Perubahan berlaku untuk semua akun, termasuk superadmin.</p><section className="card">
    <table className="mtable"><thead><tr><th>Modul</th><th>Status</th><th>Aksi</th></tr></thead>
    <tbody>{modules.map(m=><tr key={m.code}><td>{m.code}</td><td>{m.enabled?'Aktif':'Nonaktif'}</td>
      <td>{m.code==='platform'?'Diperlukan untuk pengaturan akses':<ActionForm method="post" action={'/api/admin/modules/'+m.code}>
        <input type="hidden" name="enabled" value={String(!m.enabled)}/><button className="btn ghost small">{m.enabled?'Nonaktifkan':'Aktifkan'}</button>
      </ActionForm>}</td></tr>)}</tbody></table></section>
    <section className="card"><h2>Riwayat perubahan</h2>{history.length===0?<p>Belum ada perubahan tercatat.</p>:
      <table className="mtable"><thead><tr><th>Waktu WIB</th><th>Modul</th><th>Status baru</th><th>Diubah oleh</th></tr></thead>
      <tbody>{history.map((h,i)=><tr key={i}><td>{new Date(h.changed_at).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})}</td><td>{h.module}</td><td>{h.enabled?'Aktif':'Nonaktif'}</td><td>{h.actor}</td></tr>)}</tbody></table>}</section>
  </StaffShell>;
}

export default withRequestFeedback(ModulesPage);
