import { BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Query, Req } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { authorize, type RequestContext } from './access';
import { db } from './db';

const periodQuery = z.object({
  start: z.iso.date(),
  end: z.iso.date(),
  transaction_id: z.uuid().optional(),
}).strict().refine(period => period.start <= period.end);

const memberInput = z.object({
  bus_id: z.uuid(), placement: z.enum(['FULL_BODY','SIDE_BODY','LEFT_BODY','RIGHT_BODY','BACK_BODY','HANDGRIP','SEAT_COVER','ACRYLIC_CENTER','ACRYLIC_DRIVER','CEILING_PANEL']),
}).strict();
const status = z.enum(['BOOKING','PROSES','BERJALAN','SELESAI']);
const groupInput = z.object({
  brand_name: z.string().trim().min(1),
  company_name: z.string().trim().nullable().optional(),
  start_date: z.iso.date(), end_date: z.iso.date(),
  booking_date: z.iso.date().nullable().optional(), status: status.default('BOOKING'),
  notes: z.string().trim().nullable().optional(),
  plan:z.object({
    values:z.array(z.string().regex(/^[1-9]\d{0,15}$/)),
    installments:z.array(z.object({due:z.iso.date(),principal:z.string().regex(/^[1-9]\d{0,17}$/)})).min(1).max(120),
  }).optional(),
  apps:z.array(z.object({slot:z.enum(['A','B']),gross:z.number().int().positive(),package:z.enum(['HOME_SLIDE','HOME_POPUP']),months:z.union([z.literal(1),z.literal(3),z.literal(6),z.literal(12)]),
    value:z.string().regex(/^[1-9]\d{0,15}$/)}).strict()).max(2).refine(apps=>new Set(apps.map(a=>a.slot)).size===apps.length).default([]),
  members: z.array(memberInput),

}).strict().refine(g=>(g.members.length>0 || g.apps.length>0) && (!g.apps.length || !!g.plan)).refine(g => new Set(g.members.map(m => m.bus_id.toLowerCase()+':'+m.placement)).size === g.members.length);
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
function parse<T>(schema: z.ZodType<T>, raw: unknown) {
  const result = schema.safeParse(raw);
  if (!result.success) throw new BadRequestException('Data booking tidak valid.');
  return result.data;
}
function translate(error: unknown): never {
  const problem=(error as {cause?: {code?:string,message?:string}}).cause;
  switch(problem?.code) {
    case '23P01': case '23505': throw new ConflictException(problem.message);
    case '55000': throw new ForbiddenException('Transaksi selesai di History hanya dapat dilihat.');
    case '23514': case '22008': throw new BadRequestException('Periksa durasi (minimal 26 hari) dan data booking.');
    case '23503': throw new ConflictException('Data masih dirujuk atau referensi tidak ditemukan.');
    default: throw error;
  }
}
async function record(tx:Transaction,actor:string,group:string,detail:string|null,action:string,changes:unknown) {
  await tx.execute(sql`INSERT INTO booking_audit(actor_id,group_id,detail_id,action,changes)
    VALUES (${actor},${group},${detail},${action},${JSON.stringify(changes)}::jsonb)`);
}

@Controller('bookings')
export class BookingController {
  @Get('available')
  async available(@Req() req: RequestContext, @Query() query: unknown) {
    await authorize(req, 'branding.booking.add_bus');
    const parsed = periodQuery.safeParse(query);
    if (!parsed.success) throw new BadRequestException('Periode atau nomor grup tidak valid.');
    const {start, end, transaction_id} = parsed.data;
    const result = await db.execute(sql`
      SELECT b.id, b.no_polisi, b.hull_no, b.bus_type, b.route FROM buses b
      WHERE NOT booking_overlap(b.id, ${start}::date, ${end}::date)
        AND NOT EXISTS (
          SELECT FROM booking_details d WHERE d.bus_id=b.id AND d.group_id=${transaction_id ?? null}::uuid
        )
      ORDER BY b.no_polisi`);
    return {buses: result.rows};
  }

