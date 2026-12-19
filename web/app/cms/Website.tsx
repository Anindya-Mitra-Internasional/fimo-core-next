'use client';
import {useState} from 'react';
import Link from 'next/link';
import {Globe,MousePointerClick,Route,Users,ChevronRight,CheckCircle2} from 'lucide-react';
import {clientFetch} from '@/lib/client-request';
import './cms.css';

const names={news:'Berita & Event',page:'Halaman',media:'Galeri & Media',setting:'Pengaturan Situs',route:'Jalur',stop:'Halte',trial:'Arsip L2',fare:'Tarif & Kartu',policy:'Ketentuan'};
type Kind=keyof typeof names;
type Fields=Record<string,unknown>;
type Row={kind:Kind;id:string;position:number;body:Fields};
type State={revision:number;permissions:string[];data:Row[];issues:string[];changed:boolean;sensitive:boolean;
 history:{version:number;published_at:string;restored_from:number|null}[];
 stats:{day:string;event:string;feature:string;hits:string}[]};
const card={id:'',name:'',holder:'',price:0,balance:0};
const defaults:Record<Kind,Fields>={
 news:{title:'',type:'news',date:null,image:null,alt:'',body:''},page:{title:'',body:''},
 setting:{title:'',value:'',href:null},media:{title:'',alt:'',source:{path:''}},
 route:{origin:'',destination:'',minutes:10,color:'#177245',darkLabel:false,direction:'',stops:[]},
 stop:{name:'',lat:null,lon:null,transfer:false},trial:{name:'',outbound:[],inbound:[]},
 fare:{type:'',regular:0,electric:null,note:'',card:null},
 policy:{transitMinutes:90,childTicket:{age:3,height:90},baggageSize:'',salesStops:[],passDurations:[]}
};
const labels:Record<string,string>={
 title:'Judul',type:'Jenis',date:'Tanggal (opsional)',image:'ID media (opsional)',alt:'Teks alternatif',body:'Isi',name:'Nama',value:'Nilai',href:'Tautan (opsional)',
 origin:'Asal',destination:'Tujuan',minutes:'Selang waktu (menit)',color:'Warna',darkLabel:'Label gelap',direction:'Arah',stops:'Urutan ID halte, pisahkan dengan koma. Akhiri dengan ID awal.',
 lat:'Lintang',lon:'Bujur',transfer:'Halte transit',outbound:'Ke Imogiri (lintang, bujur)',inbound:'Ke Giwangan (lintang, bujur)',
 regular:'Reguler (Rp)',electric:'L-1 (Rp, kosong jika belum tersedia)',note:'Catatan',holder:'Pemegang',price:'Harga kartu (Rp)',balance:'Saldo awal (Rp)',id:'ID gambar kartu',
 transitMinutes:'Waktu transit (menit)',age:'Usia anak (tahun)',height:'Tinggi anak (cm)',baggageSize:'Ukuran bagasi',salesStops:'Tempat pembelian, pisahkan dengan koma',passDurations:'Durasi pass, pisahkan dengan koma'
};
function fields(body:Fields,kind:Kind){
 return Object.entries(body).map(([key,value])=>{
  if(key==='childTicket')return <fieldset key={key}><legend>Tiket anak</legend>{fields(value as Fields,kind)}</fieldset>;
  if(key==='card'||key==='source')return null;
  const numeric=typeof value==='number'||['lat','lon','electric'].includes(key);
  const optional=['lat','lon','electric','date','image','href','note','body','value'].includes(key)||key==='alt'&&kind==='news';
  const multiple=Array.isArray(value);
  const props={name:key,required:!optional,defaultValue:multiple?value.join(', '):String(value??'')};
  return <label key={key}>{labels[key]}
    {typeof value==='boolean'?<input type="checkbox" defaultChecked={value} name={key}/>:
     key==='type'&&kind==='news'?<select {...props}><option value="news">Berita</option><option value="event">Event</option></select>:
     key==='body'||key==='value'||multiple?<textarea {...props} rows={multiple?4:7}/>:
     <input {...props} type={numeric?'number':key==='date'?'date':key==='color'?'color':'text'}
       min={key==='lat'?-90:key==='lon'?-180:['minutes','transitMinutes'].includes(key)?1:numeric?0:undefined}
       max={key==='lat'?90:key==='lon'?180:key==='minutes'?1440:undefined} step={['lat','lon'].includes(key)?'any':1}/>}
  </label>;
 });
}
function values(body:Fields,form:FormData):Fields{
 const result:Fields={};
 for(const [key,old] of Object.entries(body)){
  const s=String(form.get(key)??'');
  if(key==='childTicket')result[key]=values(old as Fields,form);
  else if(key==='card')result[key]=form.has('withCard')?values(card,form):null;
  else if(key==='source')result[key]=old;
  else if(Array.isArray(old)){
   const parts=s.split(',').map(x=>x.trim());
   if(['inbound','outbound'].includes(key)){
    if(parts.length!==2||parts.some(x=>!x||!Number.isFinite(Number(x))))throw Error('Isi lintang dan bujur dipisah koma.');
    result[key]=parts.map(Number);
   }else result[key]=parts;
  }else if(typeof old==='boolean')result[key]=form.has(key);
  else if(['lat','lon','electric','date','image','href'].includes(key)&&!s)result[key]=null;
  else result[key]=typeof old==='number'||['lat','lon','electric'].includes(key)?Number(s):s;
 }
 return result;
}

