import {BadRequestException,Body,ConflictException,Controller,ForbiddenException,Get,NotFoundException,Param,ParseUUIDPipe,Post,Req,Res,StreamableFile} from '@nestjs/common';
import {createHash} from 'node:crypto';
import {sql} from 'drizzle-orm';
import {PDFDocument,StandardFonts,rgb} from 'pdf-lib';
import {z} from 'zod';
import {authorize,type RequestContext} from './access';
import {db} from './db';
import {fileAudit,storeFile,type Tx} from './files';
import {getObject} from './objects';
import {buildReportPdf} from './presentation/report-pdf';

const keys=z.array(z.string().regex(/^[0-9a-f-]{36}::\d{4}-(0[1-9]|1[012])$/)).min(1).refine(v=>new Set(v).size===v.length);
const month=z.string().regex(/^\d{4}-(0[1-9]|1[012])$/);
function monthName(value:string) {return new Intl.DateTimeFormat('id-ID',{year:'numeric',month:'long',timeZone:'UTC'}).format(new Date(value+'-01T00:00:00Z'));}
const rupiah=(n:string)=>'Rp '+(new Intl.NumberFormat('id-ID',{maximumFractionDigits:0}).format as unknown as (s:string)=>string)(n);
type DocumentRef={id:string;file_name:string;checksum:string;version_id:string;object_key:string};
type IncomeItem={id:string;key:string;referenceNo:string;brandName:string;companyName:string;revenueMonth:string;status:string;
  buses:number;amount:string;members:unknown[];documents:DocumentRef[];total:string;subtotal:string;claimed:boolean};
const projection=sql`c.id,c.key,c.reference_no AS "referenceNo",c.brand_name AS "brandName",coalesce(c.company_name,'') AS "companyName",
  to_char(c.revenue_month,'YYYY-MM') AS "revenueMonth",c.status,c.buses,c.amount::text,c.claimed`;
