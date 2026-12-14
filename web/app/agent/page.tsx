import {withRequestFeedback} from '@/lib/page-feedback';
import ActionForm from '@/components/ActionForm';
import {apiRequest} from '@/lib/bus';
import {requireContext} from '@/lib/platform';
async function Agent({searchParams}:{searchParams:Promise<{scope?:string}>}){
  await requireContext('agent.use');
  const scope=(await searchParams).scope??'';
  const res=await apiRequest('/agent?scope='+encodeURIComponent(scope));
  if(!res.ok)throw new Error('Gagal membaca scope Agent.');
  const {menu,rows}=await res.json() as {menu:{id:string;label:string}[];rows:Record<string,string|null>[]};
  const columns=Object.keys(rows[0]??{});
  return <><div className="card anim-pop" style={{marginBottom:16}}><h1 className="section-title" style={{marginTop:0}}>Agent</h1>
    <p className="muted" style={{margin:0}}>{menu.length ? 'Pilih sumber untuk melihat data operasional. Data di sini hanya bisa dibaca.' : 'Akun ini belum memiliki sumber data. Hubungi admin untuk meminta akses.'}</p></div>
    <section className="card"><ActionForm method="get" className="form-grid"><label>Sumber data<select required name="scope" defaultValue={scope}>
      <option value="">Pilih sumber data</option>{menu.map(s=><option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
      <button className="btn" disabled={!menu.length}>Tampilkan</button></ActionForm>
      {scope && (rows.length?<div className="table-scroll" tabIndex={0} role="region" aria-label="Hasil Agent"><table className="dt-table"><thead><tr>{columns.map(k=><th key={k}>{k.replaceAll('_',' ')}</th>)}</tr></thead>
        <tbody>{rows.map((r,i)=><tr key={i}>{columns.map(k=><td key={k}>{r[k]??'—'}</td>)}</tr>)}</tbody></table></div>:<p>Belum ada data pada sumber ini.</p>)}</section></>;
}

export default withRequestFeedback(Agent);
