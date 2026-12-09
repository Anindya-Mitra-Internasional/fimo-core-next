import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect, forbidden } from 'next/navigation';

export interface Bus {
  id:string; no_polisi:string; fleet_no:string|null; hull_no:string|null;
  operator:string|null; route:string|null; bus_type:string|null;
  media_bus:string|null; color:string|null; body_maker:string|null;
}
export interface Staff { id:string; username:string; display_name:string; role:string; permissions:string[] }

export async function apiRequest(path='',init:RequestInit={}) {
  const token=(await cookies()).get('fimo_session')?.value;
  if (!token) redirect('/login');
  const response=await fetch((process.env.API_INTERNAL_URL || 'http://127.0.0.1:3001')+'/api'+path,{
    ...init, cache:'no-store', headers:{
      cookie:'fimo_session='+encodeURIComponent(token),
      origin:process.env.WEB_ORIGIN || 'http://localhost:3000',
      ...(init.body instanceof FormData?{}:{'content-type':'application/json'}),
    },
  });
  if (response.status===401) redirect('/login');
  if (response.status===428) redirect('/change-password?forced=1');
  if (response.status===403) forbidden();
  return response;
}
export function busRequest(path='',init:RequestInit={}) { return apiRequest('/buses'+path,init); }
export const staffContext=cache(async ():Promise<Staff>=>{
  const response=await apiRequest('/session');
  if (!response.ok) throw new Error('Gagal membaca akses staf.');
  return response.json();
});
