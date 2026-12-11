'use client';
import {useEffect} from 'react';
import {showRejection} from '@/lib/client-request';
import type {RequestFailure} from '@/lib/request-error';
export default function AccessNotice({error}:{error:RequestFailure}){
  useEffect(()=>showRejection(error),[error]);
  return <section className="card"><p>Halaman belum dapat dibuka.</p><button className="btn secondary" onClick={()=>showRejection(error)}>Lihat penjelasan</button> <a className="btn secondary" href="/home">Home</a></section>;
}
