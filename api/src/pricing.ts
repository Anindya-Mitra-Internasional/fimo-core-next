import { BadRequestException, Body, ConflictException, Controller, Get, NotFoundException, Param, ParseIntPipe, Post, Query, Req } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { authorize, type RequestContext } from './access';
import { db } from './db';

const label = z.string().trim().min(1).max(128);
const decimal = z.string().regex(/^\d{1,18}(?:\.\d{1,2})?$/);
const months = z.string().regex(/^[1-9]\d{0,8}$/);
const entry = z.object({
  mediaBus: label, spaceIklan: label,
  durations: z.record(months, decimal).refine(prices => Object.keys(prices).length > 0),
}).strict();
const publication = z.object({
  entries: z.array(entry).max(5000), ppnEnabled: z.boolean(), ppnPercent: z.literal('11').optional(),
}).strict();
const quote = z.object({
  version: z.number().int().positive().optional(), mediaBus: label.nullable().optional(),
  space: label, duration: z.number().int().positive().max(2147483647),
}).strict();

function checked<T>(schema: z.ZodType<T>, data: unknown) {
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new BadRequestException('Format data harga tidak valid.');
  return parsed.data;
}
function databaseError(err: unknown): never {
  const wrapped = err as {cause?: {code?:string; message?:string}};
  const problem = wrapped.cause ?? (err as {code?:string; message?:string});
  if (problem.code === '23505') throw new ConflictException('Tier harga duplikat dalam satu versi.');
  if (problem.code === 'P0002') throw new NotFoundException('Versi pricelist tidak ditemukan.');
  if (problem.code === '22023') throw new BadRequestException(problem.message);
  throw err;
}

@Controller('pricing')
export class PricingController {
  @Get('app')
  async appPrices(@Req() req:RequestContext){
    await authorize(req,'branding.pricing.view');
    return (await db.execute(sql`SELECT package,months,gross FROM branding_app_prices ORDER BY package,months`)).rows;
  }
  @Post('app')
  async setAppPrices(@Req() req:RequestContext,@Body() raw:unknown){
    await authorize(req,'branding.pricing.manage',true);
    const prices=checked(z.array(z.object({package:z.enum(['HOME_SLIDE','POPUP','HOME_POPUP']),
      months:z.union([z.literal(1),z.literal(3),z.literal(6),z.literal(12)]),
      gross:z.number().int().positive().max(2147483647).nullable()}).strict().refine(p=>p.gross!==null||p.package==='POPUP')).length(12)
      .refine(rows=>new Set(rows.map(r=>r.package+r.months)).size===12),raw);
    await db.execute(sql`UPDATE branding_app_prices p SET gross=r.gross
      FROM jsonb_to_recordset(${JSON.stringify(prices)}::jsonb) r(package text,months int,gross int)
      WHERE p.package=r.package AND p.months=r.months`);
    return {ok:true};
  }
  @Get('penalties')
  async penaltyRates(@Req() req:RequestContext) {
    await authorize(req,'branding.pricing.view');
    return (await db.execute(sql`SELECT id,effective_from::text AS effective,outdoor::text,indoor::text,app::text,
      id=(SELECT id FROM branding_penalty_rates WHERE effective_from<=booking_today()
        ORDER BY effective_from DESC,id DESC LIMIT 1) AS active
      FROM branding_penalty_rates ORDER BY effective_from DESC,id DESC`)).rows;
  }

  @Post('penalties')
  async changePenalties(@Req() req:RequestContext,@Body() raw:unknown) {
    const actor=await authorize(req,'branding.pricing.manage',true);
    const percent=z.string().regex(/^\d{1,3}(?:\.\d{1,3})?$/).refine(v=>Number(v)<=100);
    const data=checked(z.object({effective:z.iso.date(),outdoor:percent,indoor:percent,app:percent.optional()}).strict(),raw);
    await db.execute(sql`INSERT INTO branding_penalty_rates(effective_from,outdoor,indoor,app,created_by)
      VALUES(${data.effective},${data.outdoor},${data.indoor},coalesce(${data.app??null}::numeric,(SELECT app FROM branding_penalty_rates WHERE effective_from<=${data.effective} ORDER BY effective_from DESC,id DESC LIMIT 1),1),${actor.id})`);
    return {ok:true};
  }
  @Get('versions')
  async versions(@Req() req:RequestContext) {
    await authorize(req,'branding.pricing.view');
    return (await db.execute(sql`SELECT version,ppn_enabled AS "ppnEnabled",ppn_percent::text AS "ppnPercent",
      published_at AS "publishedAt" FROM pricing_versions ORDER BY version DESC`)).rows;
  }

