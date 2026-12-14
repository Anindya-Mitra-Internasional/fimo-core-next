import type {ReactNode} from 'react';
import {headers} from 'next/headers';
import {redirect} from 'next/navigation';
import {RequestError} from './request-error';
import AccessNotice from '@/components/AccessNotice';
// Only the rejected content is replaced. The API still performs every authorization check.
export function withRequestFeedback<P>(render:(props:P)=>Promise<ReactNode>){
  return async function ProtectedContent(props:P){
    try{return await render(props);}catch(error){
      // A direct page load has no draft to preserve. Keep in-app recovery on the current tab.
      if(error instanceof RequestError && error.status===401){
        const request=await headers();
        if(!request.has('rsc') && !request.has('next-action'))redirect('/login');
      }
      if(error instanceof RequestError)return <AccessNotice error={{status:error.status,message:error.message}}/>;
      throw error;
    }
  };
}
