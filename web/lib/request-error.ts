export type RequestFailure = {status:number; message:string};
export type ActionResult = {error?:RequestFailure; redirect?:string};
export type FormAction = (form:FormData)=>Promise<ActionResult|void>;
export class RequestError extends Error {
  constructor(public status:number,message:string){super(message);this.name='RequestError';}
}
export function failureMessage(status:number,permission?:string):string {
  if(status===401)return 'Sesi berakhir, silakan login ulang. Isian Anda tetap tersimpan di halaman ini.';
  if(status===428)return 'Kata sandi wajib diganti dulu (login pertama atau setelah reset). Isian Anda tetap tersimpan di halaman ini.';
  if(status===403)return `Akun ini belum memiliki akses${permission?' '+permission:''}, atau modul sedang dinonaktifkan. Minta admin memeriksa izin dan status modul.`;
  return 'Perubahan belum berhasil disimpan. Periksa isian lalu coba lagi.';
}
export async function responseFailure(response:Response):Promise<RequestFailure>{
  const data=await response.clone().json().catch(()=>null);
  const message=[401,403,428].includes(response.status)?failureMessage(response.status):
    typeof data?.message==='string'?data.message:failureMessage(response.status);
  return {status:response.status,message};
}
