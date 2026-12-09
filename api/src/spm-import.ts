import {BadRequestException, ConflictException} from '@nestjs/common';
import {createHash} from 'node:crypto';
import {sql} from 'drizzle-orm';
import {z} from 'zod';
import {db} from './db';
import type {Tx} from './files';

export const vendor='Vendor Outsourcing SDM';
const clock=z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const time=z.union([clock,z.literal(''),z.null()]).optional().transform(s=>s||null);
const clean=z.string().trim().max(4000).optional().transform(s=>s||null);
const rowSchema=z.object({
  date:z.iso.date(),time,stopAt:time,resumeAt:time,fleet:z.string().trim().min(1).max(80).toUpperCase(),
  code:z.string().trim().min(1).max(32).toUpperCase(),sourceRef:clean,evidence:clean,
  durationMinutes:z.number().int().nonnegative().max(1000000).nullish().transform(n=>n??null)
});
const batchSchema=z.object({
  source:z.enum(['DISHUB','OPERATOR']),operatorName:z.string().trim().max(100).optional(),fileName:z.string().trim().min(1).max(200),
  rawCsv:z.string().max(2000000).optional(),rows:z.array(z.unknown()).min(1).max(20000)
});
export async function auditSpm(tx:Tx,actor:string,entity:string,action:string,detail:unknown) {
  await tx.execute(sql`INSERT INTO spm_audit(actor_id,action,entity_id,detail) VALUES(${actor},${action},${entity},${JSON.stringify(detail)}::jsonb)`);
}
export async function importSpm(actor:string,body:unknown) {
  const parsed=batchSchema.safeParse(body);
  if(!parsed.success)throw new BadRequestException('Berkas atau baris impor tidak valid.');
  const input=parsed.data,operator=input.source==='OPERATOR'?input.operatorName:null;
  if(input.source==='OPERATOR' && !['PT AMI','PT JTT',vendor].includes(operator??''))throw new BadRequestException('Pilih operator temuan.');
  const rows=input.rows.map(r=>rowSchema.safeParse(r));
  const digest=createHash('sha256').update(JSON.stringify([input.source,operator,rows.map((r,i)=>r.success?r.data:input.rows[i])])).digest('hex');
  return db.transaction(async tx=>{
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('spm.import'))`);
    const [existing]=(await tx.execute(sql`SELECT id,result FROM spm_batches WHERE digest=${digest}`)).rows;
    const pending=existing?(await tx.execute(sql`SELECT row_no FROM spm_pending_rows WHERE batch_id=${existing.id}`)).rows.map(r=>Number(r.row_no)):null;
    if(existing && !pending?.length)return existing.result;
    const [batch]=existing?[existing]:(await tx.execute(sql`INSERT INTO spm_batches(digest,source,operator_name,file_name,raw_csv,row_count,actor_id)
       VALUES(${digest},${input.source},${operator??null},${input.fileName},${input.rawCsv??null},${input.rows.length},${actor}) RETURNING id`)).rows;
    const result={ok:true,batchId:batch.id,inserted:0,duplicates:0,errors:0,matched:0,unmatched:0,clarified:0,stillViolation:0};
    if(existing){Object.assign(result,existing.result);result.unmatched=0;}
    const known=new Set((await tx.execute(sql`SELECT kode_pelanggaran FROM spm_rates`)).rows.map(r=>r.kode_pelanggaran));
    for(const [index,item] of rows.entries()){
      if(pending && !pending.includes(index))continue;
      if(!item.success||!known.has(item.data.code)){result.errors++;continue;}
      const r=item.data;
      if(input.source==='DISHUB'){
        const ids=(await tx.execute(sql`SELECT id FROM buses WHERE ${r.fleet} IN (upper(btrim(hull_no)),upper(btrim(fleet_no)),no_polisi) ORDER BY id LIMIT 2 FOR SHARE`)).rows;
        const added=await tx.execute(sql`INSERT INTO spm_findings(batch_id,bus_id,source_identifier,occurred_date,occurred_time,source_ref,violation_code,dishub_evidence,
          dishub_stop_at,dishub_resume_at,dishub_reported_min) VALUES(${batch.id},${ids.length===1?ids[0].id:null},${r.fleet},${r.date},${r.time},${r.sourceRef},
          ${r.code},${r.evidence},${r.stopAt},${r.resumeAt},${r.durationMinutes}) ON CONFLICT DO NOTHING RETURNING id`);
        if(added.rows.length)result.inserted++;else result.duplicates++;
      }else{
        const matches=(await tx.execute(sql`SELECT id,bus_id,manual_mapping,status,source_ref FROM spm_findings WHERE source_identifier=${r.fleet}
          AND occurred_date=${r.date} AND violation_code=${r.code} AND (${r.time}::time IS NULL OR occurred_time=${r.time}::time)
          ORDER BY (source_ref IS NOT DISTINCT FROM ${r.sourceRef}) DESC,id FOR UPDATE`)).rows;
        const exact=r.sourceRef ? matches.filter(m=>m.source_ref===r.sourceRef) : [];
        const f=exact.length===1?exact[0]:matches.length===1?matches[0]:null;
        if(!f){
          await tx.execute(sql`INSERT INTO spm_pending_rows VALUES(${batch.id},${index},${JSON.stringify(r)}::jsonb) ON CONFLICT DO NOTHING`);
          result.unmatched++;continue;
        }
        if((await tx.execute(sql`SELECT id FROM spm_penalties WHERE finding_id=${f.id}`)).rows.length) throw new ConflictException('Temuan sudah memiliki snapshot denda.');
        const [updated]=(await tx.execute(sql`UPDATE spm_findings SET operator_reported=${operator},operator_evidence=${r.evidence},
          bus_id=CASE WHEN ${operator}=${vendor} AND NOT manual_mapping THEN NULL ELSE bus_id END,
          operator_reported_min=${r.durationMinutes},operator_stop_at=${r.stopAt},operator_resume_at=${r.resumeAt},
          status=CASE WHEN status IN ('Pending Review','Klarifikasi Diajukan') THEN 'Matched' ELSE status END WHERE id=${f.id} RETURNING status`)).rows;
        await tx.execute(sql`DELETE FROM spm_pending_rows WHERE batch_id=${batch.id} AND row_no=${index}`);
        result.matched++;
        if(updated.status==='Klarifikasi Diajukan')result.clarified++;else result.stillViolation++;
      }
    }
    await tx.execute(sql`UPDATE spm_batches SET result=${JSON.stringify(result)}::jsonb WHERE id=${batch.id}`);
    await auditSpm(tx,actor,String(batch.id),'spm.import',result);
    return result;
  });
}
