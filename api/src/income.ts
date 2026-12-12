import {BadRequestException,Body,ConflictException,Controller,ForbiddenException,Get,NotFoundException,Param,ParseUUIDPipe,Post,Req,Res,StreamableFile} from '@nestjs/common';
import {createHash} from 'node:crypto';
import {sql} from 'drizzle-orm';
import {PDFDocument,StandardFonts,rgb,degrees,PageSizes} from 'pdf-lib';
import {z} from 'zod';
import {authorize,type RequestContext} from './access';
import {db} from './db';
import {fileAudit,storeFile,type Tx} from './files';
import {getObject,readIncomeAttachment} from './objects';
import {buildReportPdf} from './presentation/report-pdf';

const itemKey=z.string().refine(key=>{
  const parts=key.split('::');
  return parts.length===2 && z.uuid().safeParse(parts[0]).success &&
    (z.uuid().safeParse(parts[1]).success || /^\d{4}-(0[1-9]|1[012])$/.test(parts[1]));
});
const keys=z.array(itemKey).min(1).refine(v=>new Set(v).size===v.length);
const paymentDates=z.record(itemKey,z.iso.date());
const month=z.string().regex(/^\d{4}-(0[1-9]|1[012])$/);
function monthName(value:string) {return new Intl.DateTimeFormat('id-ID',{year:'numeric',month:'long',timeZone:'UTC'}).format(new Date(value+'-01T00:00:00Z'));}
const rupiah=(n:string)=>'Rp '+(new Intl.NumberFormat('id-ID',{maximumFractionDigits:0}).format as unknown as (s:string)=>string)(n);
type DocumentRef={id:string;file_name:string;checksum:string;version_id:string;object_key:string};
type IncomeItem={id:string;key:string;referenceNo:string;brandName:string;companyName:string;revenueMonth:string;status:string;
  principal:string;outdoorPenalty:string;indoorPenalty:string;appPenalty:string;days:number;settled:string|null;
  installmentId:string|null;ordinal:number|null;due:string|null; buses:number;amount:string;members:unknown[];documents:DocumentRef[];total:string;subtotal:string;claimed:boolean};
const projection=sql`c.id,c.key,c.reference_no AS "referenceNo",c.brand_name AS "brandName",coalesce(c.company_name,'') AS "companyName",
  to_char(c.revenue_month,'YYYY-MM') AS "revenueMonth",c.status,c.buses,c.claimed,c.ordinal,c.due_date::text AS due,c.installment_id AS "installmentId"`;
