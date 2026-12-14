"use client";
import {clientFetch} from '@/lib/client-request';
import ActionForm from '@/components/ActionForm';

import {useEffect,useRef,useState} from "react";
import {Armchair,PanelTop,RectangleHorizontal,Grip,PanelsTopLeft,Plus} from "lucide-react";
import {BOOKING_STATUSES,PLACEMENTS,formatRupiah,type Placement} from "@/lib/branding";
import type {BrandingBusOption} from "@/components/dashboard/BrandingTransactionTable";
import {PaymentPlan} from "./PaymentPlan";
import {AppSimulator} from "./AppSimulator";
import {appLabels,type AppMedia,type AppSelection} from "@/lib/app-branding";
import styles from "./booking.module.css";

const indoor = {HANDGRIP:Grip,SEAT_COVER:Armchair,ACRYLIC_CENTER:RectangleHorizontal,ACRYLIC_DRIVER:PanelsTopLeft,CEILING_PANEL:PanelTop};
const outdoor:Placement[]=["FULL_BODY","LEFT_BODY","RIGHT_BODY","BACK_BODY"];
type Option = {code:Placement;price:string|null;material:string|null;state:"live"|"ending"|"booked"|null};
type Model = Window & {paintSelection?:(names:string[],focus:string|null)=>void};

