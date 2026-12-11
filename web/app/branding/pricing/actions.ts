'use server';
import {actionRedirect as redirect,runAction} from '@/lib/action-result';
import {RequestError} from '@/lib/request-error';
import { apiRequest } from '@/lib/bus';

export async function publishPricing(form:FormData) {
return runAction(async()=>{
  let entries:unknown;
  try {
    // Preserve the input token, including amounts outside JS's safe integer range.
    entries=JSON.parse(String(form.get('entries')??''),(_key,value,ctx?:{source?:string})=>
      typeof value==='number' ? ctx?.source : value);
  } catch {
    throw new RequestError(400,'Format JSON tarif tidak valid. Perbaiki isian lalu coba lagi.');
  }
  const response=await apiRequest('/pricing/versions',{
    method:'POST', body:JSON.stringify({entries,ppnEnabled:form.get('ppn_enabled')==='on'}),
  });
  const {version}=await response.json();
  redirect('/branding/pricing?ok=pricing-v'+version);
});
}

export async function publishPenalties(form:FormData) {
return runAction(async()=>{
  const body=Object.fromEntries(['effective','outdoor','indoor','app'].map(k=>[k,form.get(k)]));
  const response=await apiRequest('/pricing/penalties',{method:'POST',body:JSON.stringify(body)});
  redirect('/branding/pricing?tab=denda&'+'ok=denda');
});
}

export async function saveAppPrices(form:FormData){
return runAction(async()=>{
  const rows=['HOME_SLIDE','POPUP','HOME_POPUP'].flatMap(pkg=>[1,3,6,12].map(months=>({
    package:pkg,months,gross:form.get(pkg+months)?Number(form.get(pkg+months)):null
  })));
  const res=await apiRequest('/pricing/app',{method:'POST',body:JSON.stringify(rows)});
  redirect('/branding/pricing?tab=app&'+'ok=tarif');
});
}
