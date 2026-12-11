import {RequestError,type ActionResult} from './request-error';
class ActionRedirect {constructor(public path:string){}}
export function actionRedirect(path:string):never {throw new ActionRedirect(path);}
export async function runAction(work:()=>Promise<unknown>):Promise<ActionResult>{
  try{await work();return {};}catch(error){
    if(error instanceof ActionRedirect)return {redirect:error.path};
    if(error instanceof RequestError)return {error:{status:error.status,message:error.message}};
    // Do not serialize internal server errors or credentials to the browser.
    return {error:{status:500,message:'Permintaan gagal. Isian tetap ada; periksa hasil sebelum mencoba lagi.'}};
  }
}
