'use client';
import {useRef,useState,type ComponentProps} from 'react';
import {checkNavigation} from '@/lib/navigation-action';
import {useRouter} from 'next/navigation';
import {clientFetch,showRejection,ClientRejection} from '@/lib/client-request';
import {responseFailure,type FormAction} from '@/lib/request-error';
type Props=Omit<ComponentProps<'form'>,'action'> & {action?:string|FormAction;prepare?:(form:HTMLFormElement)=>Promise<boolean>};
export default function ActionForm({action,method,onSubmit,prepare,children,...props}:Props){
  const router=useRouter(),busy=useRef(false);const [pending,setPending]=useState(false);
  return <form {...props} method={typeof action==='string'?method:undefined} action={typeof action==='string'?action:undefined} aria-busy={pending} onSubmit={async event=>{
    onSubmit?.(event);if(event.defaultPrevented)return;
    if(method==='dialog')return;
    event.preventDefault();if(busy.current)return;
    const form=event.currentTarget;
    const submitter=(event.nativeEvent as SubmitEvent).submitter;

    busy.current=true;setPending(true);
    try{
      if(prepare&&!(await prepare(form)))return;
      const data=new FormData(form,submitter);
      if(typeof action==='function'){
        const result=await action(data);
        if(result?.error){showRejection(result.error);return;}
        if(result?.redirect)router.push(result.redirect);
        else router.refresh();
      }else if((method??'get').toLowerCase()==='get'){
        const url=new URL(action||location.pathname,location.origin);
        url.search=new URLSearchParams([...data].filter((entry):entry is [string,string]=>typeof entry[1]==='string')).toString();
        const result=await checkNavigation(url.pathname);
        if(result.error){showRejection(result.error);return;}
        router.push(url.pathname+url.search);
      }else{
        const body=form.enctype==='multipart/form-data'?data:new URLSearchParams([...data].filter((entry):entry is [string,string]=>typeof entry[1]==='string'));
        const response=await clientFetch(action||location.href,{method:'POST',body});
        if(!response.ok){showRejection(await responseFailure(response));return;}
        if(response.redirected){router.push(response.url);router.refresh();}
        else if(response.headers.get('content-type')?.includes('application/pdf')){
          const url=URL.createObjectURL(await response.blob());const link=document.createElement('a');
          link.href=url;link.download='dokumen.pdf';link.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
        }else router.refresh();
      }
    }catch(error){
      // clientFetch already reported access failures. Keep the mounted form and its File objects.
      if(!(error instanceof ClientRejection))
        showRejection({status:500,message:'Permintaan belum berhasil. Isian tetap ada; periksa hasil sebelum mencoba lagi.'});
    }finally{busy.current=false;setPending(false);}
  }}>{children}</form>;
}