  @Post()
  async create(@Req() req:RequestContext,@Body() raw:unknown) {
    const actor=await authorize(req,'branding.booking.manage',true);
    const input=parse(groupInput,raw);
    try {
      return await db.transaction(async tx=>{
        const ids=[...new Set(input.members.map(m=>m.bus_id.toLowerCase()))];
        const locked=await tx.execute(sql`SELECT id FROM buses
          WHERE id IN (SELECT jsonb_array_elements_text(${JSON.stringify(ids)}::jsonb)::uuid)
          ORDER BY id FOR UPDATE`);
        if (locked.rows.length!==ids.length) throw new NotFoundException('Bus tidak ditemukan.');
        const [group]=(await tx.execute(sql`INSERT INTO booking_groups(company_name,brand_name,start_date,end_date)
          VALUES (nullif(${input.company_name??null},''),${input.brand_name},${input.start_date},${input.end_date})
          ON CONFLICT (company_key,brand_key,start_date,end_date) DO UPDATE SET id=booking_groups.id
          RETURNING id,reference_no,booking_duration(start_date,end_date) AS duration`)).rows;
        for(const app of [...input.apps].sort((a,b)=>a.slot.localeCompare(b.slot))){
          const price=(await tx.execute(sql`SELECT gross FROM branding_app_prices WHERE package=${app.package}
            AND months=${app.months} AND ${input.end_date}::date=
              ((${input.start_date}::date+make_interval(months=>${app.months}::int))::date-1) FOR SHARE`)).rows[0];
          if(!price)throw new BadRequestException('Sesuaikan tanggal tayang dengan durasi paket App.');
          if(Number(price.gross)!==app.gross)throw new ConflictException('Tarif App berubah. Muat ulang sebelum menyimpan.');
          await tx.execute(sql`INSERT INTO branding_app_bookings(group_id,slot,package,months,gross,status,booking_date,notes)
            VALUES(${group.id},${app.slot},${app.package},${app.months},${app.gross},${input.status},${input.booking_date??null},${input.notes??null})`);
          await record(tx,actor.id,String(group.id),null,'booking.app.create',app);
        }
        if(input.plan){
          const existing=await tx.execute(sql`SELECT 1 FROM booking_details WHERE group_id=${group.id} LIMIT 1`);
          if(existing.rows.length)throw new ConflictException('Referensi ini sudah memiliki transaksi. Periksa jadwal PKS yang ada.');
          const {values,installments}=input.plan;
          const sum=(entries:string[])=>entries.reduce((n,v)=>n+BigInt(v),0n);
          const appValue=sum(input.apps.map(a=>a.value));
          if(values.length!==input.members.length || sum(values)+appValue!==sum(installments.map(t=>t.principal)))
            throw new BadRequestException('Total seluruh termin harus sama dengan nilai branding.');
          const allocations=input.members.map((m,i)=>({...m,value:values[i]}));
          const outdoor=sum(allocations.filter(m=>m.placement.endsWith('_BODY')).map(m=>m.value));
          await tx.execute(sql`INSERT INTO branding_payment_plans(group_id,rate_id,allocations,outdoor,indoor,app)
            SELECT ${group.id},id,${JSON.stringify([...allocations,...input.apps.map(a=>({...a,placement:a.package}))])}::jsonb,${String(outdoor)},${String(sum(values)-outdoor)},${String(appValue)}
            FROM branding_penalty_rates WHERE effective_from<=booking_today() ORDER BY effective_from DESC,id DESC LIMIT 1`);
          await tx.execute(sql`INSERT INTO branding_installments(group_id,ordinal,due_date,principal)
            SELECT ${group.id},n,(t->>'due')::date,(t->>'principal')::numeric
            FROM jsonb_array_elements(${JSON.stringify(installments)}::jsonb) WITH ORDINALITY AS items(t,n)`);
        }
        const [config]=(await tx.execute(sql`SELECT max(version) AS version FROM pricing_versions`)).rows;
        const details=[];
        for (const member of input.members) {
          const [quote]=(await tx.execute(sql`SELECT q.* FROM buses b CROSS JOIN LATERAL
            quote_booking_bus(b,${config.version}::int,${member.placement},${group.duration}::int) q WHERE b.id=${member.bus_id}`)).rows;
          const [item]=(await tx.execute(sql`INSERT INTO booking_details(group_id,bus_id,placement,booking_date,status,
            notes,pricing_snapshot,created_by,updated_by) VALUES(${group.id},${member.bus_id},${member.placement},
            ${input.booking_date??null},${input.status},${input.notes??null},${quote.snapshot===null?null:JSON.stringify(quote.snapshot)}::jsonb,
            ${actor.id},${actor.id}) RETURNING id`)).rows;
          await record(tx,actor.id,String(group.id),String(item.id),'booking.create',member);
          details.push({id:item.id,bus_id:member.bus_id,warning:quote.warning,pricing_snapshot:quote.snapshot});
        }
        return {group_id:group.id,reference_no:group.reference_no,details};
      });
    } catch(error) { translate(error); }
  }

