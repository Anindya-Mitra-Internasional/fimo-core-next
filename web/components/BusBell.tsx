'use client';
import { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, X } from 'lucide-react';

export function BusBell() {
  const [open,setOpen]=useState(false);
  const ref=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if(!open) return;
    const outside=(e:MouseEvent)=>{if(!ref.current?.contains(e.target as Node)) setOpen(false);};
    const escape=(e:KeyboardEvent)=>{if(e.key==='Escape') setOpen(false);};
    document.addEventListener('mousedown',outside);
    document.addEventListener('keydown',escape);
    return ()=>{document.removeEventListener('mousedown',outside);document.removeEventListener('keydown',escape);};
  },[open]);
  return <div ref={ref} className="notification-center">
    <button className="notification-bell" aria-label="Notifikasi" aria-expanded={open} onClick={()=>setOpen(!open)}><Bell size={19}/></button>
    {open && <div className="notification-popover"><header><strong>Notifikasi</strong><div>
      <button disabled title="Tandai semua dibaca"><CheckCheck size={16}/></button>
      <button title="Tutup" onClick={()=>setOpen(false)}><X size={16}/></button></div></header>
      <p className="notification-empty">Belum ada notifikasi.</p>
      <span className="notification-all" aria-disabled="true">Lihat semua notifikasi</span>
    </div>}
  </div>;
}
