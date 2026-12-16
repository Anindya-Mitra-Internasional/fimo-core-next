import {sign} from 'node:crypto';
import {z} from 'zod';
import {tabs, type Tab, type Values, SheetFormatError} from './parser';

const tokenUrl='https://oauth2.googleapis.com/token';
const encode=(data:object)=>Buffer.from(JSON.stringify(data)).toString('base64url');
const credentials=z.object({client_email:z.email(),private_key:z.string().min(1)});
export type SheetData=Map<Tab,Values>&{year?:string};
export type SheetReader=()=>Promise<SheetData>;

export const readSheets:SheetReader=async()=>{
  const id=process.env.OPERASIONAL_SPREADSHEET_ID;
  if(!id||!/^[-\w]+$/.test(id))throw new Error('Konfigurasi Sheet belum lengkap.');
  const account=credentials.parse(JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON??'{}'));
  const iat=Math.floor(Date.now()/1000);
  const message=encode({alg:'RS256',typ:'JWT'})+'.'+encode({
    iss:account.client_email,scope:'https://www.googleapis.com/auth/spreadsheets.readonly',
    aud:tokenUrl,iat,exp:iat+600,
  });
  const assertion=message+'.'+sign('RSA-SHA256',Buffer.from(message),account.private_key).toString('base64url');
  const signal=AbortSignal.timeout(30000);
  const auth=await fetch(tokenUrl,{method:'POST',redirect:'error',signal,body:new URLSearchParams({
    grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion,
  })});
  if(!auth.ok)throw new Error('Autentikasi Sheet gagal.');
  const token=z.object({access_token:z.string().min(1)}).parse(await auth.json());
  const metaResponse=await fetch('https://sheets.googleapis.com/v4/spreadsheets/'+id+'?fields=properties.title,sheets.properties.title',{
    headers:{Authorization:'Bearer '+token.access_token},redirect:'error',signal,
  });
  if(!metaResponse.ok)throw new Error('Membaca daftar tab Sheet gagal.');
  const meta=await metaResponse.json() as {properties?:{title?:string};sheets?:{properties?:{title?:string}}[]};
  const titles=(meta.sheets??[]).map(x=>x.properties?.title??'');
  const normalize=(t:string)=>t.replace(/^\s*\d+\s*[.)]\s*/,'').trim().toLowerCase();
  const data=new Map<Tab,Values>() as SheetData;
  data.year=process.env.OPERASIONAL_SHEET_YEAR||meta.properties?.title?.match(/\b20\d\d\b/)?.[0]||'';
  await Promise.all(tabs.map(async tab=>{
    const actual=titles.find(t=>normalize(t)===normalize(tab));
    if(!actual)throw new SheetFormatError(tab);
    const range=encodeURIComponent("'"+actual.replaceAll("'","''")+"'");
    const response=await fetch('https://sheets.googleapis.com/v4/spreadsheets/'+id+'/values/'+range+'?valueRenderOption=FORMATTED_VALUE',{
      headers:{Authorization:'Bearer '+token.access_token},redirect:'error',signal,
    });
    if(!response.ok)throw new SheetFormatError(tab);
    data.set(tab,await response.json() as Values);
  }));
  return data;
};
