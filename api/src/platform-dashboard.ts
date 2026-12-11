import {Controller,Get,Req,Query} from '@nestjs/common';
import {dashboardCalendar} from './dashboard-calendar';
import {sql,type SQL} from 'drizzle-orm';
import {authorize,type RequestContext} from './access';
import {db} from './db';

@Controller('dashboard')
export class DashboardController{
  @Get("calendar")
  async calendar(@Req() req:RequestContext,@Query("start") start:string,@Query("end") end:string){
    const actor=await authorize(req,"platform.dashboard.view");
    return dashboardCalendar(actor.permissions,start,end);
  }
  @Get()
  async overview(@Req() req:RequestContext){
    const actor=await authorize(req,'platform.dashboard.view');
    return db.transaction(async tx=>{
      await tx.execute(sql`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY`);
      const read=async(p:string,query:SQL)=>actor.permissions.includes(p)?(await tx.execute(query)).rows:[];
      const [today]=(await tx.execute(sql`SELECT booking_today()::text today`)).rows;
      const buses=await read('branding.bus.view',sql`SELECT id,no_polisi,hull_no,route FROM buses ORDER BY id`);
      const bookings=await read('branding.booking.view',sql`SELECT d.id,d.bus_id,d.created_at,g.brand_name,g.company_name,g.reference_no,
        g.start_date::text,g.end_date::text,d.status,
        jsonb_build_object('no_polisi',i.bus_no_polisi_snapshot) branding_buses FROM booking_details d JOIN booking_groups g ON d.group_id=g.id
        JOIN booking_bus_identity i ON i.booking_id=d.id ORDER BY d.created_at DESC`);
      const claims=await read('claim.claim.view',sql`SELECT id,status,operator_name,claim_number,period_month,period_year,created_at FROM claims WHERE archived_at IS NULL ORDER BY created_at DESC`);
      const spm=await read('spm.view',sql`SELECT to_char(created_at AT TIME ZONE 'Asia/Jakarta','YYYY-MM') AS month,count(*)::int count FROM spm_findings GROUP BY 1`);
      const revenue=await read('branding.reports.view',sql`SELECT key,revenue,year_total FROM monthly_recap ORDER BY key`);
      const pipeline=await read('branding.reports.view',sql`SELECT CASE WHEN g.end_date<booking_today() THEN 'SELESAI' ELSE d.status END status,
        sum((v.effective_snapshot->>'totalWithPpn')::numeric)::text value FROM booking_details d JOIN booking_groups g ON g.id=d.group_id JOIN booking_values v ON v.id=d.id GROUP BY 1`);
      const [subsidy]=await read('claim.reports.view',sql`SELECT coalesce(sum(requested),0)::text requested,coalesce(sum(disbursed),0)::text approved,
        coalesce(round(100*sum(disbursed)/nullif(sum(requested),0)),0)::int pct FROM claim_monthly_recap WHERE extract(year FROM period)=extract(year FROM booking_today())`);
      return {today:today.today,buses,bookings,claims,spm,revenue,pipeline,subsidy};
    });
  }
}
