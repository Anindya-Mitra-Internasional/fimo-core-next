'use server';
import {actionRedirect as redirect,runAction} from '@/lib/action-result';
import {apiRequest} from '@/lib/bus';

async function save(path:string,ok:string,body?:BodyInit,method='POST') {
  await apiRequest('/branding/'+path,{method,body});
  redirect('/branding/documents?ok='+ok);
}
export async function record(form:FormData) {
return runAction(async()=>{
  return save('clients','record-dibuat',JSON.stringify({brand_name:form.get('brand_name'),company_name:form.get('company_name')}));
});
}
export async function upload(form:FormData) {
return runAction(async()=>{
  form.delete('_action');
  return save('documents','dokumen-diunggah',form);
});
}
export async function photo(form:FormData) {
return runAction(async()=>{
  return save('photos','foto-diunggah',form);
});
}
export async function remove(id:string) {
return runAction(async()=>{
  return save('documents/'+id,'dokumen-dihapus',undefined,'DELETE');
});
}

export async function createNota(form:FormData){
return runAction(async()=>{
  const values=Object.fromEntries([...form].filter(([k,v])=>!k.startsWith('$') && typeof v==='string' && v!==''));
  return save('nota','nota-dibuat',JSON.stringify(values));
});
}
export async function mutateNota(id:string,action:'sign'|'final'|'delete'|'replace'|'edit',form:FormData){
return runAction(async()=>{
  if(action==='replace')return save('nota','nota-dibuat',JSON.stringify({replaces:id}));
  if(action==='edit')return save('nota/'+id,'nota-diubah',JSON.stringify(Object.fromEntries([...form].filter(([k])=>!k.startsWith('$')))),'PATCH');
  return save('nota/'+id+(action==='delete'?'':'/'+action),action==='sign'?'nota-ditandatangani':action==='final'?'nota-final':'nota-dihapus',undefined,action==='delete'?'DELETE':'POST');
});
}
