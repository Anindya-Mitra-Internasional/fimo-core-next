'use client';
import {useEffect,useRef,useState} from 'react';
import {rejectionEvent,takePendingFailure} from '@/lib/client-request';
import type {RequestFailure} from '@/lib/request-error';
export default function RequestFeedback(){
  const [error,setError]=useState<RequestFailure|null>(null);
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const rejected=()=>{const failure=takePendingFailure();if(failure)setError(failure);};
    window.addEventListener(rejectionEvent,rejected);rejected();
    return ()=>window.removeEventListener(rejectionEvent,rejected);
  },[]);
  useEffect(()=>{if(error&&!dialog.current?.open)dialog.current?.showModal();},[error]);
  return <dialog ref={dialog} className="modal-card request-feedback" aria-labelledby="request-feedback-title" onKeyDown={event=>event.stopPropagation()} onClose={()=>setError(null)}>
    <h2 id="request-feedback-title">{error?.status===401?'Sesi berakhir':error?.status===428?'Ganti kata sandi':'Permintaan belum dapat dilanjutkan'}</h2>
    <p>{error?.message}</p>
    {(error?.status===401||error?.status===428)&&<p className="muted">Selesaikan di tab baru, lalu kembali ke tab ini dan coba lagi. Jangan muat ulang halaman ini.</p>}
    <div className="modal-actions">
      <button type="button" className="btn secondary" onClick={()=>dialog.current?.close()}>Tutup</button>
      {error?.status===401&&<a className="btn primary" href="/login" target="_blank" rel="noopener noreferrer">Login ulang</a>}
      {error?.status===428&&<a className="btn primary" href="/change-password?forced=1" target="_blank" rel="noopener noreferrer">Ganti kata sandi</a>}
    </div>
  </dialog>;
}
