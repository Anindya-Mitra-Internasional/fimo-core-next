export async function triggerBuild(hook=process.env.CMS_CLOUDFLARE_DEPLOY_HOOK,send=fetch){
 if(!hook)return 'disabled';
 try{
   const target=new URL(hook);
   if(target.origin!=='https://api.cloudflare.com'||!target.pathname.startsWith('/client/v4/pages/webhooks/deploy_hooks/'))return 'invalid';
   const response=await send(target,{method:'POST',redirect:'error',signal:AbortSignal.timeout(6000)});
   return response.ok?'accepted':'failed';
 }catch{return 'failed';}
}