  @Patch(':id/status')
  async changeStatus(@Req() req:RequestContext,@Param('id',ParseUUIDPipe) id:string,@Body() raw:unknown) {
    const actor=await authorize(req,'branding.booking.manage',true);
    const input=parse(z.object({status}).strict(),raw);
    try {
      return await db.transaction(async tx=>{
        const [row]=(await tx.execute(sql`UPDATE booking_details SET status=${input.status},updated_by=${actor.id}
          WHERE id=${id} RETURNING group_id`)).rows;
        if (!row) throw new NotFoundException();
        await record(tx,actor.id,String(row.group_id),id,'booking.status',input);
        return {id,status:input.status};
      });
    } catch(error) {translate(error);}
  }

  @Delete(':id')
  async remove(@Req() req:RequestContext,@Param('id',ParseUUIDPipe) id:string) {
    const actor=await authorize(req,'branding.booking.manage',true);
    if (!actor.permissions.includes('branding.booking.delete')) throw new ForbiddenException();
    try {
      return await db.transaction(async tx=>{
        const [row]=(await tx.execute(sql`DELETE FROM booking_details WHERE id=${id} RETURNING group_id`)).rows;
        if (!row) throw new NotFoundException();
        await record(tx,actor.id,String(row.group_id),id,'booking.delete',{});
        return {id};
      });
    } catch(error) {translate(error);}
  }

  @Post(':id/buses')
  async addMember(@Req() req:RequestContext,@Param('id',ParseUUIDPipe) id:string,@Body() raw:unknown) {
    const actor=await authorize(req,'branding.booking.add_bus',true);
    const member=parse(memberInput,raw);
    try {
      return await db.transaction(async tx=>{
        const [bus]=(await tx.execute(sql`SELECT id FROM buses WHERE id=${member.bus_id} FOR UPDATE`)).rows;
        if (!bus) throw new NotFoundException('Bus tidak ditemukan.');
        const [group]=(await tx.execute(sql`SELECT id,reference_no,booking_duration(start_date,end_date) AS duration FROM booking_groups WHERE id=${id} FOR UPDATE`)).rows;
        if (!group) throw new NotFoundException('Grup transaksi tidak ditemukan.');
        const members=(await tx.execute(sql`SELECT bus_id,status,booking_date::text,pricing_snapshot,placement
          FROM booking_details WHERE group_id=${id} ORDER BY created_at,id`)).rows;
        if (!members.length) throw new NotFoundException('Grup transaksi kosong.');
        if (members.some(row=>row.bus_id===bus.id)) throw new ConflictException('Bus sudah ada di grup ini.');
        const legacyPlacements=['FULL_BODY','SIDE_BODY','BACK_BODY'];
        const source=members.find(row=>row.placement===member.placement && row.pricing_snapshot)
          ?? (legacyPlacements.includes(member.placement)
            ? members.find(row=>legacyPlacements.includes(String(row.placement)) && row.pricing_snapshot) : undefined);
        const price=source ? {snapshot:source.pricing_snapshot,warning:null} :
          (await tx.execute(sql`SELECT q.* FROM buses b CROSS JOIN LATERAL quote_booking_bus(b,
            (SELECT max(version) FROM pricing_versions),${member.placement},${group.duration}::int) q WHERE b.id=${bus.id}`)).rows[0];
        const [added]=(await tx.execute(sql`INSERT INTO booking_details(group_id,bus_id,placement,status,booking_date,
          pricing_snapshot,created_by,updated_by) VALUES(${id},${bus.id},${member.placement},${members[0].status},
          ${members[0].booking_date},${price.snapshot===null?null:JSON.stringify(price.snapshot)}::jsonb,${actor.id},${actor.id}) RETURNING id`)).rows;
        await record(tx,actor.id,id,String(added.id),'booking.add_to_group',member);
        return {id:added.id,reference_no:group.reference_no,priced:price.snapshot!==null,warn:price.warning};
      });
    } catch(error) {translate(error);}
  }

