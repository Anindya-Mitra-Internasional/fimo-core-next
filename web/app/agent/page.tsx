import {apiRequest} from '@/lib/bus';
import {requireContext} from '@/lib/platform';
export default async function Agent({searchParams}:{searchParams:Promise<{scope?:string}>}){
  await requireContext('agent.use');
  const scope=(await searchParams).scope??'';
  const res=await apiRequest('/agent?scope='+encodeURIComponent(scope));
  if(!res.ok)throw new Error('Gagal membaca scope Agent.');
  const {menu,rows}=await res.json() as {menu:{id:string;label:string}[];rows:Record<string,string|null>[]};
  const columns=Object.keys(rows[0]??{});
  return <><div className="card anim-pop" style={{marginBottom:16}}><h3 className="section-title" style={{marginTop:0}}>Agent</h3>
    <p className="muted" style={{margin:0}}>Data operasional sesuai akses akun. Bridge tanya-jawab belum tersambung.</p></div>
    <section className="card"><form method="get" className="form-grid"><label>Sumber data<select required name="scope" defaultValue={scope}>
      <option value="">Pilih sumber data</option>{menu.map(s=><option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
      <button className="btn" disabled={!menu.length}>Tampilkan</button></form>
      {scope && (rows.length?<div className="dt-wrap"><table className="dt-table"><thead><tr>{columns.map(k=><th key={k}>{k.replaceAll('_',' ')}</th>)}</tr></thead>
        <tbody>{rows.map((r,i)=><tr key={i}>{columns.map(k=><td key={k}>{r[k]??'—'}</td>)}</tr>)}</tbody></table></div>:<p>Belum ada data pada sumber ini.</p>)}</section></>;
}
