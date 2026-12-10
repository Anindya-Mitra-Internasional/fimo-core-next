"use client";
import {useState} from "react";
import {appLabels,packageEnd,type AppMedia,type AppPackage,type AppSelection} from "@/lib/app-branding";
import {formatRupiah,todayJakarta} from "@/lib/branding";
import styles from "./booking.module.css";

export function AppSimulator({media,start,end,added,onAdd,showStatus}:{media:AppMedia;start:string;end:string;
  added:AppSelection[];onAdd:(choice:AppSelection,end:string)=>void;showStatus:boolean}){
  const [slot,setSlot]=useState<"A"|"B">(added[0]?.slot??"A");
  const [code,setCode]=useState<AppPackage>(added[0]?.package??"HOME_SLIDE");
  const [months,setMonths]=useState(added[0]?.months??1);
  const [open,setOpen]=useState(code==="HOME_POPUP");
  const until=packageEnd(start,months);
  const today=todayJakarta();
  const occupied=media.bookings.filter(b=>b.slot===slot && b.status!=="SELESAI" && b.start<=until && b.end>=start);
  function select(value:AppPackage){setCode(value);setOpen(value==="HOME_POPUP")}
  function status(popup:boolean){
    const rows=occupied.filter(b=>!popup||b.package==="HOME_POPUP");
    if(!start)return {state:"off",label:"Pilih tanggal mulai"};
    if(!rows.length && occupied.length)return {state:"off",label:"Slot "+slot+" sudah terisi"};
    if(!rows.length)return {state:"empty",label:"Kosong"};
    const first=rows[0],live=first.status==="BERJALAN" && first.start<=today;
    const ending=live && Date.parse(first.end)-Date.parse(today)<=30*86400000;
    return {state:ending?"ending":live?"live":"booked",label:(ending?"Akan habis":live?"Berjalan":"Booking")+" · "+rows.map(r=>r.brand_name).join(", ")};
  }
  const hotspot=(popup:boolean)=>{
    const occupied=status(popup);
    return <button type="button" data-state={showStatus?occupied.state:"off"} className={styles.hotspot}
      aria-pressed={!popup||code==="HOME_POPUP"} onClick={()=>select(popup?"HOME_POPUP":"HOME_SLIDE")}>
      <strong>{popup?"Pop Up":"Home Slide"}</strong><small>{occupied.label}</small></button>;
  };
  const chosenPrice=media.prices.find(p=>p.package===code && p.months===months);
  const blocked=occupied.length>0;
  return <div className={styles.appGrid}>
    <section><h3>Simulasi aplikasi · 2D</h3><div className={styles.phone}>
      <div className={styles.phoneHead}>☰　Trans Jogja</div>{hotspot(false)}
      <div className={styles.dots} aria-hidden>● · ·</div><strong>Cari rute</strong><div className={styles.route}>⌕　Cari koridor atau tujuan</div>
      <small>Rute populer</small><div className={styles.route}>1A　Prambanan – Malioboro</div>
      {open?<div className={styles.popup}><button type="button" aria-label="Tutup contoh pop-up" onClick={()=>setOpen(false)}>×</button>{hotspot(true)}</div>:
      <button type="button" className="btn small ghost" onClick={()=>select("HOME_POPUP")}>Lihat area Pop Up</button>}
    </div></section>
    <section><h3>Paket iklan aplikasi</h3><label>Slot penayangan<select value={slot} onChange={e=>setSlot(e.target.value as "A"|"B")}>
        <option value="A">Slot A</option><option value="B">Slot B</option></select></label>
      {blocked&&<p role="status">Slot {slot} terisi · {occupied.map(b=>b.brand_name+" ("+b.start+" – "+b.end+")").join(", ")}</p>}
      <label>Durasi paket<select value={months} onChange={e=>setMonths(Number(e.target.value))}>
      {[1,3,6,12].map(n=><option key={n} value={n}>{n} bulan</option>)}</select></label>
      {media.prices.filter(p=>p.months===months).sort((a,b)=>a.gross-b.gross).map(p=><label className={styles.rateCard} key={p.package}>
        <input type="radio" checked={p.package===code} onChange={()=>select(p.package)}/><span><b>{appLabels[p.package]}</b><small>{formatRupiah(String(p.gross))}</small></span></label>)}
      <p className="muted small-text">Harga paket termasuk PPN. Nilai PKS sebelum PPN diisi di jadwal pembayaran.</p>
      <p>{start?start+" sampai "+until:"Isi tanggal mulai tayang."} · {code==="HOME_POPUP"?"2 area":"1 area"}</p>
      {start&&end&&end!==until&&<p className="small-text">Periode referensi akan berakhir {until}. Periksa kembali pilihan bus jika periode berubah.</p>}
      <button type="button" className="btn primary" disabled={!start||blocked||!chosenPrice} onClick={()=>chosenPrice&&onAdd({...chosenPrice,slot},until)}>Tambahkan ke referensi</button>
    </section>
  </div>;
}