  @Get('placement-options')
  async placementOptions(@Req() req:RequestContext,@Query() raw:unknown) {
    await authorize(req,'branding.booking.manage');
    const input=parse(z.object({bus:z.uuid(),start:z.iso.date(),end:z.iso.date()})
      .strict().refine(p=>(Date.parse(p.end)-Date.parse(p.start))/86400000>=25),raw);
    return (await db.execute(sql`SELECT code, q.snapshot->>'totalWithPpn' price,
      held.material, held.state
      FROM buses b CROSS JOIN jsonb_array_elements_text(${JSON.stringify(memberInput.shape.placement.options)}::jsonb) AS slots(code)
      LEFT JOIN LATERAL quote_booking_bus(b,(SELECT max(version) FROM pricing_versions),code,
        booking_duration(${input.start}::date,${input.end}::date)) q ON true
      LEFT JOIN LATERAL (
        SELECT g.brand_name material, CASE WHEN d.status<>'BERJALAN' OR g.start_date>booking_today()
          THEN 'booked' WHEN g.end_date-booking_today()<=30 THEN 'ending' ELSE 'live' END state
        FROM booking_details d JOIN booking_groups g ON g.id=d.group_id WHERE d.bus_id=b.id
          AND booking_slots(d.placement) && booking_slots(code) AND d.status<>'SELESAI'
          AND g.end_date>=booking_today() AND g.start_date<=${input.end}::date AND g.end_date>=${input.start}::date
        ORDER BY g.start_date,d.id LIMIT 1
      ) held ON true WHERE b.id=${input.bus}`)).rows;
  }

  @Get('app-media')
  async appMedia(@Req() req:RequestContext){
    await authorize(req,'branding.booking.view');
    const prices=(await db.execute(sql`SELECT package,months,gross FROM branding_app_prices ORDER BY months,package`)).rows;
    const bookings=(await db.execute(sql`SELECT a.*,g.reference_no,g.brand_name,g.company_name,
      g.start_date::text AS start,g.end_date::text AS "end",
      CASE WHEN g.end_date<booking_today() THEN 'SELESAI' ELSE a.status END AS status
      FROM branding_app_bookings a JOIN booking_groups g ON g.id=a.group_id ORDER BY g.start_date DESC,g.id`)).rows;
    return {prices,bookings};
  }

  @Get('choices')
  async choices(@Req() req:RequestContext) {
    await authorize(req,'branding.booking.manage');
    return (await db.execute(sql`SELECT id,no_polisi,hull_no,bus_type,route FROM buses ORDER BY no_polisi`)).rows;
  }

  @Patch(':id')
  async edit(@Req() req:RequestContext,@Param('id',ParseUUIDPipe) id:string,@Body() raw:unknown) {
    const actor=await authorize(req,'branding.booking.manage',true);
    const form=parse(memberInput.extend({brand_name:z.string().trim().min(1),company_name:z.string().trim().nullable(),
      start_date:z.iso.date(),end_date:z.iso.date(),notes:z.string().nullable(),booking_date:z.iso.date().nullable()}).strict(),raw);
    try {
      return await db.transaction(async tx=>{
        const [old]=(await tx.execute(sql`SELECT bus_id,group_id,updated_at::text FROM booking_details WHERE id=${id}`)).rows;
        if (!old) throw new NotFoundException();
        await tx.execute(sql`SELECT lock_booking_buses(ARRAY[${old.bus_id}::uuid,${form.bus_id}::uuid])`);
        const [g]=(await tx.execute(sql`INSERT INTO booking_groups(company_name,brand_name,start_date,end_date)
          VALUES(nullif(${form.company_name},''),${form.brand_name},${form.start_date},${form.end_date})
          ON CONFLICT (company_key,brand_key,start_date,end_date) DO UPDATE SET id=booking_groups.id RETURNING id`)).rows;
        const changed=await tx.execute(sql`UPDATE booking_details SET group_id=${g.id},bus_id=${form.bus_id},placement=${form.placement},
          updated_by=${actor.id},notes=${form.notes},booking_date=${form.booking_date}
          WHERE id=${id} AND updated_at=${old.updated_at}::timestamptz RETURNING id`);
        if (!changed.rows.length) throw new ConflictException('Booking berubah, muat ulang.');
        await record(tx,actor.id,String(g.id),id,'booking.update',{previous_group:old.group_id,...form});
        return {id};
      });
    } catch(error) {translate(error);}
  }

