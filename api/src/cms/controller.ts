import {triggerBuild} from "./build";
import {
 BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, Header, HttpException, HttpStatus,
 HttpCode, Options, NotFoundException, Param, ParseUUIDPipe, Post, Req, Res, StreamableFile,
 UploadedFile, UseInterceptors
} from '@nestjs/common';
import {FileInterceptor} from '@nestjs/platform-express';
import {isDeepStrictEqual} from 'node:util';
import {sql} from 'drizzle-orm';
type HeaderResponse={setHeader(name:string,value:string):void};
import {z} from 'zod';
import {authorize,type RequestContext} from '../access';
import {db} from '../db';
import {storeFile,type Tx} from '../files';
import {getObject} from '../objects';
import {item,kind,slug,publicationIssues,transport,type Item} from './schema';

const revision=z.number().int().nonnegative();
const command=z.discriminatedUnion('action',[
 z.strictObject({action:z.literal('save'),revision,item}),
 z.strictObject({action:z.literal('delete'),revision,kind,id:slug})
]);
const release=z.strictObject({revision,restore:z.number().int().positive().optional()});
const eventOrigins=()=>new Set(['https://transjogja.anindya.co.id',
 ...(process.env.CMS_EVENT_ORIGINS??'').split(',').map(v=>v.trim()).filter(Boolean)]);
const metric=z.strictObject({
 event:z.enum(['visit','feature_click','route_search']),
 feature:z.enum(['home','routes','fares','cards','news','app','help','commercial','map'])
});
function checked<T>(schema:z.ZodType<T>,body:unknown):T{
 const parsed=schema.safeParse(body);
 if(!parsed.success)throw new BadRequestException(parsed.error.issues.slice(0,8)
   .map(e=>e.path.join('.')+' — '+e.message).join('\n'));
 return parsed.data;
}
async function active(tx:Tx){
 const [row]=(await tx.execute(sql`SELECT version,published_at,payload FROM cms_publications ORDER BY version DESC LIMIT 1`)).rows;
 return row ? {schemaVersion:1,version:Number(row.version),publishedAt:row.published_at,data:z.array(item).parse(row.payload)} : null;
}
async function draft(tx:Tx){
 return z.array(item).parse((await tx.execute(sql`SELECT kind,id,position,body FROM cms_draft ORDER BY kind,position,id`)).rows);
}
async function lock(tx:Tx,expected:number){
 const [state]=(await tx.execute(sql`SELECT revision FROM cms_state WHERE singleton FOR UPDATE`)).rows;
 if(state.revision!==expected)throw new ConflictException('Draf telah berubah. Muat ulang sebelum melanjutkan.');
}
async function audit(tx:Tx,actor:string,action:string,rev:number,changes:unknown){
 await tx.execute(sql`INSERT INTO cms_audit(actor,action,revision,changes)
   VALUES(${actor},${action},${rev},${JSON.stringify(changes)}::jsonb)`);
}
async function issues(tx:Tx,rows:Item[]){
 const errors=publicationIssues(rows);
 const assets=new Set((await tx.execute(sql`SELECT a.id FROM cms_assets a JOIN file_objects f ON f.id=a.object_id WHERE f.state='READY'`)).rows.map(r=>r.id));
 for(const row of rows){
   if(row.kind==='media' && 'assetId' in row.body.source && !assets.has(row.body.source.assetId))
     errors.push('Berkas '+row.id+' tidak tersedia.');
 }
 return errors;
}
async function staff(req:RequestContext,permission:string){
 const actor=await authorize(req,permission,true);
 if(!actor.permissions.includes('cms.view'))throw new ForbiddenException('Perlu izin melihat CMS.');
 return actor;
}

