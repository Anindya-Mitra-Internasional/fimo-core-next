import {BadRequestException,Body,Controller,Get,NotFoundException,Param,ParseUUIDPipe,Post,Req,Res,StreamableFile,UploadedFile,UseInterceptors} from '@nestjs/common';
import {FileInterceptor} from '@nestjs/platform-express';
import {PDFDocument,StandardFonts,rgb} from 'pdf-lib';
import {sql} from 'drizzle-orm';
import {z} from 'zod';
import {authorize} from './access';
import {auditClaim,editable,lockedClaim,readClaim,validate} from './claim-data';
import {respond,type FormRequest,type Reply} from './claims';
import {db} from './db';
import {storeFile} from './files';
import {getObject} from './objects';

const months=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
const formatter=new Intl.NumberFormat('id-ID',{maximumFractionDigits:2});
const rupiah=(v:unknown)=>'Rp '+(formatter.format as unknown as (v:string)=>string)(String(v??0));
const moneyRows=[['Biaya Langsung','total_direct_cost'],['Biaya Tidak Langsung','total_indirect_cost'],['Biaya Dasar','total_base_cost'],
  ['Keuntungan (7%)','total_profit'],['Biaya Pendukung','total_supporting_cost'],['TOTAL BIAYA OPERASIONAL','total_operational_cost'],
  ['Total Pendapatan (Tiket + Branding)','total_revenue'],['SUBSIDI YANG DIAJUKAN','calculated_subsidy']];