async function selection(tx:Tx,selected:string[],dates:Record<string,string>) {
  const scheduled=selected.filter(k=>k.split("::")[1].length===36);
  if(scheduled.length!==Object.keys(dates).length || scheduled.some(k=>!dates[k]))
    throw new BadRequestException("Isi tanggal uang diterima untuk setiap termin terpilih.");
  const result=await tx.execute(sql`WITH priced AS (
    SELECT source.*,p.days,p.settled,coalesce(p.outdoor_penalty,0) op,coalesce(p.indoor_penalty,0) ip,coalesce(p.app_penalty,0) ap,
      source.amount+coalesce(p.outdoor_penalty,0)+coalesce(p.indoor_penalty,0)+coalesce(p.app_penalty,0) gross
    FROM income_candidates source LEFT JOIN branding_claim_penalties(${JSON.stringify(dates)}::jsonb) p USING(installment_id)
    WHERE source.key IN(SELECT jsonb_array_elements_text(${JSON.stringify(selected)}::jsonb))
  )
  SELECT ${projection},c.members,c.amount::text principal,c.gross::text amount,c.days,c.settled::text,
    c.op::text AS "outdoorPenalty",c.ip::text AS "indoorPenalty",c.ap::text AS "appPenalty",sum(c.gross) OVER()::text AS total,
    sum(c.gross) OVER(PARTITION BY c.id)::text AS subtotal,coalesce((
      SELECT jsonb_agg(jsonb_build_object('id',d.id,'file_name',f.file_name,'object_key',f.object_key,'version_id',f.version_id,'checksum',f.checksum) ORDER BY d.doc_type,d.id)
      FROM branding_clients bc JOIN admin_documents d ON bc.id=d.record_id AND d.current JOIN file_objects f ON f.id=d.object_id
      WHERE bc.brand_key=c.brand_key AND bc.company_key=c.company_key),'[]'::jsonb) AS documents
    FROM priced c ORDER BY c.key`);
  const items=result.rows as unknown as IncomeItem[];
  if(items.length!==selected.length || items.some(i=>i.claimed))throw new ConflictException('Sebagian data sudah dilaporkan atau tidak lagi tersedia.');
  return items;
}
const fingerprint=(period:string,items:IncomeItem[])=>createHash('sha256').update(JSON.stringify([period,items])).digest('hex');
async function appendPortrait(output:PDFDocument,bytes:Buffer){
  const source=await PDFDocument.load(bytes);
  for(const original of source.getPages()){
    const page=output.addPage(PageSizes.A4);
    if(!original.node.Contents())continue;
    const box=original.getCropBox();
    const angle=((original.getRotation().angle%360)+360)%360;
    const sideways=angle===90||angle===270;
    const width=sideways?box.height:box.width,height=sideways?box.width:box.height;
    const scale=Math.min(page.getWidth()/width,page.getHeight()/height);
    const embedded=await output.embedPage(original,{left:box.x,bottom:box.y,right:box.x+box.width,top:box.y+box.height});
    const x=(page.getWidth()-width*scale)/2+(angle===180||angle===270?width*scale:0);
    const y=(page.getHeight()-height*scale)/2+(angle===90||angle===180?height*scale:0);
    page.drawPage(embedded,{x,y,xScale:scale,yScale:scale,rotate:degrees(-angle)});
  }
}

