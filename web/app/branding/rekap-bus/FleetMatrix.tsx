'use client';
import ActionForm from '@/components/ActionForm';


import {useRef,useState} from 'react';
import type {FleetReport,Placement,Status} from '../../../../shared/fleet-report';

const tones:Record<Status,string>={live:'pill-ok',ending:'pill-warn',booked:'fleet-booked',empty:'pill-danger',unavailable:''};
const date=(s:string)=>new Date(s+'T12:00:00+07:00').toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Jakarta'});
const rupiah=new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:2});
export default function FleetMatrix({rows,columns,statusLabels,offset}:{rows:FleetReport['rows'];columns:FleetReport['columns'];statusLabels:FleetReport['statusLabels'];offset:number}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [selected,select]=useState<{entry:Placement;title:string}|null>(null);
  const open=(entry:Placement,title:string)=>{select({entry,title});dialog.current?.showModal();};
  return <>
    <div className="fleet-legend">{(['empty','live','booked','ending'] as const).map(s=><span className={'pill '+tones[s]} key={s}>{statusLabels[s]}</span>)}</div>
    <div className="fleet-scroll" role="region" aria-label="Rekap penempatan per bus" tabIndex={0}>
      <table className="fleet-matrix">
        <thead><tr>{['No.','Jalur','No. Lambung','No. Polisi','Tipe Bus'].map(h=><th scope="col" rowSpan={2} key={h}>{h}</th>)}
          {(['Outdoor','Indoor'] as const).map(area=><th scope="colgroup" key={area} colSpan={columns.filter(c=>c.area===area).length}>{area}</th>)}</tr>
          <tr>{columns.map(c=><th scope="col" key={c.key}>{c.label}</th>)}</tr></thead>
        <tbody>{rows.map((b,i)=><tr key={b.id}><td>{offset+i+1}</td><td>{b.route??'—'}</td><td>{b.hull??'—'}</td><th scope="row">{b.plate}</th><td>{b.type??'—'}</td>
          {b.cells.map((cell,j)=><td key={columns[j].key}>{cell.entries.length?<div className="fleet-stack">{cell.entries.map(e=><button type="button" key={e.id}
            className={'pill fleet-entry '+tones[e.status]} aria-label={b.plate+" · "+e.material+' · '+statusLabels[e.status]+' · '+columns[j].label}
            onClick={()=>open(e,b.plate+' · '+columns[j].label)}>{e.material}</button>)}</div>:
            cell.status==='unavailable'?<span aria-label="Tidak tersedia">—</span>:<span className="pill pill-danger">Kosong</span>}</td>)}</tr>)}
          {!rows.length&&<tr><td colSpan={5+columns.length}>Tidak ada bus yang cocok.</td></tr>}</tbody>
      </table>
    </div>
    <p className="small-text muted fleet-note">— Slot tidak tersedia atau kemampuan bus untuk media tersebut belum tercatat.</p>
    <dialog ref={dialog} className="fleet-dialog" aria-labelledby="fleet-material">
      {selected&&<><small>{selected.title}</small><h3 id="fleet-material">{selected.entry.material}</h3>
        <dl>{Object.entries({
          Perusahaan:selected.entry.company??'Belum tercatat','Masa tayang':date(selected.entry.start)+' – '+date(selected.entry.end),
          'Nilai kontrak penempatan (termasuk PPN)':selected.entry.amount===null?'Belum tercatat':rupiah.format(Number(selected.entry.amount)),
          'Nomor referensi':selected.entry.reference,Status:selected.entry.workflow==='PROSES'?'Proses pemasangan':statusLabels[selected.entry.status],
        }).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></>}
      <ActionForm method="dialog"><button className="btn secondary" autoFocus>Tutup</button></ActionForm>
    </dialog>
  </>;
}
