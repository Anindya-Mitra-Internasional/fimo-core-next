import {BadRequestException,Controller,ForbiddenException,Get,Query,Req} from '@nestjs/common';
import {sql} from 'drizzle-orm';
import {authorize,type RequestContext} from './access';
import {db} from './db';

const scopes=[
 ['agent_branding_fleet','Armada saat ini','branding.bus.view','no_polisi'],
 ['agent_branding_bookings','Booking Branding','branding.booking.view','reference_no'],
 ['agent_branding_revenue_monthly','Pendapatan bulanan','branding.reports.view','period'],
 ['agent_branding_nota_dinas','Nota Dinas','branding.documents.view','created_at'],
 ['agent_claim_summary','Ringkasan klaim','claim.claim.view','claim_number'],
 ['agent_claim_items','Rincian biaya klaim','claim.claim.view','claim_number'],
 ['agent_claim_subsidy_monthly','Subsidi per bulan','claim.reports.view','period'],
 ['agent_claim_documents','Dokumen klaim','claim.claim.view','uploaded_at'],
 ['agent_audit_recent','Audit terbaru','superadmin','occurred_at']
] as const;
@Controller('agent')
export class AgentController {
  @Get()
  async inspect(@Req() req:RequestContext,@Query('scope') scope?:string){
    const actor=await authorize(req,'agent.use');
    const allowed=scopes.filter(([, ,p])=>p==='superadmin'?actor.role==='superadmin':actor.permissions.includes(p));
    const menu=allowed.map(([id,label])=>({id,label}));
    if(!scope)return {menu,rows:[]};
    const item=scopes.find(s=>s[0]===scope);
    if(!item)throw new BadRequestException('Scope tidak dikenal.');
    if(!allowed.includes(item))throw new ForbiddenException();
    return db.transaction(async tx=>{
      await tx.execute(sql`SELECT set_config('fimo.agent_scope',${scope},true)`);
      const result=await tx.execute(sql`SELECT * FROM ${sql.identifier(item[0])} WHERE current_setting('fimo.agent_scope')=${scope} ORDER BY ${sql.identifier(item[3])} DESC LIMIT 100`);
      await tx.execute(sql`INSERT INTO agent_queries(actor_id,scope,rows_returned) VALUES(${actor.id},${scope},${result.rows.length})`);
      return {menu,rows:result.rows};
    });
  }
}