  @Post(':id/group-status')
  async changeGroup(@Req() req:RequestContext,@Param('id',ParseUUIDPipe) id:string,@Body() raw:unknown) {
    const actor=await authorize(req,'branding.booking.manage',true);
    const input=parse(z.object({status,skip_completed:z.boolean().default(false)}).strict(),raw);
    try {
      return await db.transaction(async tx=>{
        const locked=await tx.execute(sql`SELECT b.id FROM buses b WHERE EXISTS(SELECT FROM booking_details d
          WHERE d.group_id=${id} AND d.bus_id=b.id) ORDER BY b.id FOR UPDATE`);
        await tx.execute(sql`SELECT id FROM booking_groups WHERE id=${id} FOR UPDATE`);
        const apps=(await tx.execute(sql`SELECT a.slot,a.status='SELESAI' OR g.end_date<booking_today() finished
          FROM branding_app_bookings a JOIN booking_groups g ON g.id=a.group_id WHERE a.group_id=${id} ORDER BY a.slot FOR UPDATE OF a`)).rows;
        if (!locked.rows.length && !apps.length)throw new NotFoundException();
        const members=(await tx.execute(sql`SELECT d.id,(d.status='SELESAI' OR g.end_date<booking_today()) finished
          FROM booking_details d JOIN booking_groups g ON g.id=d.group_id WHERE d.group_id=${id} ORDER BY d.id FOR UPDATE OF d`)).rows;
        const movable=members.filter(m=>!m.finished);
        const appSlots=apps.filter(a=>!a.finished);
        const moved=movable.length+appSlots.length, skipped=members.length+apps.length-moved;
        if (!moved || (!input.skip_completed && skipped)) throw new ForbiddenException('Riwayat hanya dapat dilihat.');
        for(const m of movable) {
          await tx.execute(sql`UPDATE booking_details SET status=${input.status},updated_by=${actor.id} WHERE id=${m.id}`);
          await record(tx,actor.id,id,String(m.id),'booking.status',{status:input.status});
        }
        for(const app of appSlots){
          await tx.execute(sql`UPDATE branding_app_bookings SET status=${input.status} WHERE group_id=${id} AND slot=${app.slot}`);
          await record(tx,actor.id,id,null,'booking.app.status',{...input,slot:app.slot});
        }
        const counts=(await tx.execute(sql`SELECT CASE WHEN g.end_date<booking_today() THEN 'SELESAI' ELSE m.status END AS status,count(*)::int AS n
          FROM (SELECT status FROM booking_details WHERE group_id=${id} UNION ALL
                SELECT status FROM branding_app_bookings WHERE group_id=${id}) m
          CROSS JOIN booking_groups g WHERE g.id=${id} GROUP BY 1`)).rows;
        return {ok:true,moved,skipped,statusCounts:Object.fromEntries(counts.map(c=>[String(c.status),c.n]))};
      });
    } catch(error) {translate(error);}
  }

