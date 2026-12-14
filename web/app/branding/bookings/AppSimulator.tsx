"use client";
import {useState} from "react";
import {appLabels,packageEnd,type AppMedia,type AppPackage,type AppSelection} from "@/lib/app-branding";
import {formatRupiah,todayJakarta} from "@/lib/branding";
import styles from "./booking.module.css";

const areas=["POPUP","HOME_SLIDE"] as const;
type Area=typeof areas[number];
function includesArea(pkg:AppPackage,area:Area){return pkg==="HOME_POPUP"||pkg===area}
export function AppSimulator({media,start,end,added,onAdd,showStatus}:{media:AppMedia;start:string;end:string;
  added:AppSelection[];onAdd:(choice:AppSelection|null,end:string)=>boolean;showStatus:boolean}){
  const selection=added[0];
  const [months,setMonths]=useState(selection?.months??([1,3,6,12].find(n=>start&&packageEnd(start,n)===end)??1));
  const until=packageEnd(start,months);
  const today=todayJakarta();
  function occupied(area:Area,through:string){
    return media.bookings.filter(b=>includesArea(b.package,area)&&b.status!=="SELESAI"&&b.start<=through&&b.end>=start);
  }
  function apply(selected:Area[],duration:number){
    const pkg=selected.length===2?"HOME_POPUP":selected[0];
    const price=media.prices.find(p=>p.package===pkg&&p.months===duration);
    return onAdd(price??null,packageEnd(start,duration));
  }
  const selected=areas.filter(a=>selection&&includesArea(selection.package,a));
  function changeDuration(duration:number){
    const through=packageEnd(start,duration);
    if (apply(selected.filter(a=>!occupied(a,through).length),duration)) setMonths(duration);
  }
  function areaButton(area:Area,card=false){
    const price=media.prices.find(p=>p.package===area&&p.months===months);
    const rows=occupied(area,until);
    const checked=selected.includes(area);
    const live=rows.find(b=>b.status==="BERJALAN"&&b.start<=today);
    const state=!start?"off":live?(Date.parse(live.end)-Date.parse(today)<=30*86400000?"ending":"live"):rows.length?"booked":"empty";
    return <button key={area} type="button" role="checkbox" aria-label={card?"Pilih "+appLabels[area]:appLabels[area]} aria-checked={checked}
      disabled={!start||rows.length>0} data-state={showStatus?state:"off"} className={card?styles.areaCard:styles.hotspot}
      onClick={()=>apply(checked?selected.filter(a=>a!==area):[...selected,area],months)}>
      <strong><span aria-hidden>{checked?"☑":"☐"}</span> {area==="POPUP"?"Pop Up":"Home Slide"}</strong>
      {card&&<small>{price?.gross?formatRupiah(String(price.gross))+" termasuk PPN":"Tarif belum ditetapkan"}</small>}
      <small>{!start?"Pilih tanggal mulai":rows.length?(state==="ending"?"Akan habis":state==="live"?"Berjalan":"Booking")+" · "+rows.map(b=>b.brand_name).join(", "):checked?"Dipilih":"Kosong"}</small>
    </button>;
  }
  return <div className={styles.appGrid}><section><h3>Simulasi aplikasi · 2D</h3>
    <div className={styles.phone}><div className={styles.phoneHead}>☰　Trans Jogja</div>
      <div className={styles.popup}>{areaButton("POPUP")}</div>
      {areaButton("HOME_SLIDE")}<div className={styles.dots} aria-hidden>● · ·</div>
      <strong>Cari rute</strong><div className={styles.route}>⌕　Cari koridor atau tujuan</div>
    </div></section>
    <section><label>Durasi iklan<select value={months} onChange={e=>changeDuration(Number(e.target.value))}>
      {[1,3,6,12].map(n=><option key={n} value={n}>{n} bulan</option>)}</select></label>
      <fieldset className={styles.typeChoices}><legend>Jenis iklan</legend>{areas.map(area=>areaButton(area,true))}</fieldset>
      <p>{start?start+" sampai "+until:"Isi tanggal mulai tayang."}</p>

      {selection?.package==="HOME_POPUP"&&<div className={styles.rateCard}><span><b>{appLabels[selection.package]}</b><small>{selection.gross===null?"Tarif Pop Up belum ditetapkan":formatRupiah(String(selection.gross))+" termasuk PPN"}</small></span></div>}
    </section></div>;
}
