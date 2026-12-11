import {BadRequestException,Body,ConflictException,Controller,Get,HttpException,Param,ParseUUIDPipe,Post,Query,Req,Res,UseInterceptors} from '@nestjs/common';
import {NoFilesInterceptor} from '@nestjs/platform-express';
import {sql} from 'drizzle-orm';
import {z} from 'zod';
import {authorize,type RequestContext} from './access';
import {db} from './db';
import {auditClaim,editable,lockedClaim,note,readClaim,title,validate} from './claim-data';
import {saveItems,saveRevenues,transition,verifyClaim} from './claim-writes';

type Raw=Record<string,unknown>;
export type FormRequest=RequestContext & {headers:RequestContext['headers'] & {'content-type'?:string}};
export type Reply={status:(n:number)=>Reply;json:(v:unknown)=>unknown;redirect:(code:number,path:string)=>unknown};
export async function respond(req:FormRequest,res:Reply,back:string,work:()=>Promise<{data:unknown;next:string;message:string}>){
  const form=/^(multipart\/form-data|application\/x-www-form-urlencoded)/.test(req.headers['content-type']||'');
  try{
    const {data,next,message}=await work();
    return form?res.redirect(303,next+(next.includes('?')?'&':'?')+'ok='+encodeURIComponent(message)):res.status(200).json(data);
  }catch(e){
    const cause=(e as {cause?:{code?:string}})?.cause;
    const error=cause && ['23505','23503','23514','22003','P0002'].includes(cause.code??'')?
      new ConflictException('Perubahan bertentangan dengan data atau status tersimpan.'):e;
    if(form && error instanceof HttpException && error.getStatus()!==401 && error.getStatus()!==403)
      return res.redirect(303,back+'?err='+encodeURIComponent(error.message));
    throw error;
  }
}
const newClaim=z.object({vehicle_type_id:z.uuid(),regulation_version_id:z.uuid(),period_month:z.coerce.number().int().min(1).max(12),
  period_year:z.coerce.number().int().min(2020).max(9999),operator_name:title,pic_name:note.optional(),pic_position:note.optional(),
  profit_percentage:z.union([z.literal(7),z.literal('7')]).optional()}).strict();
const gates:Record<string,string>={items:'edit',revenues:'edit',header:'edit',verified:'verify',submit:'submit',archive:'delete',
  approve:'approve',complete:'approve',revision:'verify',reject:'verify',import_branding:'edit'};

