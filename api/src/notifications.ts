import {BadRequestException,Body,Controller,Get,NotFoundException,Patch,Param,ParseUUIDPipe,Post,Query,Req} from '@nestjs/common';
import {sql} from 'drizzle-orm';
import {z} from 'zod';
import {db} from './db';
import {authorize,type RequestContext,type Staff} from './access';
import {fileAudit,type Tx} from './files';

function visible(actor:Staff) {
  const result=[];
  if(actor.permissions.includes('branding.booking.view'))result.push('branding');
  if(actor.permissions.includes('spm.view'))result.push('spm');
  if(actor.permissions.some(p=>['claim.claim.view','claim.dashboard.view','claim.claim.verify','claim.claim.approve'].includes(p)))result.push('claim');
  return sql`IN (SELECT jsonb_array_elements_text(${JSON.stringify(result)}::jsonb))`;
}
async function synchronize(tx:Tx,actor:Staff){
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('fimo.notifications'))`);
  if(!actor.permissions.includes('branding.booking.view'))return;
  const reminders=await tx.execute(sql`SELECT *,end_date::text AS end FROM expiration_reminders`);
  for(const r of reminders.rows){
    const critical=Number(r.days)<=7,ref=String(r.reference_no),end=String(r.end);
    const date=new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Jakarta',day:'numeric',month:'long',year:'numeric'}).format(new Date(end+'T00:00:00+07:00'));
    const description='Masa pemasangan branding '+r.company+' (referensi '+ref+') pada '+r.buses+' armada akan berakhir pada '+date+', atau dalam '+r.days+' hari. Silakan melakukan koordinasi terkait kelanjutan pemasangan branding.';
    await tx.execute(sql`INSERT INTO notifications(dedupe_key,event_type,module_code,severity,title,description,entity_id,href,expires_at)
      VALUES(${r.dedupe_key},${critical?'branding.expiration.h7':'branding.expiration.h30'},'branding',${critical?'critical':'warning'},
        ${critical?'Peringatan Masa Branding Segera Berakhir':'Masa Branding Akan Berakhir'},${description},${r.id},
        ${'/branding/bookings?ref='+encodeURIComponent(ref)+'&end='+end},(${end}::date+1)::timestamp AT TIME ZONE 'Asia/Jakarta')
      ON CONFLICT(dedupe_key) DO UPDATE SET description=excluded.description,retired=false,expires_at=excluded.expires_at`);
  }
  await tx.execute(sql`UPDATE notifications n SET retired=true WHERE event_type IN ('branding.expiration.h7','branding.expiration.h30')
    AND NOT retired AND NOT EXISTS(SELECT FROM expiration_reminders r WHERE r.dedupe_key=n.dedupe_key)`);
}
@Controller('notifications')
export class NotificationsController {
  @Get()
  async feed(@Req() req:RequestContext,@Query('history') history?:string,@Query('offset') offset?:string){
    const actor=await authorize(req,null);
    return db.transaction(async tx=>{
      await synchronize(tx,actor);
      const filter=sql`module_code ${visible(actor)} AND (${history==='1'}::boolean OR (NOT retired AND (expires_at IS NULL OR expires_at>now())))`;
      const n=(await tx.execute(sql`SELECT n.id,event_type,module_code,severity,title,description,href,occurred_at,expires_at,
        s.read_at,s.dismissed_at,s.ignored_at FROM notifications n LEFT JOIN notification_user_state s ON s.notification_id=n.id AND s.user_id=${actor.id}
        WHERE ${filter} ORDER BY severity,occurred_at DESC,n.id LIMIT 100 OFFSET ${Math.max(0,Math.min(2147483647,parseInt(offset??'0',10)||0))}`)).rows;
      const [counts]=(await tx.execute(sql`SELECT count(*)::int AS "totalCount",count(*) FILTER(WHERE NOT retired AND
        (expires_at IS NULL OR expires_at>now()) AND read_at IS NULL AND dismissed_at IS NULL AND ignored_at IS NULL)::int AS "unreadCount"
        FROM notifications n LEFT JOIN notification_user_state s ON s.notification_id=n.id AND s.user_id=${actor.id} WHERE ${filter}`)).rows;
      return {notifications:n,...counts};
    });
  }
  private async mark(req:RequestContext,id:string|null,action:string) {
    const actor=await authorize(req,null,true);
    return db.transaction(async tx=>{
      await synchronize(tx,actor);
      if(action==='read_all'){
        await tx.execute(sql`INSERT INTO notification_user_state(notification_id,user_id,read_at)
          SELECT id,${actor.id},now() FROM notifications WHERE module_code ${visible(actor)} AND NOT retired AND (expires_at IS NULL OR expires_at>now())
          ON CONFLICT(notification_id,user_id) DO UPDATE SET read_at=coalesce(notification_user_state.read_at,excluded.read_at)`);
      }else{
        if(!id || !z.uuid().safeParse(id).success)throw new BadRequestException();
        const field=sql.raw(action==='dismiss'?'dismissed_at':action==='ignore'?'ignored_at':'read_at');
        const saved=await tx.execute(sql`INSERT INTO notification_user_state(notification_id,user_id,${field})
          SELECT n.id,${actor.id},now() FROM notifications n WHERE n.id=${id} AND n.module_code ${visible(actor)}
          ON CONFLICT(notification_id,user_id) DO UPDATE SET ${field}=coalesce(notification_user_state.${field},excluded.${field}) RETURNING notification_id`);
        if(!saved.rows.length)throw new NotFoundException();
      }
      await fileAudit(tx,actor.id,id??actor.id,'notification.'+action);
      return {ok:true};
    });
  }
  @Post('read-all') async all(@Req() req:RequestContext){return this.mark(req,null,'read_all');}
  @Patch(':id/state') async state(@Req() req:RequestContext,@Param('id',ParseUUIDPipe) id:string,@Body() raw:unknown){
    const data=z.object({action:z.enum(['read','dismiss','ignore','open_critical'])}).strict().safeParse(raw);
    if(!data.success)throw new BadRequestException();return this.mark(req,id,data.data.action);
  }
}