const events=['visit','feature_click','route_search'];
const titles=['Kunjungan','Klik fitur','Pencarian rute'];
const format=(n:number)=>n.toLocaleString('id-ID');
function Overview({state}:{state:State}){
 const {data,stats}=state;
 const days=Array.from(new Set(stats.map(x=>x.day)));
 function count(event:string,day?:string){
  return stats.filter(x=>x.event===event&&(!day||x.day===day)).reduce((n,x)=>n+Number(x.hits),0);
 }
 const peak=Math.max(1,...days.map(day=>count('visit',day)));
 return <>
  <div className="cmsTotals">{[Users,MousePointerClick,Route].map((Icon,i)=>
   <div className="card" key={i}><span><Icon size={18}/>{titles[i]}</span><strong>{format(count(events[i]))}</strong>30 hari terakhir</div>)}</div>
  <div className="cmsSplit"><section className="card">
   <h2>Aktivitas harian</h2><p>Waktu Jakarta · hanya hari dengan aktivitas</p>
   {days.length?<div className="cmsScroll"><table><thead><tr><th>Tanggal</th>{titles.map(t=><th key={t}>{t}</th>)}</tr></thead>
    <tbody>{days.map(day=><tr key={day}><td>{day}</td>{events.map(e=><td key={e}>{format(count(e,day))}
     {e==='visit'&&<div className="cmsBar" style={{width:count(e,day)/peak*100+'%'}}/>}</td>)}</tr>)}</tbody></table></div>
    :<p>Belum ada aktivitas website dalam 30 hari ini.</p>}
  </section><section className="card"><h2>Isi draf</h2><p>transjogja.anindya.co.id</p>
    {(Object.keys(names) as Kind[]).map(k=><Link key={k} className="cmsLine" href={'/cms/'+(catalog.includes(k)?'konten':'rute')+'?jenis='+k}>
     {names[k]}<b>{data.filter(x=>x.kind===k).length} <ChevronRight size={13}/></b></Link>)}
  </section></div>
 </>;
}
const catalog:Kind[]=['news','page','media','setting'];
const transit:Kind[]=['route','stop','trial'];
const fares:Kind[]=['fare','policy'];
const headings:Record<string,string>={konten:'Konten',ringkasan:'Ringkasan',rute:'Rute & Tarif',publikasi:'Publikasi'};
const label=(r:Row)=>String(r.body.title??r.body.type??r.body.name??(r.kind==='route'?r.body.origin+' → '+r.body.destination:names[r.kind]));
const money=(v:unknown)=>v==null?'Belum tersedia':'Rp '+format(Number(v));
async function post(path:string,body:Fields|FormData){
 const response=await clientFetch('/api/cms/'+path,{method:'POST',...(
 body instanceof FormData?{body}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});
 return response.json();
}
export default function Website({section,initial,start}:{section:string;initial:State;start?:string}){
 const [state,set]=useState(initial);
 const {data,permissions,revision,history,changed,sensitive,issues}=state;
 const canEdit=permissions.includes('cms.edit'),canPublish=permissions.includes('cms.publish');
 const transport=section==='rute',publication=section==='publikasi';
 const options=transport?[...transit,...fares]:catalog;
 const [kind,select]=useState(options.find(x=>x===start)??options[0]);
 const [editing,edit]=useState<Row|null>(null);
 const [withCard,toggle]=useState(false);
 const [query,search]=useState('');
 const [busy,wait]=useState(false);
 const [notice,say]=useState('');
 const [error,fail]=useState('');
 const [preview,choose]=useState<Kind>('news');
 const rows=data.filter(x=>x.kind===kind);
 const shown=rows.filter(r=>(r.id+' '+JSON.stringify(r.body)).toLowerCase().includes(query.trim().toLowerCase()));
 const version=history[0]?.version;
 function tab(k:Kind){select(k);search('');edit(null);fail('');say('');}
 function open(row:Row|null){edit(row);toggle(!!row?.body.card);fail('');say('');window.scrollTo(0,0);}
 async function run(action:()=>Promise<string>){
  wait(true);fail('');say('');
  try{
   const msg=await action();
   edit(null);say(msg);
   set(await (await clientFetch('/api/cms',{cache:'no-store'})).json());
  }catch(e){fail(e instanceof Error?e.message:'Periksa koneksi.');}
  finally{wait(false);}
 }
 function publish(restore?:number){
  if(!confirm(restore?'Aktifkan salinan versi '+restore+'? Draf tetap tersimpan.':'Terbitkan seluruh draf sebagai versi baru?'))return;
  void run(async()=>{
   const result=await post('publish',{revision,restore});
   const info:Record<string,string>={disabled:'Pemicu build belum dikonfigurasi.',accepted:'Permintaan build diterima.',failed:'Permintaan build gagal. Hubungi admin.',invalid:'Konfigurasi build tidak valid.'};
   return 'Versi '+result.version+' aktif di API. '+info[result.build];
  });
 }
 function save(row:Row,f:FormData){
  void run(async()=>{
   const id=String(f.get('rowId'));
   if(!row.id&&rows.some(x=>x.id===id))throw Error('ID sudah digunakan.');
   const body=values(row.body,f);
   if(kind==='media'){
    const file=f.get('file');
    if(file instanceof File&&file.size){
     const upload=new FormData();upload.set('file',file);
     body.source=await post('media',upload);
    }else if(!row.id)throw Error('Pilih berkas.');
   }
   await post('draft',{action:'save',revision,item:{id,kind,position:Number(f.get('position')),body}});
   return 'Draf tersimpan. Periksa pratinjau sebelum terbit.';
  });
 }
 const tabs=(list:Kind[])=>list.map(k=><button className={'btn '+(kind===k?'primary':'ghost')} key={k} onClick={()=>tab(k)}>{names[k]} · {data.filter(x=>x.kind===k).length}</button>);
 return <div className="cms">
  <header className="cmsFlex"><div><small><Globe size={15}/> CMS WEBSITE</small><h1>{headings[section]}</h1></div>
   <div className="cmsFlex"><span className="cmsTag">{version?'Versi '+version+' aktif':'Belum terbit'}</span>
    {!publication&&<Link className="btn ghost" href="/cms/publikasi">Publikasi <ChevronRight size={15}/></Link>}</div>
  </header>
  {error&&<div className="cmsError" role="alert">{error}</div>}
  {notice&&<div className="cmsTag" role="status">{notice}</div>}
  {section==='ringkasan'?<Overview state={state}/>:<>
  {issues.length>0&&<details open className="cmsError"><summary>{issues.length} masalah sebelum terbit</summary>{issues.map((s,i)=><p key={i}>{s}</p>)}</details>}
  {publication?<div className="cmsSplit">
   <section className="card">
    <div className="cmsFlex"><h2>Pratinjau draf</h2><select aria-label="Jenis pratinjau" value={preview} onChange={e=>choose(e.target.value as Kind)}>
     {Object.entries(names).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></div>
    <div className="cmsScroll">{data.filter(r=>r.kind===preview).map(r=><article key={r.id}>
      <small>{String(r.body.date??r.id)}</small><h3>{label(r)}</h3>
      {r.body.body!=null?<p>{String(r.body.body)}</p>:<pre>{JSON.stringify(r.body,null,2)}</pre>}
    </article>)}</div>
    <details><summary>Data lengkap snapshot</summary><pre>{JSON.stringify(data,null,2)}</pre></details>
   </section>
   <div><section className="card"><h2>Draf · revisi {revision}</h2>
    <p>{changed?'Ada perubahan yang belum terbit.':'Draf sama dengan versi aktif.'}</p>
    {!issues.length&&<small><CheckCircle2 size={16}/> Validasi berhasil</small>}
    {sensitive&&<p>Termasuk perubahan Rute & Tarif. Perlu izin penerbit khusus.</p>}
    {canPublish?<button className="btn" disabled={busy||!changed||!!issues.length||(sensitive&&!permissions.includes('cms.transport.publish'))} onClick={()=>publish()}>Terbitkan versi baru</button>:<p>Akses baca saja untuk publikasi.</p>}
   </section>
   <section className="card"><h2>Riwayat publikasi</h2><p>Rollback membuat versi baru tanpa mengubah draf.</p>
    {!version&&<p>Belum ada versi terbit.</p>}
    {history.map(h=><div className="cmsLine" key={h.version}><div><b>Versi {h.version}</b>{h.restored_from?' · dari v'+h.restored_from:''}<br/>
     {new Date(h.published_at).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})} WIB</div>
     {version===h.version?<small>Aktif</small>:canPublish&&<button className="btn ghost" disabled={busy} onClick={()=>publish(h.version)}>Rollback</button>}</div>)}
   </section></div>
  </div>:<>

  {editing?<form className="card" onSubmit={e=>{e.preventDefault();save(editing,new FormData(e.currentTarget));}}>
   <h2>{editing.id?'Ubah':'Tambah'} · {names[kind]}</h2>
   <div className="cmsFields">
    <label>ID tetap<input name="rowId" required pattern={'[a-zA-Z0-9_\\-]{1,80}'} defaultValue={editing.id} readOnly={!!editing.id}/></label>
    <label>Urutan<input type="number" name="position" required min={0} max={100000} defaultValue={editing.position}/></label>
    {fields(editing.body,kind)}
    {kind==='fare'&&<><label>Sertakan kartu<input type="checkbox" name="withCard" checked={withCard} onChange={e=>toggle(e.target.checked)}/></label>
     {withCard&&fields((editing.body.card??card) as Fields,kind)}</>}
    {kind==='media'&&<label>PNG, JPEG, WebP atau PDF · maksimal 5 MB
     <input name="file" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" required={!editing.id}/>
     {editing.id&&'Kosongkan untuk mempertahankan berkas saat ini.'}</label>}
   </div>
   <div className="cmsFlex"><button className="btn" disabled={busy}>Simpan draf</button>
    <button type="button" className="btn ghost" disabled={busy} onClick={()=>open(null)}>Batal</button>
    {editing.id&&<button className="btn ghost" type="button" disabled={busy} onClick={()=>{
      if(confirm('Hapus '+editing.id+' dari draf?'))void run(async()=>{
       await post('draft',{action:'delete',kind,id:editing.id,revision});return 'Dihapus dari draf.';
      });
    }}>Hapus dari draf</button>}</div>
  </form>:<section className="card">
   <nav>{transport?<><button className={'btn '+(transit.includes(kind)?'primary':'ghost')} onClick={()=>tab('route')}>Rute & Halte</button>
    <button className={'btn '+(fares.includes(kind)?'primary':'ghost')} onClick={()=>tab('fare')}>Tarif & Kartu</button></>:tabs(catalog)}</nav>
   {transport&&<nav>{tabs(transit.includes(kind)?transit:fares)}</nav>}
   <div className="cmsFlex"><input type="search" placeholder={'Cari '+names[kind].toLowerCase()} value={query} onChange={e=>search(e.target.value)}/>
    {canEdit&&(kind!=='policy'||!rows.length)&&<button className="btn" onClick={()=>open({id:'',position:Math.max(-1,...rows.map(x=>x.position))+1,kind,body:defaults[kind]})}>+ Tambah draf</button>}</div>
   <div className="cmsScroll"><table><thead><tr><th>ID</th><th>{names[kind]}</th>
    {kind==='route'?<><th>Selang</th><th>Titik</th></>:kind==='fare'?<><th>Reguler</th><th>L-1</th><th>Kartu</th></>:<th>Rincian</th>}<th/></tr></thead>
    <tbody>{shown.map(r=>{
     const b=r.body;
     return <tr key={r.id}><td><b className="cmsTag" style={kind==='route'?{background:String(b.color),color:b.darkLabel?'black':'white'}:{}}>{r.id}</b></td>
      <td><b>{label(r)}</b>{kind==='news'&&<p>{String(b.body)}</p>}</td>
      {kind==='route'?<><td data-title="Selang">{String(b.minutes)} menit</td><td data-title="Titik">{(b.stops as string[]).length}</td></>:
       kind==='fare'?<><td data-title="Reguler">{money(b.regular)}</td><td data-title="L-1">{money(b.electric)}</td><td data-title="Kartu">{String((b.card as Fields)?.name??'—')}</td></>:
       <td>{kind==='news'?String(b.date??'Tanpa tanggal'):kind==='stop'?(b.lat===null?'Tanpa koordinat':b.lat+', '+b.lon):
        String(b.body??b.value??b.alt??JSON.stringify(b))}</td>}
      <td>{canEdit&&<button className="btn ghost" disabled={busy} onClick={()=>open(r)}>Ubah</button>}</td></tr>;
    })}</tbody></table></div>
   <p>{shown.length} dari {rows.length} entri draf</p>
  </section>}
  </>}
  </>}
 </div>;
}
