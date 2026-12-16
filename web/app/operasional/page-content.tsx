import {apiRequest} from '@/lib/bus';
import {withRequestFeedback} from '@/lib/page-feedback';
import {requireContext} from '@/lib/platform';
import Summary from './Summary';

type Params={searchParams:Promise<{periode?:string}>};
export function operationalPage(page:'bus'|'transaksi'){
  return withRequestFeedback(async function Page({searchParams}:Params){
    const actor=await requireContext('operasional.view');
    const {periode}=await searchParams;
    const response=await apiRequest('/operasional'+(periode?'?periode='+encodeURIComponent(periode):''));
    return <Summary key={periode??'latest'} page={page} data={await response.json()} canRefresh={actor.permissions.includes('operasional.refresh')}/>;
  });
}
