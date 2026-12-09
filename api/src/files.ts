import { BadRequestException, Body, ConflictException, Controller, Delete, Get, NotFoundException, Param, ParseUUIDPipe, Post, Req, StreamableFile, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { createHash,randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from './db';
import { authorize,type RequestContext } from './access';
import { getObject,putObject,reclaimUpload } from './objects';

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Upload={buffer:Buffer;mimetype:string;originalname:string};
const slots=['PKS','ADDENDUM','INVOICE','BUKTI_TRANSFER','KWITANSI','FAKTUR_PAJAK','MOCKUP','LAINNYA'] as const;
const MiB=1024*1024;
const clientInput=z.object({brand_name:z.string().trim().min(1),company_name:z.string().trim().optional()});
export async function fileAudit(tx:Tx,actor:string,entity:string,action:string) {
  await tx.execute(sql`INSERT INTO file_audit(actor_id,entity_id,action) VALUES(${actor},${entity},${action})`);
}
async function cleanup() {
  await db.transaction(async tx=>{
    const pending=await tx.execute(sql`SELECT id,object_key FROM file_objects WHERE state='ABANDONED'
      OR (state='PENDING' AND created_at<now()-interval '15 minutes') ORDER BY created_at LIMIT 10 FOR UPDATE SKIP LOCKED`);
    for(const file of pending.rows){
      await reclaimUpload(String(file.object_key));
      await tx.execute(sql`DELETE FROM file_objects WHERE id=${file.id}`);
    }
  });
}
export async function storeFile<T>(file:Upload,actor:string,attach:(tx:Tx,id:string)=>Promise<T>):Promise<T> {
  await cleanup();
  const id=randomUUID(),key='files/'+id;
  const checksum=createHash('sha256').update(file.buffer).digest('hex');
  await db.execute(sql`INSERT INTO file_objects(id,object_key,checksum,size,mime,file_name,created_by)
    VALUES(${id},${key},${checksum},${file.buffer.length},${file.mimetype},${file.originalname},${actor})`);
  try {
    const version=await putObject(key,file.buffer);
    await getObject(key,version,checksum);
    return await db.transaction(async tx=>{
      const ready=await tx.execute(sql`UPDATE file_objects SET state='READY',version_id=${version} WHERE id=${id}
        AND state='PENDING' RETURNING id`);
      if(!ready.rows.length)throw new ConflictException('Unggahan kedaluwarsa.');
      return attach(tx,id);
    });
  } catch(error) {
    await db.execute(sql`UPDATE file_objects SET state='ABANDONED' WHERE id=${id} AND state='PENDING'`);
    await cleanup().catch(()=>undefined); // The next request retries if storage is unavailable.
    throw error;
  }
}
function isPdf(b:Buffer){return b.subarray(0,5).equals(Buffer.from('%PDF-'));}
function isPhoto(f:Upload) {
  return f.mimetype==='image/png'?f.buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):
    f.mimetype==='image/jpeg' && f.buffer.subarray(0,3).equals(Buffer.from([255,216,255]));
}
@Controller('branding')
export class FilesController {
  @Post('clients')
  async create(@Req() req:RequestContext,@Body() raw:unknown) {
    const actor=await authorize(req,'branding.documents.manage',true),input=clientInput.safeParse(raw);
    if(!input.success) throw new BadRequestException('Brand wajib diisi.');
    return db.transaction(async tx=>{
      const [r]=(await tx.execute(sql`INSERT INTO branding_clients(brand_name,company_name)
        VALUES(${input.data.brand_name},nullif(${input.data.company_name??''},'')) ON CONFLICT DO NOTHING RETURNING id`)).rows;
      if(!r)throw new ConflictException('Record brand + PT tersebut sudah ada.');
      await fileAudit(tx,actor.id,String(r.id),'document.record.create');return r;
    });
  }
  @Post('documents')
  @UseInterceptors(FileInterceptor('file',{limits:{fileSize:5*MiB,files:1,fields:5}}))
  async upload(@Req() req:RequestContext,@Body() raw:unknown,@UploadedFile() file:Upload) {
    const actor=await authorize(req,'branding.documents.manage',true);
    const input=z.object({record_id:z.uuid().optional(),brand_name:z.string().trim().min(1).optional(),
      company_name:z.string().trim().optional(),doc_type:z.enum(slots)}).strict().safeParse(raw);
    if(!input.success || (!input.data.record_id && !input.data.brand_name) || !file?.buffer.length)throw new BadRequestException('Data atau berkas belum lengkap.');
    const data=input.data,limit=['PKS','ADDENDUM','MOCKUP','LAINNYA'].includes(data.doc_type)?5*MiB:2*MiB;
    if(file.buffer.length>limit || file.mimetype!=='application/pdf' || !isPdf(file.buffer))throw new BadRequestException('Periksa ukuran dan tipe PDF.');
    return storeFile(file,actor.id,async(tx,object)=>{
      const statement=data.record_id?sql`SELECT id FROM branding_clients WHERE id=${data.record_id} FOR UPDATE`:
        sql`INSERT INTO branding_clients(brand_name,company_name) VALUES(${data.brand_name},nullif(${data.company_name??''},''))
          ON CONFLICT(brand_key,company_key) DO UPDATE SET id=branding_clients.id RETURNING id`;
      const [client]=(await tx.execute(statement)).rows;
      if(!client)throw new NotFoundException('Record administrasi tidak ditemukan.');
      await tx.execute(sql`UPDATE admin_documents SET current=false WHERE record_id=${client.id} AND doc_type=${data.doc_type} AND current`);
      const [doc]=(await tx.execute(sql`INSERT INTO admin_documents(record_id,object_id,doc_type)
        VALUES(${client.id},${object},${data.doc_type}) RETURNING id`)).rows;
      await fileAudit(tx,actor.id,String(doc.id),'document.upload');return doc;
    });
  }
  @Post('photos')
  @UseInterceptors(FileInterceptor('file',{limits:{fileSize:MiB,files:1,fields:2}}))
  async photo(@Req() req:RequestContext,@Body() raw:unknown,@UploadedFile() file:Upload) {
    const actor=await authorize(req,'branding.documents.manage',true);
    const input=z.object({bus_id:z.uuid(),booking_id:z.uuid().optional()}).strict().safeParse(raw);
    if(!input.success || !file || !isPhoto(file))throw new BadRequestException('Pilih bus dan foto JPG/PNG.');
    return storeFile(file,actor.id,async(tx,object)=>{
      const {bus_id,booking_id}=input.data;
      const bus=await tx.execute(sql`SELECT id FROM buses WHERE id=${bus_id} FOR SHARE`);
      if(!bus.rows.length)throw new NotFoundException('Bus tidak ditemukan.');
      if(booking_id){
        const found=await tx.execute(sql`SELECT id FROM booking_details WHERE id=${booking_id} AND bus_id=${bus_id} FOR SHARE`);
        if(!found.rows.length)throw new BadRequestException('Booking dan bus tidak cocok.');
      }
      const [photo]=(await tx.execute(sql`INSERT INTO bus_photos(bus_id,booking_id,object_id) VALUES(${bus_id},${booking_id??null},${object}) RETURNING id`)).rows;
      await tx.execute(sql`INSERT INTO bus_usage VALUES(${bus_id},'photo',${photo.id})`);
      await fileAudit(tx,actor.id,String(photo.id),'photo.upload');return photo;
    });
  }
  @Delete('documents/:id')
  async remove(@Req() req:RequestContext,@Param('id',ParseUUIDPipe) id:string) {
    const actor=await authorize(req,'branding.documents.manage',true);
    return db.transaction(async tx=>{
      const result=await tx.execute(sql`UPDATE admin_documents SET current=false WHERE id=${id} AND current RETURNING id`);
      if(!result.rows.length)throw new NotFoundException();
      await fileAudit(tx,actor.id,id,'document.remove');return {id};
    });
  }
  @Get('documents/:id/content')
  async content(@Req() req:RequestContext,@Param('id',ParseUUIDPipe) id:string) {
    const actor=await authorize(req,'branding.documents.view');
    const [file]=(await db.execute(sql`SELECT f.* FROM file_objects f WHERE f.state='READY' AND f.id IN
      (SELECT object_id FROM admin_documents WHERE id=${id} UNION ALL SELECT object_id FROM bus_photos WHERE id=${id})`)).rows;
    if(!file)throw new NotFoundException();
    const bytes=await getObject(String(file.object_key),String(file.version_id),String(file.checksum));
    await db.transaction(tx=>fileAudit(tx,actor.id,id,'document.read'));
    return new StreamableFile(bytes,{type:String(file.mime),disposition:"inline; filename*=UTF-8''"+encodeURIComponent(String(file.file_name))});
  }
  @Get('documents')
  async list(@Req() req:RequestContext) {
    await authorize(req,'branding.documents.view');
    return db.transaction(async tx=>{
      await tx.execute(sql`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY`);
      const records=(await tx.execute(sql`SELECT id,brand_name,company_name FROM branding_clients ORDER BY brand_name,company_name`)).rows;
      const docs=(await tx.execute(sql`SELECT d.id,d.doc_type,d.record_id,f.file_name FROM admin_documents d
        JOIN file_objects f ON f.id=d.object_id WHERE d.current`)).rows;
      const photos=(await tx.execute(sql`SELECT p.id,b.no_polisi,f.file_name FROM bus_photos p JOIN file_objects f ON f.id=p.object_id
        JOIN buses b ON b.id=p.bus_id ORDER BY f.created_at DESC`)).rows;
      const buses=(await tx.execute(sql`SELECT id,no_polisi FROM buses ORDER BY no_polisi`)).rows;
      const bookings=(await tx.execute(sql`SELECT d.id,d.bus_id,d.group_id AS transaction_id,d.status,g.reference_no,g.company_name,
        g.brand_name,g.start_date::text,g.end_date::text FROM booking_details d JOIN booking_groups g ON g.id=d.group_id ORDER BY g.start_date DESC`)).rows;
      return {records,docs,photos,buses,bookings};
    });
  }
}
