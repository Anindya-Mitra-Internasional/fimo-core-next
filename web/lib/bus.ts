import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import {RequestError,failureMessage,responseFailure} from './request-error';

export interface Bus {
  id:string; no_polisi:string; fleet_no:string|null; hull_no:string|null;
  operator:string|null; route:string|null; bus_type:string|null;
  media_bus:string|null; color:string|null; body_maker:string|null;
}
export interface Staff { id:string; username:string; display_name:string; role:string; permissions:string[] }

export async function apiRequest(path='',init:RequestInit={}) {
  const token=(await cookies()).get('fimo_session')?.value;
  if (!token) throw new RequestError(401,failureMessage(401));
  const response=await fetch((process.env.API_INTERNAL_URL || 'http://127.0.0.1:3001')+'/api'+path,{
    ...init, cache:'no-store', headers:{
      cookie:'fimo_session='+encodeURIComponent(token),
      // Preserve the browser Origin on server actions. Nest validates it against
      // its own WEB_ORIGIN. Never fabricate a trusted value for a missing header.
      origin:(await headers()).get('origin') ?? '',
      ...(init.body instanceof FormData?{}:{'content-type':'application/json'}),
    },
  });
  if (!response.ok) {
    const error=await responseFailure(response);
    throw new RequestError(error.status,error.message);
  }
  return response;
}
export function busRequest(path='',init:RequestInit={}) { return apiRequest('/buses'+path,init); }
export const staffContext=cache(async ():Promise<Staff>=>{
  const response=await apiRequest('/session');
  if (!response.ok) throw new Error('Gagal membaca akses staf.');
  return response.json();
});
