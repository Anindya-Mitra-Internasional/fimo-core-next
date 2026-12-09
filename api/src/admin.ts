import {Body,Controller,Get,Post,Param,ParseUUIDPipe,Req,Res,ForbiddenException,BadRequestException,NotFoundException,StreamableFile,UseInterceptors,UploadedFile} from '@nestjs/common';
import {FileInterceptor} from '@nestjs/platform-express';
import {PDFDocument} from 'pdf-lib';
import {storeFile,fileAudit} from './files';
import {getObject} from './objects';
import {sql} from 'drizzle-orm';
import {z} from 'zod';
import {db} from './db';
import {authorize,type RequestContext} from './access';
import {respond,type Reply,type FormRequest} from './claims';
import {validate} from './claim-data';
async function authoredBy(id:string){
 // Foreign keys are the authoritative list of retained business/history references.
 const refs=(await db.execute(sql`SELECT n.nspname AS schema_name,c.relname AS table_name,a.attname AS column_name
 FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace
 JOIN pg_attribute a ON a.attrelid=k.conrelid AND a.attnum=ANY(k.conkey)
 WHERE k.contype='f' AND k.confrelid='staff'::regclass AND k.confdeltype<>'c'`)).rows;
 for(const r of refs){
  const result=await db.execute(sql`SELECT 1 FROM ${sql.identifier(String(r.schema_name))}.${sql.identifier(String(r.table_name))} WHERE ${sql.identifier(String(r.column_name))}=${id} LIMIT 1`);
  if(result.rows.length)return true;
 }return false;
}
@Controller('admin/users')
export class AdminController{
 @Get()
 async list(@Req() req:RequestContext){
  await authorize(req,'platform.users.view');
  return {users:(await db.execute(sql`SELECT id,username,display_name,role,active,must_change_password,created_at FROM staff ORDER BY username`)).rows,
   roles:(await db.execute(sql`SELECT code FROM roles ORDER BY code`)).rows};
 }
 @Get(':id')
 async detail(@Req() req:RequestContext,@Param('id',ParseUUIDPipe) id:string){
  await authorize(req,'platform.users.view');
  const [user]=(await db.execute(sql`SELECT id,username,display_name,job_title,role,active,must_change_password,can_sign,signature_object,
   NOT EXISTS(SELECT FROM staff other WHERE other.id<>staff.id AND other.active AND other.role='superadmin') AS last_superadmin FROM staff WHERE id=${id}`)).rows;
  if(!user)throw new NotFoundException();
  const permissions=(await db.execute(sql`SELECT p.code,p.module,EXISTS(SELECT FROM role_permissions r WHERE r.role=${user?.role} AND r.permission=p.code) granted,
   EXISTS(SELECT FROM staff_permission_limits l WHERE l.staff_id=${id} AND l.permission=p.code) denied FROM permissions p ORDER BY p.module,p.code`)).rows;
  return {user,permissions,authored:await authoredBy(id)};
 }
 @Get(':id/signature')
 async signature(@Req() req:RequestContext,@Param('id',ParseUUIDPipe) id:string){
  await authorize(req,'platform.users.view');
  const [file]=(await db.execute(sql`SELECT f.object_key,f.version_id,f.checksum FROM staff s JOIN file_objects f ON f.id=s.signature_object WHERE s.id=${id} AND f.state='READY'`)).rows;
  if(!file)throw new NotFoundException();
  return new StreamableFile(await getObject(String(file.object_key),String(file.version_id),String(file.checksum)),{type:'image/png'});
 }
 @Post()
 async create(@Req() req:FormRequest,@Res() res:Reply,@Body() raw:unknown){
  const actor=await authorize(req,'platform.users.manage',true);
  return respond(req,res,'/admin/users',async()=>{
   const p=validate(z.object({username:z.string().regex(/^[a-z0-9_]{3,32}$/),display_name:z.string().trim().min(1).max(100),password:z.string().min(6).refine(s=>Buffer.byteLength(s)<=72),role_code:z.enum(['admin','superadmin','custom']).default('custom')}),raw);
   if(p.role_code==='superadmin'&&actor.role!=='superadmin')throw new ForbiddenException();
   const user=await db.transaction(async tx=>{
    await tx.execute(sql`INSERT INTO roles VALUES(${p.role_code}) ON CONFLICT DO NOTHING`);
    const [u]=(await tx.execute(sql`INSERT INTO staff(username,display_name,role,password_hash,must_change_password) VALUES(${p.username},${p.display_name},${p.role_code},crypt(${p.password},gen_salt('bf',10)),true) RETURNING id`)).rows;
    await tx.execute(sql`INSERT INTO auth_audit(actor_id,subject_id,action) VALUES(${actor.id},${u.id},'user.create')`);return u;
   });return {data:user,next:'/admin/users/'+user.id,message:'Akun dibuat. Ganti password wajib saat login pertama.'};
  });
 }
 @Post(':id')
 @UseInterceptors(FileInterceptor('file',{limits:{fileSize:1048576,files:1,fields:200}}))
 async update(@Req() req:FormRequest,@Res() res:Reply,@Param('id',ParseUUIDPipe) id:string,@Body() raw:Record<string,unknown>,@UploadedFile() file?:{buffer:Buffer;originalname:string;mimetype:string}){
  const actor=await authorize(req,'platform.users.manage',true);
  return respond(req,res,'/admin/users/'+id,async()=>{
   if(raw.action==='signature'){
    if(file?.mimetype!=='image/png'||!file.buffer.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')))throw new BadRequestException('TTD wajib PNG maksimal 1 MB.');
    try{await (await PDFDocument.create()).embedPng(file.buffer);}catch{throw new BadRequestException('PNG tidak valid.');}
    await storeFile(file,actor.id,async(tx,object)=>{
     await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('fimo.superadmin'))`);
     const [target]=(await tx.execute(sql`SELECT role FROM staff WHERE id=${id} FOR UPDATE`)).rows;
     if(!target)throw new NotFoundException();
     if(target.role==='superadmin'&&actor.role!=='superadmin')throw new ForbiddenException();
     await tx.execute(sql`UPDATE staff SET signature_object=${object} WHERE id=${id}`);
     await fileAudit(tx,actor.id,id,'signature.upload');
    });return {data:{id},next:'/admin/users/'+id,message:'Tanda tangan tersimpan.'};
   }
   await db.transaction(async tx=>{
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('fimo.superadmin'))`);
    const [target]=(await tx.execute(sql`SELECT role FROM staff WHERE id=${id} FOR UPDATE`)).rows;
    if(!target)throw new BadRequestException();
    if(target.role==='superadmin'&&actor.role!=='superadmin')throw new ForbiddenException();
    if(raw.action==='reset'){
     const password=validate(z.string().min(6).refine(s=>Buffer.byteLength(s)<=72),raw.password);
     if(target.role==='superadmin'&&actor.role!=='superadmin')throw new ForbiddenException();
     await tx.execute(sql`UPDATE staff SET password_hash=crypt(${password},gen_salt('bf',10)),must_change_password=true WHERE id=${id}`);
    }else if(raw.action==='profile'){
     const display=validate(z.string().trim().min(1).max(100),raw.display_name),job=validate(z.string().trim().max(100),raw.jabatan??'');
     if(target.role==='superadmin'&&actor.role!=='superadmin')throw new ForbiddenException();
     await tx.execute(sql`UPDATE staff SET display_name=${display},job_title=${job} WHERE id=${id}`);
    }else if(raw.action==='active'){
     const active=raw.active==='true'||raw.active===true;
     if(id===actor.id&&!active)throw new BadRequestException('Akun sendiri harus tetap aktif.');
     await tx.execute(sql`UPDATE staff SET active=${active} WHERE id=${id}`);
    }else if(raw.action==='sign-toggle'){
     const values=Array.isArray(raw.can_sign)?raw.can_sign:[raw.can_sign];
     await tx.execute(sql`UPDATE staff SET can_sign=${values.includes('true')} WHERE id=${id}`);
    }else if(raw.action==='signature-remove'){
     await tx.execute(sql`UPDATE staff SET signature_object=NULL WHERE id=${id}`);
    }else if(raw.action==='delete'){
     if(id===actor.id)throw new BadRequestException('Anda tidak dapat menghapus akun sendiri.');
     // Business references retain restrictive FKs, including concurrent writes.
     await tx.execute(sql`DELETE FROM staff WHERE id=${id}`);
    }else if(raw.action==='access'){
     if(!actor.permissions.includes('platform.roles.manage')||target.role==='superadmin')throw new ForbiddenException();
     const permissions=(await tx.execute(sql`SELECT code FROM permissions ORDER BY code`)).rows;
     const selected=permissions.filter(p=>raw['permission_'+p.code]==='on');
     if(actor.role!=='superadmin'&&selected.some(p=>!actor.permissions.includes(String(p.code))))throw new ForbiddenException();
     const role='account_'+id;
     await tx.execute(sql`INSERT INTO roles VALUES(${role}) ON CONFLICT DO NOTHING`);
     await tx.execute(sql`DELETE FROM role_permissions WHERE role=${role}`);
     for(const p of selected)await tx.execute(sql`INSERT INTO role_permissions VALUES(${role},${p.code})`);
     await tx.execute(sql`UPDATE staff SET role=${role} WHERE id=${id}`);
     await tx.execute(sql`DELETE FROM staff_permission_limits WHERE staff_id=${id}`);
    }else throw new BadRequestException();
    await tx.execute(sql`INSERT INTO auth_audit(actor_id,subject_id,action) VALUES(${actor.id},${id},${'user.'+raw.action})`);
   });return {data:{id},next:raw.action==='delete'?'/admin/users':'/admin/users/'+id,message:'Perubahan tersimpan.'};
  });
 }
}
