"use client";

import {Fragment,useState} from "react";
import {formatRupiah} from "@/lib/branding";

export interface ReportedMonth {month:string;total:string;companies:{name:string;amount:string}[]}
const label=(month:string)=>new Date(month+"-01T00:00:00Z").toLocaleDateString("id-ID",{year:"numeric",month:"long",timeZone:"UTC"});

export function ReportedIncome({months}:{months:ReportedMonth[]}){
  const [open,setOpen]=useState<string[]>([]);
  const peak=Math.max(1,...months.map(row=>Number(row.total)));
  return <>
    <section className="card" style={{padding:16}}>
      <h3>Klaim dilaporkan per bulan</h3>
      {months.length===0?<p className="muted">Belum ada klaim yang dilaporkan.</p>:
        <div className="reported-income-chart">{[...months].reverse().map(row=><div key={row.month} className="reported-income-bar">
          <span>{label(row.month)}</span><div aria-hidden="true"><i style={{width:(100*Number(row.total)/peak)+"%"}}/></div>
          <strong>{formatRupiah(row.total)}</strong>
        </div>)}</div>}
    </section>
    <section className="card" style={{padding:16}}>
      <h3>Rekap klaim per bulan</h3>
      <div className="table-wrap"><table className="mtable"><thead><tr><th>Bulan laporan / perusahaan</th><th className="right">Sudah dilaporkan</th></tr></thead>
        <tbody>{months.map(row=><Fragment key={row.month}><tr><td><button type="button" className="btn ghost small"
          aria-expanded={open.includes(row.month)} onClick={()=>setOpen(prev=>prev.includes(row.month)?prev.filter(m=>m!==row.month):[...prev,row.month])}>
          <span aria-hidden="true">{open.includes(row.month)?"▾":"▸"}</span> {label(row.month)}</button></td>
          <td className="right"><strong>{formatRupiah(row.total)}</strong></td></tr>
          {open.includes(row.month)&&row.companies.map(c=><tr key={c.name}><td style={{paddingLeft:36}}>{c.name}</td><td className="right">{formatRupiah(c.amount)}</td></tr>)}
        </Fragment>)}{!months.length&&<tr><td colSpan={2}>Belum ada laporan final.</td></tr>}</tbody>
      </table></div>
    </section>
  </>;
}
