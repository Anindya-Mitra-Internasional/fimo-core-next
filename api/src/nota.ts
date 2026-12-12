import {BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Req, StreamableFile, UploadedFile, UseInterceptors} from '@nestjs/common';
import {FileInterceptor} from '@nestjs/platform-express';
import {sql} from 'drizzle-orm';
import {z} from 'zod';
import {PDFDocument} from 'pdf-lib';
import {createHash} from 'node:crypto';
import {authorize,type RequestContext} from './access';
import {db} from './db';
import {fileAudit,storeFile,type Tx} from './files';
import {getObject} from './objects';
import {buildNotaDinasPdf,type NotaData,type NotaBookingRow} from './presentation/nota-pdf';
const optionalText=z.string().trim().max(4000).optional();
const optionalDate=z.union([z.iso.date(),z.literal('')]).optional();
const fields=z.object({booking_id:z.uuid().nullable().optional(),replaces:z.uuid().optional(),skema:z.enum(['SEKALI','TIGA_TAHAP']).optional(),
  perihal:optionalText,catatan:optionalText,ref_no:optionalText,ref_date:optionalDate,ref_perihal:optionalText,doc_date:optionalDate.refine(d=>!d?.startsWith('0000-')),
  pay_deadline:optionalDate,termin_1:optionalText,termin_2:optionalText,termin_3:optionalText}).strict();
function parse(data:unknown){const r=fields.safeParse(data);if(!r.success)throw new BadRequestException('Data Nota Dinas tidak valid.');return r.data;}
type Values=NotaData['totals'] & {members:NotaBookingRow[]};
type Memo={id:string;number:string;created_at:string;booking_id:string|null;body:NonNullable<NotaData['body']>;payment_terms:NonNullable<NotaData['payment_terms']>;
 status:string;signed_by_name:string|null;signed_title:string|null;signed_at:string|null;signature_object:string|null;final_object:string|null;values:Values;};
