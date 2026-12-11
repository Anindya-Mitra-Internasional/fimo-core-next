'use client';
import {failureMessage,responseFailure,type RequestFailure} from './request-error';
export class ClientRejection extends Error {}
export const rejectionEvent='fimo:request-rejected';
let pendingFailure:RequestFailure|null=null;
export function takePendingFailure(){const error=pendingFailure;pendingFailure=null;return error;}
export function showRejection(error:RequestFailure){pendingFailure=error;window.dispatchEvent(new CustomEvent(rejectionEvent,{detail:error}));}
export async function clientFetch(input:RequestInfo|URL,init?:RequestInit):Promise<Response>{
  const response=await fetch(input,init);
  if(!response.ok){
    const failure=await responseFailure(response);showRejection(failure);throw new ClientRejection(failure.message);
  }
  // Legacy form endpoints redirect validation failures, including 428, to ?err=.
  const url=new URL(response.url,window.location.origin);
  if(response.redirected&&(url.searchParams.has('err')||url.searchParams.has('error'))){
    const authErrors:Record<string,string>={invalid:'Username atau kata sandi salah.',limited:'Terlalu banyak percobaan. Tunggu 15 menit lalu coba lagi.',lama:'Kata sandi lama salah.',pendek:'Kata sandi baru minimal 6 karakter.',beda:'Konfirmasi kata sandi tidak cocok.',sama:'Kata sandi baru harus berbeda dari kata sandi lama.'};
    const message=url.searchParams.get('err')||authErrors[url.searchParams.get('error')||'']||'Permintaan ditolak. Periksa isian Anda.';
    const status=message==='Password wajib diganti.'?428:400;
    showRejection({status,message:status===428?failureMessage(status):message});throw new ClientRejection(message);
  }
  return response;
}