@Controller('cms')
export class CmsAdmin {
 @Get()
 async preview(@Req() req:RequestContext){
   const actor=await authorize(req,'cms.view');
   return db.transaction(async tx=>{
     await tx.execute(sql`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY`);
     const [state]=(await tx.execute(sql`SELECT revision FROM cms_state`)).rows;
     const data=await draft(tx), current=await active(tx);
     const history=(await tx.execute(sql`SELECT version,published_at,restored_from FROM cms_publications ORDER BY version DESC`)).rows;
     const stats=(await tx.execute(sql`SELECT day::text,event,feature,hits::text FROM cms_stats
       WHERE day>=booking_today()-29 ORDER BY day DESC,event,feature`)).rows;
     return {revision:state.revision,data,issues:await issues(tx,data),history,stats,
       permissions:actor.permissions.filter(s=>s.startsWith('cms.')),
       changed:!isDeepStrictEqual(data,current?.data??[]),
       sensitive:!isDeepStrictEqual(transport(data),transport(current?.data??[]))};
   });
 }

 @Post('draft')
 async edit(@Req() req:RequestContext,@Body() body:unknown){
   const actor=await staff(req,'cms.edit'), input=checked(command,body);
   return db.transaction(async tx=>{
     await lock(tx,input.revision);
     const target=input.action==='save'?input.item:input;
     const [before]=(await tx.execute(sql`SELECT * FROM cms_draft WHERE kind=${target.kind} AND id=${target.id}`)).rows;
     if(input.action==='delete'){
       if(!before)throw new NotFoundException();
       await tx.execute(sql`DELETE FROM cms_draft WHERE kind=${input.kind} AND id=${input.id}`);
     }else{
       const row=input.item;
       await tx.execute(sql`INSERT INTO cms_draft(kind,id,position,body)
         VALUES(${row.kind},${row.id},${row.position},${JSON.stringify(row.body)}::jsonb)
         ON CONFLICT(kind,id) DO UPDATE SET position=excluded.position,body=excluded.body`);
     }
     await tx.execute(sql`UPDATE cms_state SET revision=revision+1`);
     await audit(tx,actor.id,input.action,input.revision+1,{before,after:input.action==='save'?input.item:null});
     return {revision:input.revision+1};
   });
 }

 @Post('media')
 @UseInterceptors(FileInterceptor('file',{limits:{fileSize:5*1024*1024,files:1}}))
 async upload(@Req() req:RequestContext,@UploadedFile() file:{buffer:Buffer;originalname:string;mimetype:string}){
   const actor=await staff(req,'cms.edit');
   const b=file?.buffer;
   if(!b || !(file.mimetype==='image/png' && b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
     || file.mimetype==='image/jpeg' && b.subarray(0,3).equals(Buffer.from([255,216,255]))
     || file.mimetype==='image/webp' && b.toString('ascii',0,4)==='RIFF' && b.toString('ascii',8,12)==='WEBP'
     || file.mimetype==='application/pdf' && b.toString('ascii',0,5)==='%PDF-'))
     throw new BadRequestException('Pilih PNG, JPEG, WebP atau PDF hingga 5 MB.');
   return storeFile(file,actor.id,async(tx,id)=>{
     const [asset]=(await tx.execute(sql`INSERT INTO cms_assets(object_id) VALUES(${id}) RETURNING id`)).rows;
     const [state]=(await tx.execute(sql`SELECT revision FROM cms_state`)).rows;
     await audit(tx,actor.id,'upload',Number(state.revision),{id:asset.id});
     return {assetId:asset.id};
   });
 }