const view='branding.documents.view',manage='branding.documents.manage';
async function memo(tx:Tx,id:string,lock=false):Promise<Memo>{
  const [m]=(await tx.execute(sql`SELECT n.*,n.created_at::text,CASE WHEN status='FINAL' THEN final_snapshot ELSE nota_values(booking_id) END AS values
    FROM notas n WHERE id=${id} ${lock?sql`FOR UPDATE`:sql``}`)).rows;
  if(!m)throw new NotFoundException('Nota Dinas tidak ditemukan.');
  return m as unknown as Memo;
}
async function objectBytes(id:string){
  const [f]=(await db.execute(sql`SELECT object_key,version_id,checksum FROM file_objects WHERE id=${id} AND state='READY'`)).rows;
  if(!f)throw new NotFoundException('Berkas tidak tersedia.');
  return getObject(String(f.object_key),String(f.version_id),String(f.checksum));
}
async function render(m:Memo){
  if(m.final_object)return objectBytes(m.final_object);
  const signature=m.signature_object?{png:await objectBytes(m.signature_object),name:m.signed_by_name!,title:m.signed_title}:undefined;
  return buildNotaDinasPdf({...m,totals:m.values},m.values.members,undefined,signature);
}
const fingerprint=(m:Memo)=>createHash('sha256').update(JSON.stringify(m)).digest('hex');
const ensureDraft=(m:Memo)=>{if(m.status==='FINAL')throw new ConflictException('Nota Dinas FINAL terkunci.');};
function content(p:ReturnType<typeof parse>,old?:Memo){
  const body={...(old?.body??{})};
  for(const k of ['perihal','catatan','ref_no','ref_date','ref_perihal','doc_date'] as const) if(p[k]!==undefined)body[k]=p[k];
  const terms={...(old?.payment_terms??{}),skema:p.skema??old?.payment_terms.skema??'SEKALI'};
  if(p.pay_deadline!==undefined)terms.deadline=p.pay_deadline||null;
  const deadlines=[p.termin_1,p.termin_2,p.termin_3];
  if(deadlines.some(v=>v!==undefined))terms.termin_deadlines=deadlines.map((v,i)=>v??old?.payment_terms.termin_deadlines?.[i]??'');
  return {body,terms};
}
async function verifyBooking(tx:Tx,id:string|null|undefined){
  if(!id)return;
  const [b]=(await tx.execute(sql`SELECT g.brand_name,g.company_name,g.reference_no,g.start_date::text,g.end_date::text
    FROM booking_details d JOIN booking_groups g ON d.group_id=g.id WHERE d.id=${id} FOR SHARE OF d`)).rows;
  if(!b)throw new BadRequestException('Booking tidak tersedia.');return b;
}
@Controller('branding/nota')
export class NotaController{
  @Get()
  async list(@Req() req:RequestContext){
    const actor=await authorize(req,view);
    const notas=(await db.execute(sql`SELECT n.id,n.number,n.status,n.body,n.booking_id,n.replaces,n.payment_terms,n.signed_at,n.signed_by_name,
      CASE WHEN n.status='FINAL' THEN n.final_snapshot->'members'->0 ELSE jsonb_build_object('brand_name',g.brand_name,'reference_no',g.reference_no) END branding_bookings
      FROM notas n LEFT JOIN booking_details d ON d.id=n.booking_id LEFT JOIN booking_groups g ON g.id=d.group_id ORDER BY n.created_at DESC,n.id`)).rows;
    const [me]=(await db.execute(sql`SELECT can_sign AS "canSign",signature_object IS NOT NULL AS has,display_name AS "displayName" FROM staff WHERE id=${actor.id}`)).rows;
    return {notas,mySignature:{...me,previewUrl:me.has?'/api/branding/nota/signature':null}};
  }
  @Get('signature')
  async myImage(@Req() req:RequestContext){
    const actor=await authorize(req,null);
    const [me]=(await db.execute(sql`SELECT signature_object FROM staff WHERE id=${actor.id}`)).rows;
    if(!me?.signature_object)throw new NotFoundException();
    return new StreamableFile(await objectBytes(String(me.signature_object)),{type:'image/png'});
  }
  @Post('signature')
  @UseInterceptors(FileInterceptor('file',{limits:{fileSize:1048576,files:1,fields:0}}))
  async upload(@Req() req:RequestContext,@UploadedFile() file:{buffer:Buffer;originalname:string;mimetype:string}){
    const actor=await authorize(req,manage,true);
    if(file?.mimetype!=='image/png'||!file.buffer.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')))throw new BadRequestException('TTD wajib PNG maksimal 1 MB.');
    try{await (await PDFDocument.create()).embedPng(file.buffer);}catch{throw new BadRequestException('PNG tidak valid.');}
    return storeFile(file,actor.id,async(tx,object)=>{
      await tx.execute(sql`UPDATE staff SET signature_object=${object} WHERE id=${actor.id}`);
      await fileAudit(tx,actor.id,actor.id,'signature.upload');return {ok:true};
    });
  }
  @Post()
  async create(@Req() req:RequestContext,@Body() raw:unknown){
    const actor=await authorize(req,manage,true),p=parse(raw);
    return db.transaction(async tx=>{
      let original:Memo|undefined;
      if(p.replaces){original=await memo(tx,p.replaces,true);if(original.status!=='FINAL')throw new ConflictException('Hanya nota FINAL dapat digantikan.');}
      const booking=p.booking_id===undefined?original?.booking_id??null:p.booking_id;
      const b=await verifyBooking(tx,booking),{body,terms}=content(p,original);
      if(!p.doc_date)delete body.doc_date; // A replacement gets its own issue date.
      if(!body.perihal && b)body.perihal='Pengajuan administrasi branding '+b.brand_name+(b.company_name?' ('+b.company_name+')':'')+' periode '+b.start_date+' s.d. '+b.end_date+' — '+b.reference_no;
      const [n]=(await tx.execute(sql`INSERT INTO notas(booking_id,replaces,body,payment_terms,created_by,updated_by)
        VALUES(${booking},${p.replaces??null},${JSON.stringify(body)}::jsonb,${JSON.stringify(terms)}::jsonb,${actor.id},${actor.id}) RETURNING id,number,status,replaces`)).rows;
      await fileAudit(tx,actor.id,String(n.id),p.replaces?'nota.replace':'nota.create');return n;
    }).catch(error=>{
      if(error.cause?.code==='P0019')throw new ConflictException('Semua 999 nomor pada tanggal Nota ini sudah terpakai.');
      throw error;
    });
  }
  @Get(':id/pdf')
  async pdf(@Req() req:RequestContext,@Param('id',ParseUUIDPipe) id:string){
    const actor=await authorize(req,view),m=await db.transaction(tx=>memo(tx,id)),bytes=await render(m);
    await db.transaction(tx=>fileAudit(tx,actor.id,id,'nota.pdf'));
    return new StreamableFile(bytes,{type:'application/pdf',disposition:'inline; filename="nota-dinas-'+m.number.replaceAll('/','_')+'.pdf"'});
  }
  @Get(':id')
  async detail(@Req() req:RequestContext,@Param('id',ParseUUIDPipe) id:string){await authorize(req,view);return db.transaction(tx=>memo(tx,id));}
  @Patch(':id')
  async edit(@Req() req:RequestContext,@Param('id',ParseUUIDPipe) id:string,@Body() raw:unknown){
    const actor=await authorize(req,manage,true),p=parse(raw);
    if(p.replaces!==undefined)throw new BadRequestException();
    return db.transaction(async tx=>{
      const m=await memo(tx,id,true);ensureDraft(m);await verifyBooking(tx,p.booking_id);
      if(p.doc_date!==undefined && p.doc_date!==m.body?.doc_date)
        throw new ConflictException('Tanggal Nota terkunci setelah nomor diterbitkan.');
      const {body,terms}=content(p,m);
      await tx.execute(sql`UPDATE notas SET body=${JSON.stringify(body)}::jsonb,payment_terms=${JSON.stringify(terms)}::jsonb,
        booking_id=${p.booking_id===undefined?m.booking_id:p.booking_id},updated_by=${actor.id},status='EDITED' WHERE id=${id}`);
      await fileAudit(tx,actor.id,id,'nota.edit');return {ok:true};
    });
  }
  @Post(':id/sign')
  async sign(@Req() req:RequestContext,@Param('id',ParseUUIDPipe) id:string){
    const actor=await authorize(req,manage,true);
    return db.transaction(async tx=>{
      const m=await memo(tx,id,true);ensureDraft(m);
      const [s]=(await tx.execute(sql`SELECT can_sign,signature_object FROM staff WHERE id=${actor.id} FOR SHARE`)).rows;
      if(!s.can_sign)throw new ForbiddenException('Penandatanganan dinonaktifkan.');
      if(!s.signature_object)throw new BadRequestException('Unggah TTD PNG dahulu.');
      const [result]=(await tx.execute(sql`UPDATE notas SET signed_by=${actor.id},signature_revision=signature_revision+1,updated_by=${actor.id} WHERE id=${id} RETURNING signed_by_name,signed_title,signed_at`)).rows;
      await fileAudit(tx,actor.id,id,'nota.sign');return result;
    });
  }
  @Post(':id/final')
  async final(@Req() req:RequestContext,@Param('id',ParseUUIDPipe) id:string){
    const actor=await authorize(req,manage,true),m=await db.transaction(tx=>memo(tx,id));ensureDraft(m);
    const bytes=await render(m),hash=fingerprint(m);
    return storeFile({buffer:Buffer.from(bytes),mimetype:'application/pdf',originalname:m.number.replaceAll('/','_')+'.pdf'},actor.id,async(tx,object)=>{
      await tx.execute(sql`SELECT id FROM notas WHERE id=${id} FOR UPDATE`);
      if(m.booking_id){
        await tx.execute(sql`SELECT g.id FROM booking_groups g JOIN booking_details d ON d.group_id=g.id WHERE d.id=${m.booking_id} FOR UPDATE OF g`);
        await tx.execute(sql`LOCK TABLE booking_details,booking_adjustments IN SHARE MODE`);
      }
      const current=await memo(tx,id);ensureDraft(current);
      if(hash!==fingerprint(current))throw new ConflictException('Nilai atau isi nota berubah. Tinjau dan finalkan kembali.');
      const [r]=(await tx.execute(sql`UPDATE notas SET status='FINAL',final_at=clock_timestamp(),final_object=${object},
        final_snapshot=${JSON.stringify(current.values)}::jsonb,final_total=${current.values.total},updated_by=${actor.id} WHERE id=${id} RETURNING id,status,number,final_total`)).rows;
      await fileAudit(tx,actor.id,id,'nota.final');return r;
    });
  }
  @Delete(':id')
  async remove(@Req() req:RequestContext,@Param('id',ParseUUIDPipe) id:string){
    const actor=await authorize(req,manage,true);
    return db.transaction(async tx=>{const m=await memo(tx,id,true);ensureDraft(m);await tx.execute(sql`DELETE FROM notas WHERE id=${id}`);await fileAudit(tx,actor.id,id,'nota.delete');return {ok:true};});
  }
}
