import {withRequestFeedback} from '@/lib/page-feedback';
import Link from 'next/link';
import {apiRequest} from '@/lib/bus';
import {TableToolbar} from '@/components/datatable/TableToolbar';
import {tableHref} from '@/components/datatable/types';
import {ReportExportMenu} from '@/components/laporan/ReportExportMenu';
import type {FleetReport} from '../../../../shared/fleet-report';
import FleetMatrix from './FleetMatrix';

const path='/branding/rekap-bus';
const sizes=['5','10','50','all'];
async function Recap({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}){
  const sp=await searchParams;
  const filters=Object.fromEntries(['q','jalur','brand','status','sort','dir'].flatMap(k=>typeof sp[k]==='string'?[[k,sp[k]]]:[]));
  const res=await apiRequest(tableHref('/branding/recap/live',filters,{}));
  if(!res.ok)throw new Error('Gagal memuat rekap bus.');
  const report:FleetReport=await res.json();
  const per=sizes.includes(sp.per??'')?sp.per!:'10';
  const size=per==='all'?Math.max(report.rows.length,1):Number(per);
  const last=Math.max(1,Math.ceil(report.rows.length/size));
  const page=Math.min(last,Math.max(1,Math.floor(Number(sp.page)||1)));
  const offset=(page-1)*size;
  const params={...filters,per,page:String(page)};
  const options=(values:string[])=>values.map(value=>({value,label:value}));
  return <section className="card dt-wrap laporan-anim">
    <header className="fleet-heading"><div><h2>Rekap Bus Branding Live</h2><span className="small-text muted">{report.rows.length} dari {report.totalFleet} bus</span></div>
      <ReportExportMenu href={tableHref('/api/branding/recap/buses/export',filters,{})}/></header>
    <TableToolbar basePath={path} params={params} searchPlaceholder="Cari bus, materi, perusahaan, referensi…" filters={[
      {name:'jalur',label:'Jalur',options:[{value:'',label:'Semua jalur'},...options(report.routes)]},
      {name:'brand',label:'Materi',options:[{value:'',label:'Semua materi'},...options(report.brands)]},
      {name:'status',label:'Status slot',options:[{value:'',label:'Semua status'},...Object.entries(report.statusLabels).map(([value,label])=>({value,label}))]},
      {name:'sort',label:'Urutkan',options:[{value:'',label:'No. lambung'},{value:'jalur',label:'Jalur'},{value:'nopol',label:'No. polisi'},{value:'type',label:'Tipe bus'}]},
      {name:'dir',label:'Urutan',options:[{value:'',label:'Naik'},{value:'desc',label:'Turun'}]},
    ]}/>
    <FleetMatrix rows={report.rows.slice(offset,offset+size)} columns={report.columns} statusLabels={report.statusLabels} offset={offset}/>
    <footer className="fleet-pagination"><div>Tampil {sizes.map(n=><Link key={n} className={'btn ghost small'+(per===n?' primary':'')} href={tableHref(path,params,{per:n,page:1})}>{n==='all'?'Semua':n}</Link>)}</div>
      <div>{page>1&&<Link href={tableHref(path,params,{page:page-1})}>← Sebelumnya</Link>} Halaman {page} dari {last} {page<last&&<Link href={tableHref(path,params,{page:page+1})}>Berikutnya →</Link>}</div></footer>
  </section>;
}

export default withRequestFeedback(Recap);