@Controller('claim')
export class ClaimsController{
  @Get('claims')
  async list(@Req() req:RequestContext,@Query('scope') scope?:string,@Query('year') requested?:string){
    const gate=scope==='overview'?'claim.dashboard.view':scope==='reports'?'claim.reports.view':scope==='verify'?'claim.claim.verify':'claim.claim.view';
    await authorize(req,gate);
    const where=scope==='verify'?sql`AND status IN ('IN_REVIEW','APPROVED')`:sql``;
    const claims=(await db.execute(sql`SELECT * FROM claim_listing WHERE archived_at IS NULL ${where} ORDER BY created_at DESC,id`)).rows;
    if(scope==='reports'||scope==='overview'){
      const periods=(await db.execute(sql`SELECT to_char(period,'YYYY-MM') period,claim_count,operational::text,requested::text,disbursed::text,
        fines::text,monitoring_net::text FROM claim_monthly_recap ORDER BY period`)).rows;
      const [totals]=(await db.execute(sql`SELECT extract(year FROM booking_today())::int AS year,
        coalesce(sum(calculated_subsidy),0)::text requested,coalesce(sum(calculated_verified_subsidy)
        FILTER(WHERE status IN ('APPROVED','COMPLETED')),0)::text approved FROM claim_listing
        WHERE archived_at IS NULL AND period_year=extract(year FROM booking_today())`)).rows;
      const audit=(await db.execute(sql`SELECT action,created_at FROM claim_audit ORDER BY id DESC LIMIT 6`)).rows;
      return {claims,periods,totals,audit};
    }
    return {claims};
  }
  @Get('claims/:id')
  async detail(@Req() req:RequestContext,@Param('id',ParseUUIDPipe) id:string){
    await authorize(req,'claim.claim.view');return readClaim(id);
  }
  @Post('claims')
  @UseInterceptors(NoFilesInterceptor())
  async create(@Req() req:FormRequest,@Res() res:Reply,@Body() raw:Raw){
    const actor=await authorize(req,'claim.claim.create',true);
    return respond(req,res,'/claim/new',async()=>{
      const p=validate(newClaim,raw);
      const claim=await db.transaction(async tx=>{
        const [c]=(await tx.execute(sql`INSERT INTO claims(vehicle_type_id,regulation_version_id,period_month,period_year,operator_name,pic_name,pic_position,created_by)
          VALUES(${p.vehicle_type_id},${p.regulation_version_id},${p.period_month},${p.period_year},${p.operator_name},${p.pic_name||'-'},${p.pic_position||'-'},${actor.id})
          RETURNING id,claim_number`)).rows;
        await tx.execute(sql`INSERT INTO claim_items(claim_id,cost_category_id,category_code,category_name,category_type,category_level)
          SELECT ${c.id},id,code,name,category_type,level FROM claim_cost_categories WHERE vehicle_type_id=${p.vehicle_type_id}
          AND regulation_version_id=${p.regulation_version_id} AND active AND is_input`);
        await auditClaim(tx,String(c.id),actor.id,'claim.create',{number:c.claim_number});return c;
      });
      return {data:claim,next:'/claim/'+claim.id+'?summary=1',message:'Klaim '+claim.claim_number+' dibuat.'};
    });
  }
  @Post('claims/:id')
  @UseInterceptors(NoFilesInterceptor({limits:{fields:4096,fieldSize:16000}}))
  async change(@Req() req:FormRequest,@Res() res:Reply,@Param('id',ParseUUIDPipe) id:string,@Body() raw:Raw){
    const review:Record<string,string>={APPROVE:'approve',COMPLETE:'complete',REQUEST_REVISION:'revision',REJECT:'reject'};
    const action=raw._action==='review'?review[String(raw.review_action)]:raw._action==='delete'?'archive':raw._action==='meta'?'header':String(raw._action);
    if(!Object.hasOwn(gates,action))throw new BadRequestException('Aksi klaim tidak dikenal.');
    const actor=await authorize(req,'claim.claim.'+gates[action],true);
    return respond(req,res,'/claim/'+id,async()=>{
      await db.transaction(async tx=>{
        const c=await lockedClaim(tx,id);
        if(action==='header'){
          editable(c.status);
          const fields=validate(z.object({operator_name:title,pic_name:note,pic_position:note,notes:note}),raw);
          if(raw.profit_percentage!==undefined && String(raw.profit_percentage)!=='7')throw new BadRequestException('Profit terkunci 7%.');
          await tx.execute(sql`UPDATE claims SET operator_name=${fields.operator_name},pic_name=${fields.pic_name},pic_position=${fields.pic_position},notes=${fields.notes} WHERE id=${id}`);
          await auditClaim(tx,id,actor.id,'claim.update',fields);
        }else if(action==='items'){
          const rows=raw.items??Object.keys(raw).filter(k=>k.startsWith('nominal_')).map(k=>{
            const key=k.slice(8);return {id:key,nominal_base:raw[k]||'0',tax_type:raw['taxtype_'+key]};
          });
          await saveItems(tx,c,rows,actor.id);
        }else if(action==='revenues'){
          const indexes=[...new Set(Object.keys(raw).map(k=>k.match(/^rev_(?:code|name|nominal)_(\d+)$/)?.[1]).filter(Boolean))];
          const rows=raw.revenues??indexes.filter(i=>raw['rev_code_'+i]||raw['rev_name_'+i]||raw['rev_nominal_'+i]).map(i=>({
            revenue_code:raw['rev_code_'+i],revenue_name:raw['rev_name_'+i],category:raw['rev_cat_'+i],nominal:raw['rev_nominal_'+i]}));
          await saveRevenues(tx,c,rows,actor.id);
        }else if(action==='verified'){
          const map=(prefix:string,matcher:RegExp)=>Object.keys(raw).filter(k=>matcher.test(k)).map(k=>({id:k.slice(prefix.length),amount:raw[k]}));
          await verifyClaim(tx,c,{items:raw.items??map('verified_',/^verified_[a-f0-9-]+$/i),revenues:raw.revenues??map('verified_rev_',/^verified_rev_[a-f0-9-]+$/i)},actor.id);
        }else if(action==='import_branding'){
          editable(c.status);
          const count=await tx.execute(sql`INSERT INTO claim_revenues(claim_id,revenue_code,revenue_name,category,nominal,source_key)
            SELECT ${id},'BR-'||coalesce(installment_id,group_id)::text,'Pendapatan Branding '||group_id::text,'BRANDING',amount,
              group_id::text||'::'||coalesce(installment_id::text,to_char(revenue_month,'YYYY-MM'))
            FROM claim_branding_sources WHERE revenue_month=make_date(${c.period_year},${c.period_month},1)
            ON CONFLICT(source_key) DO NOTHING RETURNING source_key`);
          await auditClaim(tx,id,actor.id,'claim.branding',count.rows);
        }else await transition(tx,c,action,actor.id,raw.review_notes??raw.revision_reason);
      });
      return {data:{id,action},next:action==='archive'?'/claim/list':'/claim/'+id+(action==='submit'?'?summary=1':''),message:'Perubahan klaim tersimpan.'};
    });
  }
}
