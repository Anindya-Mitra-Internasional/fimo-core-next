import { BadRequestException, Body, ConflictException, Controller, Delete, Get, HttpCode,
  NotFoundException, Param, ParseUUIDPipe, Patch, Post, Query, Req } from '@nestjs/common';
import { asc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { audit, buses, db } from './db';
import { authorize, revokeSession, type RequestContext } from './access';

const field = z.string().trim().max(256).nullable().optional().transform(value => value === '' ? null : value);
const busInput = z.object({
  no_polisi:z.string().trim().toUpperCase().min(1).max(32),
  fleet_no:field, hull_no:field, operator:field, bus_type:field,
  color:field, body_maker:field, route:field, media_bus:field,
}).strict();
const busPatch = busInput.partial().refine(v=>Object.values(v).some(value=>value!==undefined));
const view = 'branding.bus.view';
const manage = 'branding.bus.manage';

function parse<T>(schema:z.ZodType<T>, input:unknown) {
  const result=schema.safeParse(input);
  if (!result.success) throw new BadRequestException('Data bus tidak valid.');
  return result.data;
}
function checkConflict(error:unknown): never {
  const fault = error as {code?:string; cause?:{code?:string}};
  switch (fault.cause?.code ?? fault.code) {
    case '23505': throw new ConflictException('No. polisi sudah terdaftar.');
    case '23503': throw new ConflictException('Bus telah digunakan dan tidak dapat dihapus.');
    default: throw error;
  }
}

@Controller('buses')
export class BusController {
  @Delete('session') @HttpCode(204)
  async logout(@Req() req:RequestContext) { await revokeSession(req); }

  @Get('context')
  async context(@Req() req:RequestContext) { return authorize(req,view); }

  @Get()
  async list(@Req() req:RequestContext,@Query('q') raw?:string) {
    await authorize(req,view);
    const q=parse(z.string().trim().max(256),raw ?? '');
    return db.select().from(buses).where(q ? sql`strpos(lower(concat_ws(' ',no_polisi,fleet_no,hull_no,operator,route,bus_type,media_bus,body_maker,color)),lower(${q})) > 0` : undefined).orderBy(asc(buses.no_polisi));
  }
  @Get(':id')
  async get(@Req() req:RequestContext,@Param('id',ParseUUIDPipe) id:string) {
    await authorize(req,view);
    const [bus]=await db.select().from(buses).where(eq(buses.id,id));
    if (!bus) throw new NotFoundException();
    return bus;
  }
  @Post()
  async create(@Req() req:RequestContext,@Body() body:unknown) {
    const actor=await authorize(req,manage,true);
    const input=parse(busInput,body);
    try {
      return await db.transaction(async tx=>{
        const [bus]=await tx.insert(buses).values(input).returning();
        await tx.insert(audit).values({actor_id:actor.id,bus_id:bus.id,action:'create',changes:bus});
        return bus;
      });
    } catch(error) { checkConflict(error); }
  }
  @Patch(':id')
  async edit(@Req() req:RequestContext,@Param('id',ParseUUIDPipe) id:string,@Body() body:unknown) {
    const actor=await authorize(req,manage,true);
    const input=parse(busPatch,body);
    try {
      return await db.transaction(async tx=>{
        const [bus]=await tx.update(buses).set(input).where(eq(buses.id,id)).returning();
        if (!bus) throw new NotFoundException();
        await tx.insert(audit).values({actor_id:actor.id,bus_id:id,action:'update',changes:input});
        return bus;
      });
    } catch(error) { checkConflict(error); }
  }
  @Delete(':id') @HttpCode(204)
  async remove(@Req() req:RequestContext,@Param('id',ParseUUIDPipe) id:string) {
    const actor=await authorize(req,manage,true);
    try {
      await db.transaction(async tx=>{
        const [bus]=await tx.delete(buses).where(eq(buses.id,id)).returning();
        if (!bus) throw new NotFoundException();
        await tx.insert(audit).values({actor_id:actor.id,bus_id:id,action:'delete',changes:bus});
      });
    } catch(error) { checkConflict(error); }
  }
}