export default function BookingDialog({buses,media,initialOpen,action}:{media:AppMedia;buses:BrandingBusOption[];initialOpen:boolean;action:(data:FormData)=>Promise<import("@/lib/request-error").ActionResult|void>}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const placementPanel = useRef<HTMLElement>(null);
  const frame=useRef<HTMLIFrameElement>(null);
  const [query,setQuery]=useState("");
  const [start,setStart]=useState(""),[end,setEnd]=useState("");
  const [apps,setApps]=useState<AppSelection[]>([]);
  const [area,setArea]=useState("Outdoor");
  const [chosen,setChosen]=useState<Record<string,Placement[]>>({});
  const [active,setActive]=useState("");
  const [focus,setFocus]=useState<Placement|null>(null);
  const [result,setResult]=useState<{key:string;options:Option[];error?:boolean}>();
  const [retry,setRetry]=useState(0);
  const [showStatus,setShowStatus]=useState(true);
  const periodValid=(Date.parse(end)-Date.parse(start))/86400000>=25;
  const key=active && periodValid ? new URLSearchParams({bus:active,start,end}).toString() : "";
  const selected=chosen[active]??[];
  const options=result?.key===key?result.options:[];
  const filtered=buses.filter(b=>[b.no_polisi,b.hull_no,b.route,b.bus_type].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  useEffect(()=>{if(initialOpen) dialog.current?.showModal()},[initialOpen]);
  useEffect(()=>{
    if(!key)return;
    const controller=new AbortController();
    clientFetch("/api/bookings/placement-options?"+key,{signal:controller.signal,cache:"no-store"})
      .then(async r=>{if(!r.ok)throw Error();return r.json()})
      .then(options=>{if(!controller.signal.aborted)setResult({key,options})})
      .catch(()=>{if(!controller.signal.aborted)setResult({key,options:[],error:true})});
    return ()=>controller.abort();
  },[key,retry]);
  function locked(code:Placement){
    return !options.some(o=>o.code===code && !o.state) || (outdoor.includes(code) &&
      (code==="FULL_BODY"?selected.some(p=>p!==code && outdoor.includes(p)):selected.includes("FULL_BODY")));
  }
  function pick(code:Placement){
    if(!active || (!selected.includes(code) && locked(code)))return;
    setChosen({...chosen,[active]:selected.includes(code)?selected.filter(p=>p!==code):[...selected,code]});
    setFocus(code);
  }
  function paint(){
    (frame.current?.contentWindow as Model|null)?.paintSelection?.(selected.map(p=>PLACEMENTS[p]),focus?PLACEMENTS[focus]:null);
  }
  useEffect(()=>{paint()},[chosen,active,focus,area]);
  useEffect(()=>{
    function clicked(e:MessageEvent){
      if(e.origin===location.origin && e.source===frame.current?.contentWindow && e.data?.type==="booking-model-pick" && outdoor.includes(e.data.placement))pick(e.data.placement);
    }
    window.addEventListener("message",clicked);return ()=>window.removeEventListener("message",clicked);
  });
  function changePeriod(value:string,which:"start"|"end"){
    if (value === (which === "start" ? start : end)) return true;
    if ((count > 0 || apps.length > 0) && !window.confirm(
      "Ubah periode? Penempatan dan jadwal pembayaran perlu diisi ulang untuk memeriksa ketersediaan. Daftar bus tetap dipilih."
    )) return false;
    (which==="start"?setStart:setEnd)(value);setApps([]);
    setChosen(Object.fromEntries(Object.keys(chosen).map(id=>[id,[]])));setFocus(null);setResult(undefined);
    return true;
  }
  const ids=Object.keys(chosen);
  const count=Object.values(chosen).flat().length;
  const incomplete = ids.filter(id => !chosen[id].length);
  function completePlacement(id: string) {
    setActive(id);
    setFocus(null);
    if (area === "App") setArea("Outdoor");
    requestAnimationFrame(() => {
      placementPanel.current?.focus({preventScroll:true});
      placementPanel.current?.scrollIntoView({block:"nearest"});
    });
  }
  function toggleBus(id:string){
    const next={...chosen};
    if(id in next){delete next[id];if(active===id)setActive(Object.keys(next)[0]??"")}
    else {next[id]=[];setActive(id)}
    setChosen(next);setFocus(null);
  }
  return <><button className="btn primary" aria-haspopup="dialog" onClick={()=>dialog.current?.showModal()}><Plus size={16}/> Tambah branding</button>
    <dialog ref={dialog} className={styles.dialog} aria-labelledby="booking-title">
      <header><h2 id="booking-title">Tambah branding</h2><button type="button" className="btn ghost" onClick={()=>dialog.current?.close()}>Tutup</button></header>
      <ActionForm action={action}>
        <fieldset className={styles.fields}>
          <legend>Transaksi dan periode tayang</legend>
          <label>Nama brand<input name="brand_name" required/></label><label>Nama PT<input name="company_name"/></label>
          <label>Tanggal booking<input type="date" name="booking_date"/></label>
          <label>Status<select name="status">{BOOKING_STATUSES.map(s=><option key={s}>{s}</option>)}</select></label>
          <label>Tanggal mulai<input required type="date" name="start_date" value={start} onChange={e=>changePeriod(e.target.value,"start")}/></label>
          <label>Tanggal selesai<input required type="date" name="end_date" min={start} value={end} onChange={e=>changePeriod(e.target.value,"end")}/></label>
          <label className={styles.notes}>Keterangan<input name="notes"/></label>
        </fieldset>
        {start && end && !periodValid && <p role="alert" className="alert error">
          {end < start ? "Tanggal selesai mendahului tanggal mulai." : "Periode tayang minimal 26 hari termasuk hari pertama."}
        </p>}
          <div className={styles.tabs}>{["Outdoor","Indoor","App"].map(a=><button type="button" key={a} className={"btn "+(area===a?"primary":"ghost")} aria-pressed={area===a} onClick={()=>setArea(a)}>{a}</button>)}
          <label><input type="checkbox" checked={showStatus} onChange={e=>setShowStatus(e.target.checked)}/> Warna status</label></div>
        {area==="App"?<AppSimulator media={media} start={start} end={end} added={apps} showStatus={showStatus}
          onAdd={(choice,until)=>{
            if (until && !changePeriod(until,"end")) return false;
            setApps(choice ? [choice] : []);
            return true;
          }}/>:
        <div className={styles.layout}><section><h3>Bus · {ids.length} dipilih</h3><input type="search" aria-label="Cari bus" placeholder="Cari lambung, pelat, jalur…" value={query} onChange={e=>setQuery(e.target.value)}/>
          <button type="button" className="btn small ghost" disabled={!filtered.length} onClick={()=>{
            const next={...chosen};for(const b of filtered)next[b.id]??=[];setChosen(next);if(!active)setActive(filtered[0]?.id??"");
          }}>Pilih semua hasil</button>
          {!filtered.length && <p role="status">Tidak ada bus yang cocok.</p>}
          <div className={styles.list}>{filtered.map(b=><div key={b.id}><label><input type="checkbox" checked={b.id in chosen} onChange={()=>toggleBus(b.id)}/>{b.hull_no??b.no_polisi} · {b.route??b.no_polisi}</label>
            {b.id in chosen&&<button type="button" className="btn small" aria-pressed={active===b.id} onClick={()=>completePlacement(b.id)}>Atur ({chosen[b.id].length})</button>}</div>)}</div>
        </section><section tabIndex={-1} ref={placementPanel} aria-label="Atur penempatan"><h3>Penempatan {active && "· "+buses.find(b=>b.id===active)?.no_polisi}</h3>

          {area==="Outdoor" && <iframe ref={frame} className={styles.model} title="Bus medium 3D · seret untuk memutar" src="/booking-model/index.html" onLoad={paint}/>}
          {!active?<p>Pilih bus untuk mengatur penempatan.</p>:!periodValid?<p>Isi periode minimal 26 hari untuk melihat ketersediaan dan harga.</p>:result?.key!==key?<p role="status">Memuat penempatan…</p>:result.error?<button type="button" className="btn" onClick={()=>setRetry(retry+1)}>Gagal memuat. Coba lagi</button>:null}
          <div className={styles.cards}>{(area==="Outdoor"?outdoor:Object.keys(indoor) as Placement[]).map(code=>{
            const option=options.find(o=>o.code===code);
            const Icon=indoor[code as keyof typeof indoor];
            return <button key={code} type="button" aria-pressed={selected.includes(code)} disabled={!selected.includes(code)&&locked(code)} onClick={()=>pick(code)} data-state={showStatus&&option?(option.state??"empty"):"off"}>
              {Icon&&<Icon size={20}/>}<strong>{PLACEMENTS[code]}</strong>{option&&<><span>{option.state?({live:"Berjalan",ending:"Akan habis ≤ 30 hari",booked:"Booking"}[option.state]+" · "+option.material):"Kosong"}</span><small>{option.price?formatRupiah(option.price):"Tarif belum tersedia"}</small></>}
            </button>})}</div>
        </section></div>}
        {Object.entries(chosen).map(([id,slots])=><div className={styles.summary} key={id}><b>{buses.find(b=>b.id===id)?.no_polisi}</b> · {slots.map(p=>PLACEMENTS[p]).join(", ")||<button type="button" className="btn small ghost" onClick={()=>completePlacement(id)}>Pilih penempatan</button>}
          {slots.map(p=><input key={p} type="hidden" name="bus_placements" value={id+":"+p}/>)}</div>)}
        {apps.map(app=><div key={app.package} className={styles.summary}><b>{appLabels[app.package]}</b> · {app.months} bulan
          <input type="hidden" name="app_package" value={app.package}/><input type="hidden" name="app_months" value={app.months}/>
          <input type="hidden" name="app_gross" value={app.gross??""}/>
        </div>)}
        {(count>0||apps.length>0)&&<PaymentPlan slots={[...Object.entries(chosen).flatMap(([id,slots])=>slots.map(p=>({
          key:id+":"+p,label:(buses.find(b=>b.id===id)?.no_polisi??"")+" · "+PLACEMENTS[p]
        }))),...apps.map(a=>({key:"app_"+a.package,label:appLabels[a.package]}))]}/>}
        <footer>
          <div role="status"><span>{ids.length} bus · {count} penempatan bus{apps.length>0&&" · "+apps.length+" paket App"}</span>
            {!periodValid && <small>Lengkapi periode tayang.</small>}
            {periodValid && incomplete.length > 0 &&
              <button type="button" className="btn ghost small" onClick={()=>completePlacement(incomplete[0])}>
                Lengkapi {incomplete.length} bus
              </button>}
            {periodValid && !ids.length && !apps.length && <small>Pilih bus atau iklan App.</small>}
          </div>
          <button className="btn primary" disabled={(!count&&!apps.length)||incomplete.length>0||!periodValid}>Simpan transaksi</button>
        </footer>
      </ActionForm>
    </dialog></>;
}
