'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { busRequest } from '@/lib/bus';

async function save(method:string, id:string, form:FormData) {
  const attributes=Object.fromEntries([...form].filter(([key])=>!key.startsWith('$ACTION_')));
  const response=await busRequest(id ? '/'+encodeURIComponent(id) : '',{
    method,body:method==='DELETE' ? undefined : JSON.stringify(attributes),
  });
  const success=method==='POST' ? 'bus-dibuat' : method==='PATCH' ? 'bus-diubah' : 'bus-dihapus';
  const error=response.status===409 ? (method==='DELETE' ? 'gagal-hapus' : 'duplikat') : 'gagal';
  redirect('/branding/buses?'+(response.ok ? 'ok='+success : 'error='+error));
}
export async function createBus(form:FormData) { await save('POST','',form); }
export async function editBus(id:string,form:FormData) { await save('PATCH',id,form); }
export async function deleteBus(id:string,form:FormData) { await save('DELETE',id,form); }

export async function leaveBusSession() {
  const response=await busRequest('/session',{method:'DELETE'});
  if (!response.ok) throw new Error('Gagal mengakhiri sesi.');
  (await cookies()).delete('fimo_session');
  redirect('/branding/buses');
}
