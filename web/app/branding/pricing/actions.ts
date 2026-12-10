'use server';
import { redirect } from 'next/navigation';
import { apiRequest } from '@/lib/bus';

export async function publishPricing(form:FormData) {
  let entries:unknown;
  try {
    // Preserve the input token, including amounts outside JS's safe integer range.
    entries=JSON.parse(String(form.get('entries')??''),(_key,value,ctx?:{source?:string})=>
      typeof value==='number' ? ctx?.source : value);
  } catch {
    redirect('/branding/pricing?error=json');
  }
  const response=await apiRequest('/pricing/versions',{
    method:'POST', body:JSON.stringify({entries,ppnEnabled:form.get('ppn_enabled')==='on'}),
  });
  if(!response.ok) redirect('/branding/pricing?error='+(response.status===409?'duplicate':response.status===400?'json':'gagal'));
  const {version}=await response.json();
  redirect('/branding/pricing?ok=pricing-v'+version);
}

export async function publishPenalties(form:FormData) {
  const body=Object.fromEntries(['effective','outdoor','indoor'].map(k=>[k,form.get(k)]));
  const response=await apiRequest('/pricing/penalties',{method:'POST',body:JSON.stringify(body)});
  redirect('/branding/pricing?tab=denda&'+(response.ok?'ok=denda':'error=denda'));
}