  @Get(':id/surat')
  async letter(@Req() req:RequestContext,@Param('id',ParseUUIDPipe) id:string,@Query('jenis') raw:string) {
    const actor=await authorize(req,'branding.documents.view');
    const kind=parse(z.enum(['penawaran','konfirmasi']),raw);
    return db.transaction(async tx=>{
      const members=(await tx.execute(sql`SELECT i.bus_no_polisi_snapshot AS "noPolisi",i.bus_type_snapshot AS "busType",
        d.placement,g.start_date::text AS "startDate",g.end_date::text AS "endDate",booking_duration(g.start_date,g.end_date) AS duration,
        v.effective_snapshot AS pricing,g.reference_no,g.brand_name,g.company_name,
        coalesce(d.booking_date,booking_today())::text AS "letterDate",
        coalesce(sum((v.effective_snapshot->>'ppn')::numeric) OVER (),0)::text AS ppn,
        coalesce(sum((v.effective_snapshot->>'totalWithPpn')::numeric) OVER (),0)::text AS total,
        round(coalesce(sum((v.effective_snapshot->>'totalWithPpn')::numeric) OVER (),0))::text AS rounded_total
        FROM booking_details d JOIN booking_groups g ON g.id=d.group_id JOIN booking_bus_identity i ON i.booking_id=d.id
        JOIN booking_values v ON v.id=d.id WHERE g.id=${id} ORDER BY i.bus_no_polisi_snapshot,d.id`)).rows;
      const first=members[0];if(!first) throw new NotFoundException('Referensi tidak ditemukan.');
      const entries=kind==='penawaran'?(await tx.execute(sql`SELECT min(media) AS "mediaBus",min(placement) AS "spaceIklan",
        jsonb_object_agg(months,price::text) AS durations FROM pricing_rows WHERE version=(SELECT max(version) FROM pricing_versions)
        GROUP BY media_key,placement_key ORDER BY min(row_order)`)).rows:[];
      await record(tx,actor.id,id,null,'booking.letter.download',{kind});
      const letterDate=new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Jakarta',day:'2-digit',month:'long',year:'numeric'}).format(new Date(first.letterDate+'T00:00:00+07:00'));
      return {kind,reference:first.reference_no,company:first.company_name||first.brand_name,letterDate,members,
        ppn:first.ppn,total:first.total,rounded_total:first.rounded_total,pricing:kind==='penawaran'?{entries}:null};
    });
  }

  @Get(':id/adjustments/preview')
  async preview(@Req() req:RequestContext,@Param('id',ParseUUIDPipe) id:string,@Query('total') raw:string) {
    await authorize(req,'branding.total.override');
    const amount=parse(z.string().regex(/^\d{1,18}$/),raw);
    const [row]=(await db.execute(sql`WITH base AS (SELECT sum((pricing_snapshot->>'totalWithPpn')::numeric) AS n
      FROM booking_details WHERE group_id=${id}), calc AS (SELECT n,${amount}::numeric/nullif(n,0) AS r FROM base)
      SELECT (${amount}::numeric-n)::text AS difference,round((r-1)*100,1)::text AS percent,
        round(r,4)::text AS ratio,(${amount}::numeric>0 AND abs(r-coalesce(a.ratio,1))>0.0000001) AS changed
      FROM calc LEFT JOIN booking_adjustments a ON a.group_id=${id} AND a.is_active WHERE n>0`)).rows;
    if(!row) throw new BadRequestException('Total snapshot grup ini 0.');
    return row;
  }

  @Get(':id/adjustments')
  async adjustments(@Req() req:RequestContext,@Param('id',ParseUUIDPipe) id:string) {
    await authorize(req,'branding.booking.view');
    const result=await db.execute(sql`SELECT a.id,a.computed_total,a.adjusted_total,a.ratio,round((a.ratio-1)*100,1)::text AS percent,a.reason,a.is_active,
      s.username AS created_by_name,a.created_at FROM booking_adjustments a JOIN staff s ON s.id=a.created_by
      WHERE a.group_id=${id} ORDER BY a.created_at DESC,a.id DESC LIMIT 10`);
    return {items:result.rows};
  }