export async function incomePdf(title:string,items:IncomeItem[]) {
  const bytes=await buildReportPdf({title,prominentTransitLogo:true,orientation:'portrait',
    columns:[{header:'No',w:25,align:'c'},{header:'Branding',w:105},{header:'Perusahaan',w:128},{header:'Periode data',w:79},{header:'Bus',w:36,align:'c'},{header:'Nominal',w:142,align:'r'}],
    rows:items.map((i,index)=>[String(index+1),i.brandName,i.companyName||'—',monthName(i.revenueMonth),String(i.buses),rupiah(i.amount)]),
    totalRow:['','TOTAL','','','',rupiah(items[0].total)]});
  const output=await PDFDocument.load(bytes);
  const font=await output.embedFont(StandardFonts.Helvetica),bold=await output.embedFont(StandardFonts.HelveticaBold);
  const missing:string[]=[];
  for(const group of new Set(items.map(i=>i.id))){
    const rows=items.filter(i=>i.id===group),first=rows[0];
    let divider=output.addPage(PageSizes.A4),y=640;
    const green=rgb(.055,.29,.192);
    function line(text:string,size:number,heavy=false){
      const face=heavy?bold:font,width=divider.getWidth();
      const write=(part:string)=>{
        if(y<64){divider=output.addPage(PageSizes.A4);y=770;}
        divider.drawText(part,{x:(width-face.widthOfTextAtSize(part,size))/2,y,size,font:face,color:green});y-=size+7;
      };
      let part='';
      for(const char of text){
        let safe=char;
        try{face.encodeText(char);}catch{safe='?';}
        if(face.widthOfTextAtSize(part+safe,size)>width-90){write(part);part='';}
        part+=safe;
      }
      write(part);y-=5;
    }
    line('DOKUMEN PENDUKUNG BRANDING',18,true);line(first.brandName,22,true);line(first.companyName||'Perusahaan tidak tercatat',15);
    line('Periode data: '+rows.map(i=>monthName(i.revenueMonth)).join(', '),12);line('Referensi: '+first.referenceNo,11);line(rupiah(first.subtotal),14,true);
    for(const item of rows.filter(i=>i.installmentId)){
      line('Termin '+item.ordinal+' | Jatuh tempo '+item.due+' | Realisasi '+item.settled,11);
      line('Pokok '+rupiah(item.principal)+' | Hari denda '+item.days,11);
      line('Denda outdoor '+rupiah(item.outdoorPenalty)+' | Indoor '+rupiah(item.indoorPenalty)+' | App '+rupiah(item.appPenalty),11);
      line('Jumlah '+rupiah(item.amount),12,true);
    }
    if(!first.documents.length)line('Belum ada berkas PDF pendukung pada Dokumen Branding.',11);
    for(const doc of first.documents){
      const attachment=await readIncomeAttachment(doc.object_key,doc.version_id,doc.checksum);
      if(!attachment){
        missing.push(first.referenceNo+' / '+doc.file_name);
        line('Lampiran perlu dipulihkan: '+doc.file_name,11);
        continue;
      }
      await appendPortrait(output,attachment);
    }
  }
  return {bytes:Buffer.from(await output.save()),missing};
}
@Controller('branding/income')
export class IncomeController {
  @Get()
  async page(@Req() req:RequestContext) {
    const actor=await authorize(req,'branding.reports.view');
    const items=actor.permissions.includes('branding.booking.view')?(await db.execute(sql`SELECT ${projection},coalesce(i.amount,c.amount)::text amount FROM income_candidates c
      LEFT JOIN income_items i ON i.group_id=c.id AND (i.installment_id=c.installment_id OR
        (i.installment_id IS NULL AND c.installment_id IS NULL AND i.revenue_month=c.revenue_month)) ORDER BY c.revenue_month,c.brand_name`)).rows:[];
    const reports=(await db.execute(sql`SELECT r.id,r.title,r.report_month::text,r.created_at,f.file_name AS pdf_file_name
      FROM income_reports r JOIN file_objects f ON f.id=r.object_id ORDER BY r.created_at DESC LIMIT 100`)).rows;
    const monthly=actor.permissions.includes('branding.booking.view')?(await db.execute(sql`
      WITH companies AS (
        SELECT r.report_month,lower(trim(i.snapshot->>'companyName')) company_key,
          coalesce(nullif(min(trim(i.snapshot->>'companyName')),''),'Perusahaan tidak tercatat') company,
          sum(i.amount) amount
        FROM income_reports r JOIN income_items i ON i.report_id=r.id GROUP BY 1,2
      )
      SELECT to_char(report_month,'YYYY-MM') AS "month",sum(amount)::text total,
        jsonb_agg(jsonb_build_object('name',company,'amount',amount::text) ORDER BY amount DESC,company) companies
      FROM companies GROUP BY report_month ORDER BY report_month DESC`)).rows:[];
    return {items,reports,monthly};
  }
  @Post('total')
  async total(@Req() req:RequestContext,@Body() raw:unknown){
    const actor=await authorize(req,'branding.reports.view');if(!actor.permissions.includes('branding.booking.view'))throw new ForbiddenException('Laporan memerlukan izin melihat Booking.');
    const parsed=z.union([keys,z.object({itemKeys:keys,paymentDates})]).safeParse(raw);
    if(!parsed.success)throw new BadRequestException();
    const data=Array.isArray(parsed.data)?{itemKeys:parsed.data,paymentDates:{}}:parsed.data;
    const items=await db.transaction(tx=>selection(tx,data.itemKeys,data.paymentDates));
    return {total:items[0].total};

  }
  @Post('reports')
  async generate(@Req() req:RequestContext,@Body() raw:unknown,@Res({passthrough:true}) response:{setHeader:(k:string,v:string)=>void}) {
    const actor=await authorize(req,'branding.reports.view',true);
    if(!actor.permissions.includes('branding.booking.view'))throw new ForbiddenException('Laporan memerlukan izin melihat Booking.');
    if(!actor.permissions.includes('branding.documents.view'))throw new ForbiddenException('Lampiran laporan memerlukan izin melihat Dokumen.');
    const parsed=z.object({action:z.enum(['preview','finalize']),reportMonth:month,itemKeys:keys,paymentDates:paymentDates.default({}),previewFingerprint:z.string().optional()}).strict().safeParse(raw);
    if(!parsed.success)throw new BadRequestException('Pilihan laporan tidak valid.');
    const input=parsed.data,items=await db.transaction(tx=>selection(tx,input.itemKeys,input.paymentDates));
    const hash=fingerprint(input.reportMonth,items),title='Laporan Pendapatan Branding Bulan '+monthName(input.reportMonth);
    if(input.action==='finalize' && hash!==input.previewFingerprint)throw new ConflictException('Data berubah, tinjau ulang pratinjau.');
    const name='Laporan-Pendapatan-Branding-'+input.reportMonth+'.pdf';
    const {bytes,missing}=await incomePdf(title,items);
    if(input.action==='finalize' && missing.length)throw new ConflictException('Pulihkan lampiran sebelum menyimpan: '+missing.join(', '));
    response.setHeader('Cache-Control','private, no-store');
    if(input.action==='preview') {
      if(missing.length)response.setHeader('X-FIMO-Missing-Attachments',String(missing.length));
      else response.setHeader('X-FIMO-Preview-Fingerprint',hash);
      await db.transaction(tx=>fileAudit(tx,actor.id,items[0].id,'income.preview'));
    } else {
      const report=await storeFile({buffer:bytes,mimetype:'application/pdf',originalname:name},actor.id,async(tx,objectId)=>{
        // Hold membership, document revisions and active ratios steady through finalization.
        await tx.execute(sql`SELECT id FROM booking_groups WHERE id IN
           (SELECT split_part(value,'::',1)::uuid FROM jsonb_array_elements_text(${JSON.stringify(input.itemKeys)}::jsonb)) ORDER BY id FOR UPDATE`);
        await tx.execute(sql`LOCK TABLE booking_details,booking_adjustments,admin_documents,branding_clients IN SHARE MODE`);
        const final=await selection(tx,input.itemKeys,input.paymentDates);
        if(hash!==fingerprint(input.reportMonth,final))throw new ConflictException('Data berubah, tinjau ulang pratinjau.');
        const [r]=(await tx.execute(sql`INSERT INTO income_reports(report_month,title,total,object_id,created_by)
          VALUES(${input.reportMonth+'-01'},${title},${final[0].total},${objectId},${actor.id}) RETURNING id`)).rows;
        for(const item of final)await tx.execute(sql`INSERT INTO income_items(report_id,group_id,revenue_month,amount,snapshot,installment_id)
          VALUES(${r.id},${item.id},${item.revenueMonth+'-01'},${item.amount},${JSON.stringify(item)}::jsonb,${item.installmentId})`);
        await fileAudit(tx,actor.id,String(r.id),'income.finalize');return r;
      });
      response.setHeader('X-FIMO-Report-Id',String(report.id));
    }
    return new StreamableFile(bytes,{type:'application/pdf',disposition:(input.action==='preview'?'inline':'attachment')+'; filename="'+name+'"'});
  }
  @Get('reports/:id')
  async read(@Req() req:RequestContext,@Param('id',ParseUUIDPipe) id:string) {
    const actor=await authorize(req,'branding.reports.view');
    if(!actor.permissions.includes('branding.documents.view'))throw new ForbiddenException('Lampiran laporan memerlukan izin melihat Dokumen.');
    const [file]=(await db.execute(sql`SELECT f.* FROM income_reports r JOIN file_objects f ON f.id=r.object_id WHERE r.id=${id}`)).rows;
    if(!file)throw new NotFoundException();
    const bytes=await getObject(String(file.object_key),String(file.version_id),String(file.checksum));
    await db.transaction(tx=>fileAudit(tx,actor.id,id,'income.download'));
    return new StreamableFile(bytes,{type:'application/pdf',disposition:'attachment; filename="'+file.file_name+'"'});
  }
}
