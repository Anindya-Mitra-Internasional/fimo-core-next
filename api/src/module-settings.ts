import {ForbiddenException, BadRequestException, Body, ConflictException, Controller, Get, Param, Post, Req, Res} from '@nestjs/common';
import {sql} from 'drizzle-orm';
import {db} from './db';
import {authorize} from './access';
import {respond, type FormRequest, type Reply} from './claims';

async function moduleAdmin(req:FormRequest,write=false) {
  const actor=await authorize(req,'platform.roles.manage',write);
  if(actor.role!=='superadmin')throw new ForbiddenException('Hanya superadmin yang dapat mengelola Status Modul.');
  return actor;
}

@Controller('admin/modules')
export class ModuleSettings {
  @Get()
  async list(@Req() req:FormRequest) {
    await moduleAdmin(req);
    const modules=(await db.execute(sql`SELECT code,enabled FROM module_registry ORDER BY code`)).rows;
    const history=(await db.execute(sql`SELECT h.module,h.enabled,h.changed_at,coalesce(s.username,h.db_actor) actor
      FROM module_state_history h LEFT JOIN staff s ON s.id=h.staff_id ORDER BY h.id DESC LIMIT 50`)).rows;
    return {modules,history};
  }

  @Post(':code')
  async toggle(@Req() req:FormRequest,@Res() res:Reply,@Param('code') code:string,@Body() body:{enabled?:string}) {
    const actor=await moduleAdmin(req,true);
    return respond(req,res,'/admin/modules',async()=>{
      if (!['true','false'].includes(body.enabled??'')) throw new BadRequestException('Status modul tidak valid.');
      const enabled=body.enabled==='true';
      if(code==='platform' && !enabled) throw new BadRequestException('Pengaturan akses memerlukan modul platform aktif.');
      await db.transaction(async tx=>{
        await tx.execute(sql`SELECT set_config('fimo.module_actor',${actor.id},true)`);
        const changed=await tx.execute(sql`UPDATE module_registry SET enabled=${enabled}
          WHERE code=${code} AND enabled IS DISTINCT FROM ${enabled} RETURNING code`);
        if(!changed.rows.length)throw new ConflictException('Modul tidak ditemukan atau status sudah berubah.');
      });
      return {next:'/admin/modules',message:'Status modul disimpan.',data:{code,enabled}};
    });
  }
}