  @Post(':id/adjustments')
  async adjust(@Req() req:RequestContext,@Param('id',ParseUUIDPipe) id:string,@Body() raw:unknown) {
    const actor=await authorize(req,'branding.total.override',true);
    const input=parse(z.union([z.object({action:z.literal('remove')}).strict(),
      z.object({adjusted_total:z.string().regex(/^\d{1,18}(?:\.\d{1,2})?$/),reason:z.string().trim().min(1)}).strict()]),raw);
    try {
      return await db.transaction(async tx=>{
        const [group]=(await tx.execute(sql`SELECT id FROM booking_groups WHERE id=${id} FOR UPDATE`)).rows;
        if (!group) throw new NotFoundException();
        const old=(await tx.execute(sql`UPDATE booking_adjustments SET is_active=false
          WHERE group_id=${id} AND is_active RETURNING ratio,adjusted_total`)).rows[0];
        if ('action' in input) {
          if (!old) throw new NotFoundException('Tidak ada penyesuaian aktif.');
          await record(tx,actor.id,id,null,'booking.override.remove',old);
          return {ok:true};
        }
        const [row]=(await tx.execute(sql`WITH total AS (
            SELECT sum((pricing_snapshot->>'totalWithPpn')::numeric) AS n FROM booking_details WHERE group_id=${id})
          INSERT INTO booking_adjustments(group_id,computed_total,adjusted_total,reason,created_by)
          SELECT ${id},n,${input.adjusted_total},${input.reason},${actor.id} FROM total WHERE n>0
          RETURNING id,computed_total,adjusted_total,ratio,reason`)).rows;
        if (!row) throw new BadRequestException('Total snapshot grup ini 0 — tidak bisa dinego.');
        await record(tx,actor.id,id,null,'booking.override.set',{previous:old??null,current:row});
        return {ok:true,...row};
      });
    } catch(error) {translate(error);}
  }

  @Get()
  async list(@Req() req:RequestContext,@Query('history') history?:string) {
    await authorize(req,'branding.booking.view');
    const result=await db.execute(sql`WITH listings AS (SELECT d.id,d.group_id AS transaction_id,d.bus_id,g.brand_name,g.company_name,
      g.reference_no,g.start_date::text,g.end_date::text,d.placement,d.booking_date::text,d.status,d.notes,
      d.updated_at,editor.display_name AS updated_by,i.bus_no_polisi_snapshot,i.bus_fleet_no_snapshot,
      i.bus_hull_no_snapshot,i.bus_route_snapshot,i.bus_type_snapshot,i.bus_operator_snapshot,i.snapshot_at AS bus_snapshot_at,
      v.effective_snapshot AS pricing_snapshot,v.pricing_snapshot AS original_snapshot,
      coalesce(sum((v.effective_snapshot->>'totalWithPpn')::numeric) OVER (PARTITION BY g.id),0)::text AS group_total,
      coalesce(sum((v.pricing_snapshot->>'totalWithPpn')::numeric) OVER (PARTITION BY g.id),0)::text AS original_total,
      d.created_at, CASE WHEN a.id IS NOT NULL THEN jsonb_build_object('ratio',a.ratio::text,
        'percent',round((a.ratio-1)*100,1)::text,'reason',a.reason,'adjusted_total',a.adjusted_total::text,
        'created_by_name',nego.username,'created_at',a.created_at) END AS adjustment,
      CASE WHEN a.created_at>d.updated_at THEN jsonb_build_object('by',nego.username,'at',a.created_at,'kind','Nego')
        ELSE jsonb_build_object('by',editor.display_name,'at',d.updated_at,'kind','Booking') END AS activity,
      greatest(d.updated_at,a.created_at) AS activity_at,
      jsonb_build_object('id',b.id,'no_polisi',b.no_polisi,'fleet_no',b.fleet_no,'hull_no',b.hull_no,'route',b.route,'bus_type',b.bus_type) AS branding_buses
      FROM booking_details d JOIN booking_groups g ON g.id=d.group_id JOIN buses b ON b.id=d.bus_id
      JOIN booking_bus_identity i ON i.booking_id=d.id JOIN booking_values v ON v.id=d.id JOIN staff editor ON editor.id=d.updated_by
      LEFT JOIN booking_adjustments a ON a.group_id=g.id AND a.is_active LEFT JOIN staff nego ON nego.id=a.created_by
      WHERE NOT ${history==='1'}::boolean OR (d.status='SELESAI' OR g.end_date<booking_today()))
      SELECT listings.*,dense_rank() OVER (ORDER BY group_total::numeric)::int AS total_rank,
        first_value(activity) OVER (PARTITION BY transaction_id ORDER BY activity_at DESC,id) AS last_edit
      FROM listings ORDER BY start_date DESC,created_at,id`);
    return result.rows;
  }
}
