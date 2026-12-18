import {notFound} from 'next/navigation';
import {apiRequest} from '@/lib/bus';
import {withRequestFeedback} from '@/lib/page-feedback';
import {requireContext} from '@/lib/platform';
import Website from '../Website';

export default withRequestFeedback(async function Page({params,searchParams}:{params:Promise<{section:string}>;searchParams:Promise<{jenis?:string}>}){
  const {section}=await params;
  if(!['ringkasan','konten','rute','publikasi'].includes(section))notFound();
  await requireContext('cms.view');
  const response=await apiRequest('/cms');
  const start=(await searchParams).jenis; return <Website start={start} key={section+start} section={section} initial={await response.json()}/>;
});
