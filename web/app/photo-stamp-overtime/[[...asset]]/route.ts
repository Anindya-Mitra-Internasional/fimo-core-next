import {RequestError} from '@/lib/request-error';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {requireContext} from '@/lib/platform';

const mime:Record<string,string>={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.png':'image/png','.svg':'image/svg+xml'};
export async function GET(_request:Request,{params}:{params:Promise<{asset?:string[]}>}){
  try{await requireContext('photo_stamp.view');}catch(error){
    if(error instanceof RequestError)return Response.json({message:error.message},{status:error.status,headers:{'Cache-Control':'private, no-store'}});
    throw error;
  }
  const segments=(await params).asset??['index.html'];
  if(segments.some(s=>!s||s.startsWith('.')||!/^[-A-Za-z0-9_.]+$/.test(s)))return new Response(null,{status:404});
  const root=process.cwd().endsWith('/web')?process.cwd():resolve(process.cwd(),'web');
  try {const data=await readFile(resolve(root,'photo-stamp-overtime',...segments));
    return new Response(new Uint8Array(data),{headers:{'content-type':mime[extname(segments.at(-1)!)]??'application/octet-stream','cache-control':'private, no-store'}});
  }catch{return new Response(null,{status:404});}
}