type Bundle=Awaited<ReturnType<typeof readClaim>>;
function csvCell(v:unknown){let s=String(v??'');if(/^\s*[=+@\t-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';}
async function pdf(b:Bundle){
  const doc=await PDFDocument.create(),plain=await doc.embedFont(StandardFonts.Helvetica),bold=await doc.embedFont(StandardFonts.HelveticaBold);
  const c=b.claim,t=b.template??{},date=new Date(String(c.submission_date??c.created_at));
  doc.setCreationDate(date);doc.setModificationDate(date);
  let page=doc.addPage([595,842]),y=788;
  function line(raw:unknown,strong=false,size=10){
    const font=strong?bold:plain;
    const text=Array.from(String(raw??''),ch=>{try{font.encodeText(ch);return ch;}catch{return '?';}}).join('');
    const chunks=text.match(/.{1,84}(?:\s+|$)|.{1,84}/g)??[''];
    for(const part of chunks){if(y<48){page=doc.addPage([595,842]);y=788;}
      page.drawText(part.trim(),{x:50,y,font,size,color:rgb(.09,.11,.09)});y-=size+7;}
  }
  line(t.header_title??'DINAS PERHUBUNGAN DAERAH ISTIMEWA YOGYAKARTA',true,13);
  line(t.header_subtitle??'PENGAJUAN SUBSIDI OPERASIONAL ANGKUTAN PERKOTAAN TRANS JOGJA',true);
  page.drawLine({start:{x:50,y},end:{x:545,y},thickness:1.5,color:rgb(.09,.45,.27)});y-=20;
  line('SURAT PENGAJUAN KLAIM SUBSIDI OPERASIONAL',true,12);
  for(const s of ['Nomor Klaim : '+c.claim_number+' (Versi '+c.current_version+')','Operator : '+c.operator_name,
    'Periode : '+months[Number(c.period_month)-1]+' '+c.period_year,'Jenis Kendaraan : '+c.vehicle_name,
    'Dasar Regulasi : '+c.regulation_title,'Penanggung Jawab : '+c.pic_name+' - '+c.pic_position])line(s);
  y-=8;line('RINCIAN PERHITUNGAN',true);for(const [label,key] of moneyRows)line(label+' : '+rupiah(c[key]),key==='calculated_subsidy');
  if(c.verified_at)line('SUBSIDI TERVERIFIKASI : '+rupiah(c.calculated_verified_subsidy),true);
  if(t.body_template)line(t.body_template);
  line('Yogyakarta, '+date.toLocaleDateString('id-ID',{timeZone:'Asia/Jakarta',dateStyle:'long'}));
  line(t.signatory_title??'Direktur Utama');y-=30;line(t.signatory_name??'( ____________________ )',true);
  page=doc.addPage([595,842]);y=788;line('Rincian Komponen dan Pendapatan',true,13);
  for(const i of b.items)line(`${i.category_code} ${i.category_name} | ${rupiah(i.calculated_total)} | ${i.verified_amount==null?'–':rupiah(i.verified_amount)}`);
  for(const r of b.revenues)line(`${r.revenue_code} ${r.revenue_name} | ${rupiah(r.nominal)} | ${r.verified_amount==null?'–':rupiah(r.verified_amount)}`);
  return Buffer.from(await doc.save());
}
@Controller('claim/claims/:id')
export class ClaimFilesController{
  @Post('documents')
  @UseInterceptors(FileInterceptor('file',{limits:{fileSize:15*1048576,files:1,fields:2}}))
  async evidence(@Req() req:FormRequest,@Res() res:Reply,@Param('id',ParseUUIDPipe) id:string,@Body() raw:unknown,
    @UploadedFile() f:{buffer:Buffer;originalname:string;mimetype:string}){
    const actor=await authorize(req,'claim.claim.edit',true);
    return respond(req,res,'/claim/'+id,async()=>{
      const input=validate(z.object({claim_item_id:z.uuid(),document_type_id:z.uuid()}).strict(),raw);
      if(!f || f.mimetype!=='application/pdf' || f.buffer.subarray(0,5).toString()!=='%PDF-')throw new BadRequestException('Pilih dokumen PDF yang valid.');
      let pages=0;
      try{pages=(await PDFDocument.load(f.buffer)).getPageCount();}catch{throw new BadRequestException('PDF tidak dapat dibaca.');}
      if(!pages)throw new BadRequestException('Dokumen PDF kosong.');
      const result=await storeFile(f,actor.id,async(tx,object)=>{
        const c=await lockedClaim(tx,id);editable(c.status);
        const [r]=(await tx.execute(sql`SELECT r.max_size_bytes,r.allowed_mime_types FROM claim_document_requirements r JOIN claim_items i ON i.cost_category_id=r.cost_category_id
          WHERE i.claim_id=${id} AND i.id=${input.claim_item_id} AND r.document_type_id=${input.document_type_id} FOR SHARE OF r`)).rows;
        if(!r||Number(r.max_size_bytes)<f.buffer.length || !String(r.allowed_mime_types).split(',').map(s=>s.trim()).includes(f.mimetype))
          throw new BadRequestException('Bukti tidak sesuai item atau batas ukuran.');
        const [e]=(await tx.execute(sql`INSERT INTO claim_evidence(claim_id,claim_item_id,document_type_id,object_id,page_count,uploaded_by)
          VALUES(${id},${input.claim_item_id},${input.document_type_id},${object},${pages},${actor.id})
          ON CONFLICT(claim_item_id,document_type_id) DO UPDATE SET object_id=excluded.object_id,page_count=excluded.page_count,
          uploaded_by=excluded.uploaded_by,uploaded_at=clock_timestamp() RETURNING id`)).rows;
        await auditClaim(tx,id,actor.id,'claim.evidence',{object,evidence:e.id});return e;
      });
      return {data:result,next:'/claim/'+id,message:'Dokumen bukti tersimpan.'};
    });
  }
  @Get('documents/:eid')
  async download(@Req() req:FormRequest,@Param('id',ParseUUIDPipe) id:string,@Param('eid',ParseUUIDPipe) eid:string){
    await authorize(req,'claim.claim.view');
    const [f]=(await db.execute(sql`SELECT f.* FROM file_objects f JOIN claim_evidence e ON f.id=e.object_id
      WHERE e.id=${eid} AND e.claim_id=${id} AND f.state='READY'`)).rows;
    if(!f)throw new NotFoundException();
    return new StreamableFile(await getObject(String(f.object_key),String(f.version_id),String(f.checksum)),{type:'application/pdf'});
  }
  @Get('pdf')
  async letter(@Req() req:FormRequest,@Param('id',ParseUUIDPipe) id:string){
    await authorize(req,'claim.claim.view');const b=await readClaim(id);
    return new StreamableFile(await pdf(b),{type:'application/pdf',disposition:'inline; filename="surat-'+String(b.claim.claim_number).replace(/[^\w-]/g,'')+'.pdf"'});
  }
  @Get('summary')
  async summary(@Req() req:FormRequest,@Param('id',ParseUUIDPipe) id:string){
    await authorize(req,'claim.claim.view');const b=await readClaim(id);
    const rows:unknown[][]=[['RINGKASAN PENGAJUAN KLAIM'],['Nomor Klaim',b.claim.claim_number],['Operator',b.claim.operator_name],
      ['Periode',b.claim.period_month,b.claim.period_year],['Penanggung Jawab',b.claim.pic_name,b.claim.pic_position],
      ['Status',b.claim.status],...moneyRows.map(([label,k])=>[label,b.claim[k]]),['CHECKLIST DOKUMEN']];
    for(const i of b.items)for(const r of b.requirements.filter(x=>x.cost_category_id===i.cost_category_id)){
      rows.push([i.category_code,i.category_name,r.name,r.is_mandatory?'Wajib':'Opsional',
        b.documents.some(d=>d.claim_item_id===i.id && d.document_type_id===r.document_type_id)?'Sudah diunggah':'Belum diunggah']);
    }
    rows.push(['DATA YANG BELUM TERSEDIA'],...b.validation.warnings.map(x=>[x]),...b.validation.blockingErrors.map(x=>[x]));
    return new StreamableFile(Buffer.from('\ufeff'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n'),{
      type:'text/csv; charset=utf-8',disposition:'attachment; filename="ringkasan-'+String(b.claim.claim_number).replace(/[^\w-]/g,'')+'.csv"'});
  }
}
