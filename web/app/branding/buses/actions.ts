'use server';
import { cookies } from 'next/headers';
import {actionRedirect as redirect,runAction} from '@/lib/action-result';
import { busRequest } from '@/lib/bus';

async function save(method:string, id:string, form:FormData) {
  const attributes=Object.fromEntries([...form].filter(([key])=>!key.startsWith('$ACTION_')));
  const response=await busRequest(id ? '/'+encodeURIComponent(id) : '',{
    method,body:method==='DELETE' ? undefined : JSON.stringify(attributes),
  });
  const success=method==='POST' ? 'bus-dibuat' : method==='PATCH' ? 'bus-diubah' : 'bus-dihapus';
  redirect('/branding/buses?'+('ok='+success));
}
export async function createBus(form:FormData) {
return runAction(async()=>{ await save('POST','',form); });
}
export async function editBus(id:string,form:FormData) {
return runAction(async()=>{ await save('PATCH',id,form); });
}
export async function deleteBus(id:string,form:FormData) {
return runAction(async()=>{ await save('DELETE',id,form); });
}

export async function leaveBusSession() {
return runAction(async()=>{
  const response=await busRequest('/session',{method:'DELETE'});
  if (!response.ok) throw new Error('Gagal mengakhiri sesi.');
  (await cookies()).delete('fimo_session');
  redirect('/branding/buses');
});
}
