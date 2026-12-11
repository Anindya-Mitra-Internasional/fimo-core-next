import {RequestError,failureMessage} from './request-error';
import {staffContext} from './bus';

export async function requireContext(permission:string){
  const actor=await staffContext();
  if(!actor.permissions.includes(permission))throw new RequestError(403,failureMessage(403,permission));
  return actor;
}

import {apiRequest,type Bus} from './bus';
import {APPLICATIONS,DOCUMENTS} from '@/components/workspace/catalog';
interface SearchGroup{key:string;label:string;hits:{title:string;subtitle?:string;href:string}[]}
interface Spotlight{bus:Bus;bookings:{brand_name:string;company_name:string|null;start_date:string;end_date:string;status:string}[]}
export async function results(q:string){
  const staff=await requireContext('platform.search.view');
  const result=await apiRequest('/search?q='+encodeURIComponent(q));
  if(!result.ok)throw new Error('Gagal memuat pencarian.');
  const data=await result.json() as {groups:SearchGroup[];spotlight:Spotlight|null};
  if(q.length>=2){
    const matches=(values:string[])=>values.join(' ').toLowerCase().includes(q.toLowerCase());
    const apps=staff.permissions.includes('workspace.applications')?APPLICATIONS.filter(a=>staff.permissions.includes('workspace.app.'+a.icon)&&matches([a.name,a.description])):[];
    const docs=staff.permissions.includes('workspace.drive')?DOCUMENTS.filter(d=>staff.permissions.includes('workspace.drive.'+d.slug)&&matches([d.title,d.description])):[];
    const hits=[...apps.map(a=>({title:a.name,subtitle:a.category,href:'/workspace/applications'})),...docs.map(d=>({title:d.title,subtitle:d.category,href:'/workspace/drive'}))];
    if(hits.length)data.groups.push({key:'workspace',label:'Workspace',hits});
  }
  return data;
}
