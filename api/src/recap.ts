import {Controller,Get,NotFoundException,Param,Query,Req,StreamableFile} from '@nestjs/common';
import {sql} from 'drizzle-orm';
import {db} from './db';
import {authorize,type RequestContext} from './access';
import {buildReportPdf} from './presentation/report-pdf';
import {buildReportXlsx} from './presentation/report-export';
import {fleetReport,statusLabels} from './fleet-report';
import {fileAudit} from './files';

const month=(s:string)=>new Intl.DateTimeFormat('id-ID',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(s+'-01T00:00:00Z'));
const currency=(s:string)=>'Rp '+(new Intl.NumberFormat('id-ID',{maximumFractionDigits:0}).format as unknown as (s:string)=>string)(s);
type Group={reportId:string|null;reference:string;ordinal:number|null;brand:string;company:string|null;buses:number;revenue:string};
async function months(){
  return (await db.execute(sql`SELECT * FROM monthly_recap ORDER BY key`)).rows.map(row=>({...row,
    key:String(row.key),label:month(String(row.key)),groups:row.groups as Group[],revenue:String(row.revenue),cumulative:String(row.cumulative),
    contracts:Number(row.contracts),buses:Number(row.buses),year_total:String(row.year_total)}));
}
@Controller('branding/recap')
export class RecapController{
  @Get('months')
  async months(@Req() req:RequestContext){await authorize(req,'branding.reports.view');return months();}
  @Get('live')
  async live(@Req() req:RequestContext,@Query() query:Record<string,string>){
    await authorize(req,'branding.reports.view');
    return fleetReport(query);
  }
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
    let groups:{label:string;start:number;count:number}[]|undefined;
    let headers:string[],rows:string[][],title:string,widths:number[],totalRow:string[]|undefined;
    if(kind==='months'){
      const data=(await months()).filter(r=>!query.year || r.key.startsWith(query.year+'-'));
      title='Rekap Pendapatan Branding';headers=['No','Bulan','Kontrak Aktif','Bus Terpasang','Pendapatan Bulan','Kumulatif','Klaim'];widths=[20,110,54,54,96,96,85];
      rows=data.flatMap((r,i)=>[[String(i+1),r.label,String(r.contracts),String(r.buses),currency(r.revenue),currency(r.cumulative),r.groups.every(g=>g.reportId)?"Sudah diklaim":r.groups.some(g=>g.reportId)?"Sebagian":"Belum diklaim"],
        ...r.groups.map(g=>['','  '+g.brand+(g.ordinal?' · '+g.reference+' · Termin '+g.ordinal:'')+(g.company?' · '+g.company:''),'',String(g.buses),currency(g.revenue),'',g.reportId?'Sudah diklaim':'Belum diklaim'])]);
      const total=query.year?data[0]?.year_total:data.at(-1)?.cumulative;
      totalRow=['',query.year?'TOTAL TAHUN '+query.year:'TOTAL SELURUH PERIODE','','',currency(total??'0'),currency(total??'0'),''];
    }else if(kind==='buses'){
      const report=await fleetReport(query);
      title='Rekap Bus Branding Live';
      headers=['No','Jalur','No. Lambung','No. Polisi','Tipe Bus',...report.columns.map(c=>c.area+' '+c.label)];
      const outdoors=report.columns.filter(c=>c.area==='Outdoor').length;
      groups=[{label:'Identitas bus',start:0,count:5},{label:'Outdoor',start:5,count:outdoors},{label:'Indoor',start:5+outdoors,count:report.columns.length-outdoors}];
      widths=[22,39,45,65,50,...report.columns.map(()=>540/report.columns.length)];
      rows=report.rows.map((b,i)=>[String(i+1),b.route??'-',b.hull??'-',b.plate,b.type??'-',
        ...b.cells.map(c=>c.entries.length?c.entries.map(e=>e.material+' ('+statusLabels[e.status]+')').join(' / '):statusLabels[c.status])]);
    }else throw new NotFoundException();
    const format=['csv','xlsx'].includes(query.format)?query.format:'pdf';
    const data={title,headers,rows,totalRow};
    let bytes:Uint8Array,type:string;
    if(format==='xlsx'){bytes=buildReportXlsx(data);type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';}
    else if(format==='csv'){
      type='text/csv; charset=utf-8';const table=[headers,...rows,...(totalRow?[totalRow]:[])];
      bytes=Buffer.from('\uFEFF'+table.map(line=>line.map(cell=>'"'+(/^[=+@-]/.test(cell)?"'":"")+cell.replaceAll('"','""')+'"').join(',')).join('\r\n'));
    }else{type='application/pdf';bytes=await buildReportPdf({...data,columnGroups:groups,orientation:kind==='buses'?'landscape':'portrait',columns:headers.map((header,index)=>({header:groups?header.replace(/^(Outdoor|Indoor) /,''):header,w:widths[index]}))});}
    await db.transaction(tx=>fileAudit(tx,actor.id,actor.id,'recap.export.'+kind));
    return new StreamableFile(bytes,{type,disposition:'attachment; filename="'+title.replaceAll(' ','-')+'.'+format+'"'});
  }
}