  @Get('versions/:version')
  async detail(@Req() req:RequestContext, @Param('version',ParseIntPipe) version:number,
    @Query('sort') sort?:string, @Query('dir') dir?:string) {
    await authorize(req,'branding.pricing.view');
    const sorts:Record<string,string>={media:'media',space:'placement',d1:'coalesce(p1,0)',d3:'coalesce(p3,0)',d6:'coalesce(p6,0)',d12:'coalesce(p12,0)'};
    const order=sql.raw(Object.hasOwn(sorts,sort ?? '') ? sorts[sort!] : 'first_row');
    const direction=sql.raw(Object.hasOwn(sorts,sort ?? '') && dir==='desc' ? 'DESC' : 'ASC');
    const header=(await db.execute(sql`SELECT version, ppn_enabled AS "ppnEnabled", trim_scale(ppn_percent)::text AS "ppnPercent" FROM pricing_versions WHERE version=${version}`)).rows[0];
    if(!header) throw new NotFoundException('Versi pricelist tidak ditemukan.');
    const entries=await db.execute(sql`WITH grouped AS (
      SELECT min(media) AS media, min(placement) AS placement,min(row_order) AS first_row,
        jsonb_object_agg(months,price::text) AS durations,
        jsonb_object_agg(months,round(price)::text) AS display,
        max(price) FILTER (WHERE months=1) AS p1,max(price) FILTER (WHERE months=3) AS p3,
        max(price) FILTER (WHERE months=6) AS p6,max(price) FILTER (WHERE months=12) AS p12
      FROM pricing_rows WHERE version=${version} GROUP BY media_key,placement_key)
      SELECT media AS "mediaBus",placement AS "spaceIklan",durations,display FROM grouped
      ORDER BY ${order} ${direction} NULLS LAST, first_row`);
    return {...header, entries:entries.rows};
  }

  @Post('versions')
  async publish(@Req() req:RequestContext,@Body() raw:unknown) {
    const actor=await authorize(req,'branding.pricing.manage',true);
    const input=checked(publication,raw);
    try {
      return await db.transaction(async tx=>{
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('fimo.publish-pricing'))`);
        const [{version}]=(await tx.execute(sql`SELECT coalesce(max(version),0)+1 AS version FROM pricing_versions`)).rows;
        await tx.execute(sql`INSERT INTO pricing_rows(version, media, placement, months, price, row_order)
          SELECT ${version}, e->>'mediaBus', e->>'spaceIklan', tier.key::int, tier.value::numeric, n
          FROM jsonb_array_elements(${JSON.stringify(input.entries)}::jsonb) WITH ORDINALITY items(e,n)
          CROSS JOIN LATERAL jsonb_each_text(e->'durations') tier`);
        await tx.execute(sql`INSERT INTO pricing_versions(version,ppn_enabled,published_by) VALUES (${version},${input.ppnEnabled},${actor.id})`);
        await tx.execute(sql`INSERT INTO pricing_publish_audit(version,actor_id) VALUES (${version},${actor.id})`);
        return {version};
      });
    } catch(err){databaseError(err);}
  }

  @Post('quote')
  async getQuote(@Req() req:RequestContext,@Body() raw:unknown) {
    await authorize(req,'branding.pricing.view');
    const input=checked(quote,raw);
    try {
      const result=await db.execute(sql`SELECT pricing_quote(coalesce(${input.version ?? null}::integer,
        (SELECT max(version) FROM pricing_versions)),${input.mediaBus ?? null},${input.space},${input.duration}) AS quote`);
      return result.rows[0].quote;
    } catch(err){databaseError(err);}
  }
}
