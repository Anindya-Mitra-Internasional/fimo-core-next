"use client";
import {useEffect,useRef,useState} from "react";
import {formatRupiah} from "@/lib/branding";

type Slot={key:string;label:string};
const rupiah=(raw:string)=>/^\d+$/.test(raw)?BigInt(raw):BigInt(0);

export function PaymentPlan({slots}:{slots:Slot[]}) {
  const [values,setValues]=useState<Record<string,string>>({});
  const [count,setCount]=useState(1);
  const [amounts,setAmounts]=useState<Record<number,string>>({});
  const total=slots.reduce((sum,s)=>sum+rupiah(values[s.key]??""),BigInt(0));
  const indices=Array.from({length:count},(_,i)=>i);
  const remaining=count===1?BigInt(0):indices.reduce((n,i)=>n-rupiah(amounts[i]??""),total);
  const countInput=useRef<HTMLInputElement>(null);
  useEffect(()=>{
    countInput.current?.setCustomValidity(remaining===BigInt(0)?"":"Jumlah seluruh termin harus sama dengan nilai branding.");
  },[remaining]);
  return <fieldset><legend>Jadwal pembayaran sesuai PKS</legend>
    {slots.map(s=><label key={s.key}>{s.label} · Nilai sesuai PKS sebelum PPN (Rp)
      <input name={'value_'+s.key} inputMode="numeric" pattern="[1-9][0-9]{0,15}" required value={values[s.key]??''}
        onChange={e=>setValues({...values,[s.key]:e.target.value})}/></label>)}
    <p>Nilai branding <strong>{formatRupiah(String(total))}</strong></p>
    <label>Jumlah pembayaran<input ref={countInput} type="number" min="1" max="120" required value={count||''}
      onChange={e=>setCount(Math.max(0,Math.min(120,Math.floor(Number(e.target.value))||0)))}/></label>
    {indices.map(i=><div key={i} style={{display:'flex',gap:10,flexWrap:'wrap',alignItems:'end'}}>
      <strong>Termin {i+1}</strong><label>Jatuh tempo sesuai PKS<input type="date" name="due" required/></label>
      <label>Pokok termin (Rp)<input name="principal" inputMode="numeric" pattern="[1-9][0-9]{0,17}" required
        readOnly={count===1} value={count===1?String(total):amounts[i]??''}
        onChange={e=>setAmounts({...amounts,[i]:e.target.value})}/></label>
    </div>)}
    {count > 1 && <p role="status" className={remaining === BigInt(0) ? "alert ok" : "alert warn"}>
      {remaining === BigInt(0) ? "Alokasi termin sesuai nilai branding." :
        remaining > BigInt(0) ? "Sisa alokasi " + formatRupiah(String(remaining)) :
          "Alokasi melebihi nilai branding sebesar " + formatRupiah(String(-remaining))}
    </p>}
  </fieldset>;
}
