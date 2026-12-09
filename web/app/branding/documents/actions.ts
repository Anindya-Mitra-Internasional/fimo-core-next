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
