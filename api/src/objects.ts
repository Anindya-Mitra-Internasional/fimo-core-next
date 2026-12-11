import {createHash,createHmac} from 'node:crypto';
import {ServiceUnavailableException} from '@nestjs/common';

const sha=(data:string|Buffer)=>createHash('sha256').update(data).digest('hex');
const mac=(key:string|Buffer,data:string)=>createHmac('sha256',key).update(data).digest();
const encode=(s:string)=>encodeURIComponent(s).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
const xml=(s:string)=>s.replaceAll('&amp;','&').replaceAll('&lt;','<').replaceAll('&gt;','>');
let initialized:Promise<void>|undefined;
async function request(method:string,key:string,query:Record<string,string>,body?:Buffer) {
  const {MINIO_ENDPOINT,MINIO_BUCKET='fimo-private',MINIO_ACCESS_KEY,MINIO_SECRET_KEY}=process.env;
  if(!MINIO_ENDPOINT || !MINIO_ACCESS_KEY || !MINIO_SECRET_KEY) throw new ServiceUnavailableException('Penyimpanan belum tersedia.');
  const endpoint=new URL(MINIO_ENDPOINT);
  const path='/'+encode(MINIO_BUCKET)+(key?'/'+key.split('/').map(encode).join('/'):'');
  const qs=Object.entries(query).sort(([a],[b])=>a<b?-1:1).map(([k,v])=>encode(k)+'='+encode(v)).join('&');
  const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+Z/,'Z');
  const date=stamp.slice(0,8),scope=date+'/us-east-1/s3/aws4_request';
  const payload=sha(body??''),headers:Record<string,string>={'host':endpoint.host,'x-amz-date':stamp,'x-amz-content-sha256':payload};
  if(body) headers['content-md5']=createHash('md5').update(body).digest('base64');
  const keys=Object.keys(headers).sort(),signed=keys.join(';');
  const canonical=[method,path,qs,keys.map(k=>k+':'+headers[k]+'\n').join(''),signed,payload].join('\n');
  const signing=mac(mac(mac(mac('AWS4'+MINIO_SECRET_KEY,date),'us-east-1'),'s3'),'aws4_request');
  const signature=mac(signing,['AWS4-HMAC-SHA256',stamp,scope,sha(canonical)].join('\n')).toString('hex');
  headers.authorization='AWS4-HMAC-SHA256 Credential='+MINIO_ACCESS_KEY+'/'+scope+', SignedHeaders='+signed+', Signature='+signature;
  return fetch(endpoint.origin+path+(qs?'?'+qs:''),{method,headers,body:body && new Uint8Array(body),redirect:'error',signal:AbortSignal.timeout(20000)});
}
async function requireOk(response:Response) {
  if(!response.ok) throw new ServiceUnavailableException('Penyimpanan objek merespons HTTP '+response.status+'.');
  return response;
}
async function setup() {
  const bucket=await request('HEAD','',{});
  if(bucket.status===404){
    const create=await request('PUT','',{});
    if(create.status!==409) await requireOk(create);
  } else await requireOk(bucket);
  const version=await requireOk(await request('GET','',{versioning:''}));
  if(!(await version.text()).includes('<Status>Enabled</Status>')){
    const config=Buffer.from('<VersioningConfiguration xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><Status>Enabled</Status></VersioningConfiguration>');
    await requireOk(await request('PUT','',{versioning:''},config));
  }
}
async function ready() {
  initialized??=setup().catch(err=>{initialized=undefined;throw err;});await initialized;
}
export async function putObject(key:string,bytes:Buffer) {
  await ready();
  const response=await requireOk(await request('PUT',key,{},bytes));
  const version=response.headers.get('x-amz-version-id');
  if(!version || version==='null')throw new ServiceUnavailableException('Versi objek belum tersedia.');
  return version;
}
export async function getObject(key:string,version:string,digest:string) {
  await ready();
  const response=await requireOk(await request('GET',key,{versionId:version}));
  const bytes=Buffer.from(await response.arrayBuffer());
  if(sha(bytes)!==digest)throw new ServiceUnavailableException('Isi objek tidak cocok dengan metadata.');
  return bytes;
}
// Restored objects can have new version IDs. Accept a replacement only if its
// content matches the immutable checksum recorded for this specific attachment.
export async function readIncomeAttachment(key:string,version:string,digest:string):Promise<Buffer|null> {
  await ready();
  let response=await request('GET',key,{versionId:version});
  if(response.status!==404){
    await requireOk(response);
    const bytes=Buffer.from(await response.arrayBuffer());
    if(sha(bytes)!==digest)throw new ServiceUnavailableException('Isi lampiran tidak cocok dengan metadata.');
    return bytes;
  }
  response=await request('GET',key,{});
  if(response.status===404)return null;
  await requireOk(response);
  const bytes=Buffer.from(await response.arrayBuffer());
  return sha(bytes)===digest?bytes:null;
}
export async function reclaimUpload(key:string) {
  // A random, per-upload key can have multiple versions after a lost PUT response.
  await ready();
  const response=await requireOk(await request('GET','',{versions:'',prefix:key}));
  const listing=await response.text();
  for(const item of listing.matchAll(/<(Version|DeleteMarker)>([\s\S]*?)<\/\1>/g)){
    const name=/<Key>(.*?)<\/Key>/.exec(item[2])?.[1];
    const version=/<VersionId>(.*?)<\/VersionId>/.exec(item[2])?.[1];
    if(name && xml(name)===key && version)await requireOk(await request('DELETE',key,{versionId:xml(version)}));
  }
}