async function selection(tx:Tx,selected:string[]) {
  const result=await tx.execute(sql`SELECT ${projection},c.members,sum(c.amount) OVER()::text AS total,
    sum(c.amount) OVER(PARTITION BY c.id)::text AS subtotal,coalesce((
      SELECT jsonb_agg(jsonb_build_object('id',d.id,'file_name',f.file_name,'object_key',f.object_key,'version_id',f.version_id,'checksum',f.checksum) ORDER BY d.doc_type,d.id)
      FROM branding_clients bc JOIN admin_documents d ON bc.id=d.record_id AND d.current JOIN file_objects f ON f.id=d.object_id
      WHERE bc.brand_key=c.brand_key AND bc.company_key=c.company_key),'[]'::jsonb) AS documents
    FROM income_candidates c WHERE c.key IN(SELECT jsonb_array_elements_text(${JSON.stringify(selected)}::jsonb)) ORDER BY c.key`);
  const items=result.rows as unknown as IncomeItem[];
  if(items.length!==selected.length || items.some(i=>i.claimed))throw new ConflictException('Sebagian data sudah dilaporkan atau tidak lagi tersedia.');
  return items;
}
const fingerprint=(period:string,items:IncomeItem[])=>createHash('sha256').update(JSON.stringify([period,items])).digest('hex');
async function pdf(title:string,items:IncomeItem[]) {
  const bytes=await buildReportPdf({title,subtitle:'Rincian branding terpilih untuk pelaporan pendapatan. Periode data dapat berbeda dari bulan laporan.',
    orientation:'landscape',columns:[{header:'No',w:30,align:'c'},{header:'Nama Branding',w:165},{header:'Perusahaan',w:150},{header:'Periode Data',w:115,align:'c'},{header:'Armada',w:60,align:'c'},{header:'Nominal',w:160,align:'r'}],
    rows:items.map((i,index)=>[String(index+1),i.brandName,i.companyName||'—',monthName(i.revenueMonth),String(i.buses),rupiah(i.amount)]),
    totalRow:['','TOTAL','','','',rupiah(items[0].total)],fileNote:'Nominal menggunakan nilai branding efektif terbaru; Override Total aktif telah diperhitungkan.'});
  const output=await PDFDocument.load(bytes);
  const font=await output.embedFont(StandardFonts.Helvetica),bold=await output.embedFont(StandardFonts.HelveticaBold);
  for(const group of new Set(items.map(i=>i.id))){
    const rows=items.filter(i=>i.id===group),first=rows[0];
    const divider=output.addPage([841.89,595.28]),green=rgb(.055,.29,.192);
    divider.drawRectangle({x:40,y:40,width:761.89,height:515.28,borderWidth:1.2,borderColor:green});
    const line=(text:string,y:number,size:number,heavy=false)=>{
      const face=heavy?bold:font;divider.drawText(text,{x:Math.max(42,(841.89-face.widthOfTextAtSize(text,size))/2),y,size,font:face,color:green});
    };
    line('DOKUMEN PENDUKUNG BRANDING',390,17,true);line(first.brandName,345,22,true);line(first.companyName||'Perusahaan tidak tercatat',312,15);
    line('Periode data: '+rows.map(i=>monthName(i.revenueMonth)).join(', '),282,12);line('Referensi: '+first.referenceNo,260,10);line(rupiah(first.subtotal),230,14,true);
    if(!first.documents.length)line('Belum ada berkas PDF pendukung pada Dokumen Branding.',180,11);
    for(const doc of first.documents){
      const source=await PDFDocument.load(await getObject(doc.object_key,doc.version_id,doc.checksum));
      for(const page of await output.copyPages(source,source.getPageIndices()))output.addPage(page);
    }
  }
  return Buffer.from(await output.save());
}
@Controller('branding/income')
export class IncomeController {
  @Get()
  async page(@Req() req:RequestContext) {
    const actor=await authorize(req,'branding.reports.view');
    const items=actor.permissions.includes('branding.booking.view')?(await db.execute(sql`SELECT ${projection} FROM income_candidates c ORDER BY c.revenue_month,c.brand_name`)).rows:[];
    const reports=(await db.execute(sql`SELECT r.id,r.title,r.report_month::text,r.created_at,f.file_name AS pdf_file_name
      FROM income_reports r JOIN file_objects f ON f.id=r.object_id ORDER BY r.created_at DESC LIMIT 100`)).rows;
    return {items,reports};
  }
  @Post('total')
  async total(@Req() req:RequestContext,@Body() raw:unknown){
    const actor=await authorize(req,'branding.reports.view');if(!actor.permissions.includes('branding.booking.view'))throw new ForbiddenException();
    const parsed=keys.safeParse(raw);if(!parsed.success)throw new BadRequestException();
    return (await db.execute(sql`SELECT coalesce(sum(amount),0)::text AS total FROM income_candidates WHERE NOT claimed
      AND key IN(SELECT jsonb_array_elements_text(${JSON.stringify(parsed.data)}::jsonb))`)).rows[0];
  }
  @Post('reports')
  async generate(@Req() req:RequestContext,@Body() raw:unknown,@Res({passthrough:true}) response:{setHeader:(k:string,v:string)=>void}) {
    const actor=await authorize(req,'branding.reports.view',true);
    if(!['branding.booking.view','branding.documents.view'].every(p=>actor.permissions.includes(p)))throw new ForbiddenException();
    const parsed=z.object({action:z.enum(['preview','finalize']),reportMonth:month,itemKeys:keys,previewFingerprint:z.string().optional()}).strict().safeParse(raw);
    if(!parsed.success)throw new BadRequestException('Pilihan laporan tidak valid.');
    const input=parsed.data,items=await db.transaction(tx=>selection(tx,input.itemKeys));
    const hash=fingerprint(input.reportMonth,items),title='Laporan Pendapatan Branding Bulan '+monthName(input.reportMonth);
    if(input.action==='finalize' && hash!==input.previewFingerprint)throw new ConflictException('Data berubah, tinjau ulang pratinjau.');
    const name='Laporan-Pendapatan-Branding-'+input.reportMonth+'.pdf',bytes=await pdf(title,items);
    response.setHeader('Cache-Control','private, no-store');
    if(input.action==='preview') {
      response.setHeader('X-FIMO-Preview-Fingerprint',hash);
      await db.transaction(tx=>fileAudit(tx,actor.id,items[0].id,'income.preview'));
    } else {
      const report=await storeFile({buffer:bytes,mimetype:'application/pdf',originalname:name},actor.id,async(tx,objectId)=>{
        // Hold membership, document revisions and active ratios steady through finalization.
        await tx.execute(sql`SELECT id FROM booking_groups WHERE id IN
           (SELECT split_part(value,'::',1)::uuid FROM jsonb_array_elements_text(${JSON.stringify(input.itemKeys)}::jsonb)) ORDER BY id FOR UPDATE`);
        await tx.execute(sql`LOCK TABLE booking_details,booking_adjustments,admin_documents,branding_clients IN SHARE MODE`);
        const final=await selection(tx,input.itemKeys);
        if(hash!==fingerprint(input.reportMonth,final))throw new ConflictException('Data berubah, tinjau ulang pratinjau.');
        const [r]=(await tx.execute(sql`INSERT INTO income_reports(report_month,title,total,object_id,created_by)
          VALUES(${input.reportMonth+'-01'},${title},${final[0].total},${objectId},${actor.id}) RETURNING id`)).rows;
        for(const item of final)await tx.execute(sql`INSERT INTO income_items(report_id,group_id,revenue_month,amount,snapshot)
          VALUES(${r.id},${item.id},${item.revenueMonth+'-01'},${item.amount},${JSON.stringify(item)}::jsonb)`);
        await fileAudit(tx,actor.id,String(r.id),'income.finalize');return r;
      });
      response.setHeader('X-FIMO-Report-Id',String(report.id));
    }
    return new StreamableFile(bytes,{type:'application/pdf',disposition:(input.action==='preview'?'inline':'attachment')+'; filename="'+name+'"'});
  }
  @Get('reports/:id')
  async read(@Req() req:RequestContext,@Param('id',ParseUUIDPipe) id:string) {
    const actor=await authorize(req,'branding.reports.view');
    if(!actor.permissions.includes('branding.documents.view'))throw new ForbiddenException();
    const [file]=(await db.execute(sql`SELECT f.* FROM income_reports r JOIN file_objects f ON f.id=r.object_id WHERE r.id=${id}`)).rows;
    if(!file)throw new NotFoundException();
    const bytes=await getObject(String(file.object_key),String(file.version_id),String(file.checksum));
    await db.transaction(tx=>fileAudit(tx,actor.id,id,'income.download'));
    return new StreamableFile(bytes,{type:'application/pdf',disposition:'attachment; filename="'+file.file_name+'"'});
  }
}
