'use server';
import {redirect} from 'next/navigation';
import {apiRequest} from '@/lib/bus';

async function save(path:string,ok:string,body?:BodyInit,method='POST') {
  const result=await apiRequest('/branding/'+path,{method,body});
  if(!result.ok) {
    const error=await result.json().catch(()=>({}));
    redirect('/branding/documents?'+new URLSearchParams({error:result.status===409?'duplikat':'gagal',msg:String(error.message??'')}));
  }
  redirect('/branding/documents?ok='+ok);
}
export async function record(form:FormData) {
  return save('clients','record-dibuat',JSON.stringify({brand_name:form.get('brand_name'),company_name:form.get('company_name')}));
}
export async function upload(form:FormData) {
  form.delete('_action');
  return save('documents','dokumen-diunggah',form);
}
export async function photo(form:FormData) {
  return save('photos','foto-diunggah',form);
}
export async function remove(id:string) {
  return save('documents/'+id,'dokumen-dihapus',undefined,'DELETE');
}

export async function createNota(form:FormData){
  const values=Object.fromEntries([...form].filter(([k,v])=>!k.startsWith('$') && typeof v==='string' && v!==''));
  return save('nota','nota-dibuat',JSON.stringify(values));
}
export async function mutateNota(id:string,action:'sign'|'final'|'delete'|'replace'|'edit',form:FormData){
  if(action==='replace')return save('nota','nota-dibuat',JSON.stringify({replaces:id}));
  if(action==='edit')return save('nota/'+id,'nota-diubah',JSON.stringify(Object.fromEntries([...form].filter(([k])=>!k.startsWith('$')))),'PATCH');
  return save('nota/'+id+(action==='delete'?'':'/'+action),action==='sign'?'nota-ditandatangani':action==='final'?'nota-final':'nota-dihapus',undefined,action==='delete'?'DELETE':'POST');
}
