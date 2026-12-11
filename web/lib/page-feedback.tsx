import type {ReactNode} from 'react';
import {RequestError} from './request-error';
import AccessNotice from '@/components/AccessNotice';
// Only the rejected content is replaced. The API still performs every authorization check.
export function withRequestFeedback<P>(render:(props:P)=>Promise<ReactNode>){
  return async function ProtectedContent(props:P){
    try{return await render(props);}catch(error){
      if(error instanceof RequestError)return <AccessNotice error={{status:error.status,message:error.message}}/>;
      throw error;
    }
  };
}
