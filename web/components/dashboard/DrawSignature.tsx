"use client";
import ActionForm from '@/components/ActionForm';

import { useEffect,useRef,useState } from "react";
import SignaturePad from "signature_pad";

export default function DrawSignature({userId}:{userId:string}) {
  const canvas=useRef<HTMLCanvasElement>(null);
  const pad=useRef<SignaturePad|null>(null);
  const input=useRef<HTMLInputElement>(null);
  const [open,setOpen]=useState(false);
  const [error,setError]=useState("");
  useEffect(()=>{
    if (!open || !canvas.current) return;
    const el=canvas.current;
    const ratio=Math.max(window.devicePixelRatio || 1,1);
    el.width=Math.round(el.clientWidth*ratio);
    el.height=Math.round(el.clientHeight*ratio);
    el.getContext("2d")?.scale(ratio,ratio);
    pad.current=new SignaturePad(el);
    return ()=>{pad.current?.off();pad.current=null;};
  },[open]);
  return <div><button type="button" className="btn ghost small" aria-expanded={open}
    onClick={()=>{setOpen(!open);setError("");}}>{open?"Tutup":"Gambar TTD"}</button>
    {open && <ActionForm action={"/api/admin/users/"+userId} method="post" encType="multipart/form-data"
      prepare={async ()=>{
        if(!pad.current || pad.current.isEmpty()){setError("Gambar tanda tangan terlebih dahulu.");return false;}
        const blob=await new Promise<Blob|null>(resolve=>canvas.current?.toBlob(resolve,"image/png"));
        if(!blob || !input.current){setError("Gagal membaca tanda tangan.");return false;}
        const files=new DataTransfer();
        files.items.add(new File([blob],"tanda-tangan.png",{type:"image/png"}));
        input.current.files=files.files;
        return true;
      }}>
      <input type="hidden" name="action" value="signature"/><input type="file" hidden ref={input} name="file"/>
      <canvas ref={canvas} aria-label="Area gambar tanda tangan" style={{display:"block",width:"min(280px,70vw)",height:125,background:"white",border:"1px solid #aaa",touchAction:"none"}}/>
      <button type="button" className="btn ghost small" onClick={()=>{pad.current?.clear();setError("");}}>Ulangi</button>
      <button className="btn primary small">Simpan TTD</button>{error && <p role="alert">{error}</p>}
    </ActionForm>}</div>;
}
