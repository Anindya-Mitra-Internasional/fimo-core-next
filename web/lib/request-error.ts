export type RequestFailure = {status:number; message:string};
export type ActionResult = {error?:RequestFailure; redirect?:string};
export type FormAction = (form:FormData)=>Promise<ActionResult|void>;
export class RequestError extends Error {
  constructor(public status:number,message:string){super(message);this.name='RequestError';}
}
export function failureMessage(status:number,permission?:string):string {
  if(status===401)return 'Sesi berakhir, silakan login ulang. Isian Anda tetap tersimpan di halaman ini.';
  if(status===428)return 'Kata sandi wajib diganti dulu (login pertama atau setelah reset). Isian Anda tetap tersimpan di halaman ini.';
  if(status===403)return permission ? `Izin ${permission} tidak aktif untuk akun Anda. Minta admin memeriksa akses ini.` : 'Server menolak tindakan ini tanpa memberikan alasan khusus. Minta admin memeriksa permintaan ini.';
  return 'Perubahan belum berhasil disimpan. Periksa isian lalu coba lagi.';
}
export async function responseFailure(response:Response):Promise<RequestFailure>{
  const data=await response.clone().json().catch(()=>null);
  const detail=typeof data?.message==='string' ? data.message : '';
  const message=detail==='Origin tidak sesuai.'
    ? 'Alamat situs tidak sesuai dengan konfigurasi server. Minta pengelola memeriksa WEB_ORIGIN.'
    : [401,428].includes(response.status) || !detail || detail==='Forbidden' || response.status>=500
      ? failureMessage(response.status) : detail;
  return {status:response.status,message};
}
