import {Controller,Get,NotFoundException,Param,Query,Req,StreamableFile} from '@nestjs/common';
import {sql} from 'drizzle-orm';
import {db} from './db';
import {authorize,type RequestContext} from './access';
import {buildReportPdf} from './presentation/report-pdf';
import {buildReportXlsx} from './presentation/report-export';
import {fileAudit} from './files';

const month=(s:string)=>new Intl.DateTimeFormat('id-ID',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(s+'-01T00:00:00Z'));
const currency=(s:string)=>'Rp '+(new Intl.NumberFormat('id-ID',{maximumFractionDigits:0}).format as unknown as (s:string)=>string)(s);
type Group={brand:string;company:string|null;buses:number;revenue:string};
async function months(){
  return (await db.execute(sql`SELECT * FROM monthly_recap ORDER BY key`)).rows.map(row=>({...row,
    key:String(row.key),label:month(String(row.key)),groups:row.groups as Group[],revenue:String(row.revenue),cumulative:String(row.cumulative),
    contracts:Number(row.contracts),buses:Number(row.buses),year_total:String(row.year_total)}));
}
async function fleet(){
  return (await db.execute(sql`SELECT * FROM live_fleet_recap ORDER BY CASE WHEN "hullNo" ~ '^[0-9]+$' THEN "hullNo"::numeric END NULLS LAST,"noPolisi"`)).rows;
}
@Controller('branding/recap')
export class RecapController{
  @Get('months')
  async months(@Req() req:RequestContext){await authorize(req,'branding.reports.view');return months();}
  @Get('buses')
  async buses(@Req() req:RequestContext){
    await authorize(req,'branding.reports.view');
    return db.transaction(async tx=>{
      await tx.execute(sql`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY`);
      const rows=(await tx.execute(sql`SELECT * FROM live_fleet_recap ORDER BY "noPolisi"`)).rows;
      const [count]=(await tx.execute(sql`SELECT count(*)::int AS n FROM booking_details d JOIN booking_groups g ON g.id=d.group_id
        WHERE d.status<>'SELESAI' AND booking_today() BETWEEN g.start_date AND g.end_date`)).rows;
      return {rows,liveBookingCount:count.n};
    });
  }
  @Get(':kind/export')
  async export(@Req() req:RequestContext,@Param('kind') kind:string,@Query() query:Record<string,string>) {
    const actor=await authorize(req,'branding.reports.view');
    let headers:string[],rows:string[][],title:string,widths:number[],totalRow:string[]|undefined;
    if(kind==='months'){
      const data=(await months()).filter(r=>!query.year || r.key.startsWith(query.year+'-'));
      title='Rekap Pendapatan Branding';headers=['No','Bulan','Kontrak Aktif','Bus Terpasang','Pendapatan Bulan','Kumulatif'];widths=[24,140,70,70,106,105];
      rows=data.flatMap((r,i)=>[[String(i+1),r.label,String(r.contracts),String(r.buses),currency(r.revenue),currency(r.cumulative)],
        ...r.groups.map(g=>['','  '+g.brand+(g.company?' · '+g.company:''),'',String(g.buses),currency(g.revenue),''])]);
      const total=query.year?data[0]?.year_total:data.at(-1)?.cumulative;
      totalRow=['',query.year?'TOTAL TAHUN '+query.year:'TOTAL SELURUH PERIODE','','',currency(total??'0'),currency(total??'0')];
    }else if(kind==='buses'){
      const list=await fleet(),route=list.some(r=>r.route===query.jalur)?query.jalur:undefined,brand=list.some(r=>r.brandName===query.brand)?query.brand:undefined;
      const found=list.filter(r=>(!route||r.route===route)&&(!brand||r.brandName===brand)&&[r.noPolisi,r.hullNo,r.route,r.busType,r.brandName,r.referenceNo].join(' ').toLowerCase().includes((query.q??'').trim().toLowerCase()));
      title='Rekap Bus Branding';headers=['No','Jalur','No. Lambung','Status','No Polisi','Type','Nama Brand','Awal Penayangan','Akhir Penayangan','Referensi','Terpasang'];widths=[24,42,48,70,68,96,104,68,68,92,82];
      rows=found.map((r,i)=>[i+1,r.route,r.hullNo,r.active?'Terpasang':'Tanpa branding',r.noPolisi,r.busType,r.brandName,r.startDate,r.endDate,r.referenceNo,r.placementLabel].map(v=>String(v??'-')));
    }else throw new NotFoundException();
    const format=['csv','xlsx'].includes(query.format)?query.format:'pdf';
    const data={title,headers,rows,totalRow};
    let bytes:Uint8Array,type:string;
    if(format==='xlsx'){bytes=buildReportXlsx(data);type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';}
    else if(format==='csv'){
      type='text/csv; charset=utf-8';const table=[headers,...rows,...(totalRow?[totalRow]:[])];
      bytes=Buffer.from('\uFEFF'+table.map(line=>line.map(cell=>'"'+(/^[=+@-]/.test(cell)?"'":"")+cell.replaceAll('"','""')+'"').join(',')).join('\r\n'));
    }else{type='application/pdf';bytes=await buildReportPdf({...data,orientation:kind==='buses'?'landscape':'portrait',columns:headers.map((header,index)=>({header,w:widths[index]}))});}
    await db.transaction(tx=>fileAudit(tx,actor.id,actor.id,'recap.export.'+kind));
    return new StreamableFile(bytes,{type,disposition:'attachment; filename="'+title.replaceAll(' ','-')+'.'+format+'"'});
  }
}
