'use server';
import {actionRedirect as redirect,runAction} from '@/lib/action-result';
import {apiRequest} from '@/lib/bus';

function fields(form:FormData) {
  const value=(key:string)=>String(form.get(key)??'');
  return {brand_name:value('brand_name'),company_name:value('company_name')||null,start_date:value('start_date'),
    end_date:value('end_date'),booking_date:value('booking_date')||null,notes:value('notes')||null};
}
async function mutate(path:string,method:string,body?:unknown) {
  const r=await apiRequest('/bookings'+path,{method,body:body===undefined?undefined:JSON.stringify(body)});
  const data=await r.json();
  return data;
}
export async function createBooking(form:FormData) {
return runAction(async()=>{
  const members=form.getAll('bus_placements').map(v=>{const [bus_id,placement]=String(v).split(':');return {bus_id,placement};});
  const principal=form.getAll('principal');
  const plan={values:members.map(m=>form.get('value_'+m.bus_id+':'+m.placement)),
    installments:form.getAll('due').map((due,i)=>({due,principal:principal[i]}))};
  const apps=form.has('app_package')?[{package:form.get('app_package'),months:Number(form.get('app_months')),
    gross:form.get('app_gross')?Number(form.get('app_gross')):null,value:form.get('value_app_'+form.get('app_package'))}]:[];
  const data=await mutate('','POST',{...fields(form),status:form.get('status'),members,plan,apps});
  const warning=data.details.find((d:{warning:string|null})=>d.warning)?.warning;
  const query=new URLSearchParams({ok:warning?'booking-tanpa-harga':'booking-dibuat',msg:'Nomor Referensi '+data.reference_no+' — '+new Set(members.map(m=>m.bus_id)).size+' bus · '+members.length+' penempatan bus'+(apps.length?' · '+apps.length+' paket App':'')});
  if(warning)query.set('warn',warning);
  redirect('/branding/bookings?'+query);
});
}
export async function editBooking(id:string,form:FormData){
return runAction(async()=>{
  await mutate('/'+id,'PATCH',{...fields(form),bus_id:form.get('bus_id'),placement:form.get('placement')});
  redirect('/branding/bookings?ok=booking-diubah');
});
}
export async function deleteBooking(id:string){
return runAction(async()=>{
  await mutate('/'+id,'DELETE');
  redirect('/branding/bookings?ok=booking-dihapus');
});
}
export async function groupStatus(id:string,form:FormData){
return runAction(async()=>{
  await mutate('/'+id+'/group-status','POST',{status:form.get('status')});
  redirect('/branding/bookings?ok=status-referensi-diubah');
});
}
