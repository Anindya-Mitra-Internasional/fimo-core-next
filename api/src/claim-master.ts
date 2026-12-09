import {BadRequestException,Body,Controller,Get,NotFoundException,Post,Query,Req,Res,UseInterceptors} from '@nestjs/common';
import {NoFilesInterceptor} from '@nestjs/platform-express';
import {sql} from 'drizzle-orm';
import {z} from 'zod';
import {authorize} from './access';
import {db} from './db';
import {auditClaim,note,title,validate} from './claim-data';
import {respond,type FormRequest,type Reply} from './claims';

const toggle=z.preprocess(v=>v===true||v==='on'||v==='true',z.boolean());
const code=title.transform(v=>v.toUpperCase());
const definitions={
  vehicle:{table:'claim_vehicle_types',key:'vehicles',schema:z.object({code,name:title,description:note.optional()})},
  regulation:{table:'claim_regulation_versions',key:'regulations',schema:z.object({code,title,legal_basis:note.optional()})},
  doctype:{table:'claim_document_types',key:'docTypes',schema:z.object({code,name:title,default_sort_order:z.coerce.number().int().default(1)})},
  category:{table:'claim_cost_categories',key:'categories',schema:z.object({code:title,name:title,vehicle_type_id:z.uuid(),regulation_version_id:z.uuid(),
    parent_id:z.preprocess(v=>v||null,z.uuid().nullable()),category_type:z.enum(['DIRECT_COST','INDIRECT_COST','SUPPORTING_COST','SUBTOTAL']),
    sort_order:z.coerce.number().int().default(0),level:z.coerce.number().int().positive().default(1),is_input:toggle})},
  requirement:{table:'claim_document_requirements',key:'requirements',schema:z.object({cost_category_id:z.uuid(),document_type_id:z.uuid(),
    is_mandatory:toggle,max_size_mb:z.coerce.number().int().min(1).max(15).default(15)}).transform(({max_size_mb,...o})=>({...o,max_size_bytes:max_size_mb*1048576}))},
  template:{table:'claim_letter_templates',key:'templates',schema:z.object({code,name:title,header_title:title,header_subtitle:note,body_template:note,
    signatory_title:note,signatory_name:note,is_default:toggle})}
};
@Controller('claim/master')
export class ClaimMasterController{
  @Get()
  async list(@Req() req:FormRequest,@Query('form') form?:string){
    await authorize(req,form==='new'?'claim.claim.create':'claim.master.view');
    const pairs=await Promise.all(Object.values(definitions).filter(d=>form!=='new'||['vehicles','regulations'].includes(d.key)).map(async d=>{
      const rows=await db.execute(sql`SELECT * FROM ${sql.identifier(d.table)} ${form==='new'?sql`WHERE active`:sql``}
        ORDER BY ${sql.identifier(d.key==='requirements'?'id':'code')}`);
      return [d.key,rows.rows];
    }));
    return Object.fromEntries(pairs);
  }
  @Post()
  @UseInterceptors(NoFilesInterceptor())
  async write(@Req() req:FormRequest,@Res() res:Reply,@Body() raw:Record<string,unknown>){
    const actor=await authorize(req,'claim.master.manage',true);
    return respond(req,res,'/claim/master',async()=>{
      const entity=String(raw._entity);
      if(!Object.hasOwn(definitions,entity))throw new BadRequestException('Jenis master tidak dikenal.');
      const d=definitions[entity as keyof typeof definitions],table=sql.identifier(d.table);
      const id=raw.id?validate(z.uuid(),raw.id):null;
      const row=await db.transaction(async tx=>{
        if(raw._action==='delete'){
          if(!id)throw new BadRequestException('ID wajib diisi.');
          const result=await tx.execute(sql`DELETE FROM ${table} WHERE id=${id} RETURNING id`);
          if(!result.rows.length)throw new NotFoundException();
        }else{
          const result=d.schema.safeParse(raw);
          if(!result.success)throw new BadRequestException('Periksa isian master '+entity+'.');
          const data:Record<string,unknown>=result.data;
          if(entity==='category' && data.parent_id){
            const [p]=(await tx.execute(sql`SELECT level FROM claim_cost_categories WHERE id=${data.parent_id}`)).rows;
            if(!p)throw new BadRequestException('Kategori induk tidak ditemukan.');
            data.level=Number(p.level)+1;
          }
          if(entity==='template' && data.is_default)await tx.execute(sql`UPDATE claim_letter_templates SET is_default=false WHERE is_default`);
          const fields=Object.keys(data);
          const changed=await tx.execute(id?sql`UPDATE ${table} SET ${sql.join(fields.map(k=>sql`${sql.identifier(k)}=${data[k]}`),sql`, `)} WHERE id=${id} RETURNING id`:
            sql`INSERT INTO ${table}(${sql.join(fields.map(k=>sql.identifier(k)),sql`, `)}) VALUES(${sql.join(fields.map(k=>sql`${data[k]}`),sql`, `)}) RETURNING id`);
          if(!changed.rows.length)throw new NotFoundException();
          await auditClaim(tx,null,actor.id,'claim.master.save',{entity,id:changed.rows[0].id});return changed.rows[0];
        }
        await auditClaim(tx,null,actor.id,'claim.master.delete',{entity,id});return {id};
      });
      return {data:row,next:'/claim/master',message:'Perubahan master tersimpan.'};
    });
  }
}
