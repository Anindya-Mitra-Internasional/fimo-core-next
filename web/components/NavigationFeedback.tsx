'use client';
import {useEffect} from 'react';
import {checkNavigation} from '@/lib/navigation-action';
import {clientFetch,ClientRejection,showRejection} from '@/lib/client-request';
import {responseFailure} from '@/lib/request-error';
export default function NavigationFeedback(){
  useEffect(()=>{
    let pending=false;const approved=new WeakSet<HTMLAnchorElement>();
    const navigate=async(event:MouseEvent)=>{
      const link=(event.target as Element).closest?.('a[href]');
      if(!(link instanceof HTMLAnchorElement)||event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
      if(approved.has(link)){approved.delete(link);return;}
      const url=new URL(link.href,location.href);
      if(!['http:','https:'].includes(url.protocol))return;
      if(url.origin!==location.origin||url.pathname==='/login'||url.pathname==='/change-password'||(url.pathname===location.pathname&&url.search===location.search&&url.hash))return;
      if(link.target==='_blank'&&!url.pathname.startsWith('/api/'))return;
      event.preventDefault();event.stopPropagation();if(pending)return;pending=true;
      try{
        if(url.pathname.startsWith('/api/')){
          const response=await clientFetch(url);
          if(!response.ok){showRejection(await responseFailure(response));return;}
          const blob=URL.createObjectURL(await response.blob());const download=document.createElement('a');
          download.href=blob;download.download=response.headers.get('content-disposition')?.match(/filename="?([^";]+)"?/)?.[1]||url.pathname.split('/').at(-1)||'dokumen';
          download.click();setTimeout(()=>URL.revokeObjectURL(blob),60000);
        }else{
          const result=await checkNavigation(url.pathname.replace(/\/$/,'')||'/');
          if(result.error){showRejection(result.error);return;}
          approved.add(link);link.click();
        }
      }catch(error){if(!(error instanceof ClientRejection))showRejection({status:500,message:'Halaman belum dapat dibuka. Coba lagi; isian tetap ada.'});}
      finally{pending=false;}
    };
    document.addEventListener('click',navigate,true);
    return ()=>document.removeEventListener('click',navigate,true);
  },[]);
  return null;
}
