'use client';
import {useRouter} from 'next/navigation';
import {checkNavigation} from './navigation-action';
import {showRejection} from './client-request';
export async function canNavigate(href:string):Promise<boolean>{
  try{
    const result=await checkNavigation(new URL(href,location.href).pathname);
    if(result.error){showRejection(result.error);return false;}return true;
  }catch{showRejection({status:500,message:'Halaman belum dapat dibuka. Isian tetap ada; coba lagi.'});return false;}
}
export function useFeedbackRouter(){
  const router=useRouter();
  return {...router,
    push:async(href:string,options?:{scroll?:boolean})=>{if(await canNavigate(href))router.push(href,options);},
    replace:async(href:string,options?:{scroll?:boolean})=>{if(await canNavigate(href))router.replace(href,options);},
    refresh:async()=>{if(await canNavigate(location.href))router.refresh();},
  };
}

export async function navigateWithFeedback(href:string|URL){if(await canNavigate(String(href)))window.location.assign(href);}