 @Post('publish')
 async publish(@Req() req:RequestContext,@Body() body:unknown){
   const actor=await staff(req,'cms.publish'), input=checked(release,body);
   const version=await db.transaction(async tx=>{
     await lock(tx,input.revision);
     const current=await active(tx);
     let rows=await draft(tx);
     if(input.restore){
       const [source]=(await tx.execute(sql`SELECT payload FROM cms_publications WHERE version=${input.restore}`)).rows;
       if(!source)throw new NotFoundException('Versi tidak ditemukan.');
       rows=z.array(item).parse(source.payload);
     }
     if(isDeepStrictEqual(current?.data,rows))throw new ConflictException('Sudah sama dengan versi aktif.');
     if(!isDeepStrictEqual(transport(rows),transport(current?.data??[]))&&!actor.permissions.includes('cms.transport.publish'))
       throw new ForbiddenException('Perubahan Rute & Tarif memerlukan izin penerbitan khusus.');
     const errors=await issues(tx,rows);
     if(errors.length)throw new BadRequestException(errors.slice(0,12).join('\n'));
     const [saved]=(await tx.execute(sql`INSERT INTO cms_publications(revision,actor,restored_from,payload)
       VALUES(${input.revision},${actor.id},${input.restore??null},${JSON.stringify(rows)}::jsonb) RETURNING version`)).rows;
     // Rollback switches the public version only. Never erase unsaved editorial work.
     await tx.execute(sql`UPDATE cms_state SET revision=revision+1`);
     await audit(tx,actor.id,input.restore?'rollback':'publish',input.revision,{version:saved.version,restore:input.restore});
     return saved.version;
   });
   return {version,build:await triggerBuild()};
 }
}

const eventHits=new Map<string,{count:number,reset:number}>();
@Controller('public/cms')
export class CmsPublic {
 @Get('snapshot')
 @Header('Cache-Control','no-cache')
 @Header('Access-Control-Allow-Origin','*')
 async snapshot(){
   const current=await db.transaction(active);
   if(!current)throw new NotFoundException('Belum ada versi terbit.');
   return current;
 }

 @Get('media/:id')
 @Header('X-Content-Type-Options','nosniff')
 @Header('Content-Security-Policy',"default-src 'none'; sandbox")
 async media(@Param('id',ParseUUIDPipe) id:string){
   const [file]=(await db.execute(sql`SELECT f.object_key,f.version_id,f.checksum,f.mime
     FROM cms_assets a JOIN file_objects f ON f.id=a.object_id
     WHERE a.id=${id} AND f.state='READY' AND EXISTS(
       SELECT FROM cms_publications p WHERE p.version=(SELECT max(version) FROM cms_publications)
       AND p.payload @> ${JSON.stringify([{kind:'media',body:{source:{assetId:id}}}])}::jsonb)`)).rows;
   if(!file)throw new NotFoundException();
   const bytes=await getObject(String(file.object_key),String(file.version_id),String(file.checksum));
   return new StreamableFile(bytes,{type:String(file.mime)});
 }

 @Options('events')
 @HttpCode(204)
 preflight(@Req() req:RequestContext,@Res({passthrough:true}) res:HeaderResponse){
   const origin=req.headers.origin;
   if(origin&&eventOrigins().has(origin)){
     res.setHeader('Access-Control-Allow-Origin',origin);
     res.setHeader('Access-Control-Allow-Methods','POST');
     res.setHeader('Access-Control-Allow-Headers','Content-Type');
   }
 }

 @Post('events')
 @HttpCode(204)
 async record(@Req() req:RequestContext,@Res({passthrough:true}) res:HeaderResponse,@Body() body:unknown){
   const origin=req.headers.origin;
   if(!origin||!eventOrigins().has(origin))throw new ForbiddenException();
   const ip=String((req as {ip?:string}).ip??'unknown');const now=Date.now();
   const hit=eventHits.get(ip);if(!hit||hit.reset<now)eventHits.set(ip,{count:1,reset:now+60000});
   else if(++hit.count>120)throw new HttpException('Terlalu banyak event',HttpStatus.TOO_MANY_REQUESTS);
   if(JSON.stringify(body??'').length>2048)throw new HttpException('Event terlalu besar',HttpStatus.PAYLOAD_TOO_LARGE);
   res.setHeader('Access-Control-Allow-Origin',origin);
   const event=checked(metric,body);
   await db.execute(sql`INSERT INTO cms_stats(day,event,feature) VALUES(booking_today(),${event.event},${event.feature})
     ON CONFLICT(day,event,feature) DO UPDATE SET hits=cms_stats.hits+1`);
 }
}
