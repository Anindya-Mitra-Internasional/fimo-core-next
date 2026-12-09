import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import {sql} from 'drizzle-orm';
import {z} from 'zod';
import {db} from './db';
import type {Tx} from './files';

export function validate<T>(schema:z.ZodType<T>,input:unknown):T{
  const result=schema.safeParse(input);
  if(!result.success)throw new BadRequestException(result.error.issues.map(i=>`${i.path.join('.')}: ${i.message}`).join(', '));
  return result.data;
}
export const money=z.string().regex(/^\d{1,18}(?:\.\d{1,2})?$/,'Nominal harus positif atau nol, maksimal dua desimal.');
export const note=z.string().trim().max(4000);
export const title=z.string().trim().min(1).max(200);
export async function lockedClaim(tx:Tx,id:string){
  const [claim]=(await tx.execute(sql`SELECT * FROM claims WHERE id=${id} FOR UPDATE`)).rows;
  if(!claim)throw new NotFoundException('Klaim tidak ditemukan.');
  if(claim.archived_at)throw new ConflictException('Klaim diarsipkan.');
  return claim;
}
export function editable(status:unknown){
  if(status!=='DRAFT' && status!=='REVISION_REQUIRED')throw new ConflictException('Klaim terkunci pada status ini.');
}
export function reviewer(claim:Record<string,unknown>,actor:string){
  if(claim.status!=='IN_REVIEW')throw new ConflictException('Klaim tidak dalam verifikasi.');
  if(claim.submitted_by===actor)throw new ForbiddenException('Pengaju tidak dapat memverifikasi klaim sendiri.');
}
export async function auditClaim(tx:Tx,id:string|null,actor:string,action:string,detail:unknown={}){
  await tx.execute(sql`INSERT INTO claim_audit(claim_id,actor_id,action,detail) VALUES(${id},${actor},${action},${JSON.stringify(detail)}::jsonb)`);
}
export async function claimBundle(tx:Tx,id:string){
  const [claim]=(await tx.execute(sql`SELECT * FROM claim_listing WHERE id=${id}`)).rows;
  if(!claim)throw new NotFoundException('Klaim tidak ditemukan.');
  const items=(await tx.execute(sql`SELECT i.*,CASE WHEN i.tax_type='PPN_11' THEN 11 ELSE 0 END tax_rate,
    jsonb_build_object('code',category_code,'name',category_name,'category_type',i.category_type,'level',i.category_level) category,
    CASE WHEN nominal_base=0 THEN 'EMPTY' WHEN EXISTS(SELECT FROM claim_document_requirements r WHERE r.cost_category_id=i.cost_category_id
    AND r.is_mandatory AND NOT EXISTS(SELECT FROM claim_evidence e WHERE e.claim_item_id=i.id AND e.document_type_id=r.document_type_id))
    THEN 'IN_PROGRESS' ELSE 'COMPLETE' END completion_status,
    i.calculated_total-i.verified_amount unpaid FROM claim_items i WHERE i.claim_id=${id} ORDER BY category_code,i.id`)).rows;
  const revenues=(await tx.execute(sql`SELECT *, nominal-verified_amount unpaid FROM claim_revenues WHERE claim_id=${id} ORDER BY revenue_code,id`)).rows;
  const requirements=(await tx.execute(sql`SELECT r.*,d.name,d.code FROM claim_document_requirements r JOIN claim_document_types d ON d.id=r.document_type_id
    JOIN claim_items i ON i.cost_category_id=r.cost_category_id WHERE i.claim_id=${id} ORDER BY d.default_sort_order,d.code`)).rows;
  const documents=(await tx.execute(sql`SELECT e.*,f.file_name original_filename,f.checksum,f.size FROM claim_evidence e
    JOIN file_objects f ON e.object_id=f.id WHERE e.claim_id=${id} ORDER BY e.uploaded_at`)).rows;
  const versions=(await tx.execute(sql`SELECT version_number,stage,revision_reason,created_at FROM claim_versions WHERE claim_id=${id} ORDER BY version_number,created_at`)).rows;
  const itemIssues=items.filter(i=>i.completion_status==='IN_PROGRESS').map(i=>{
    const missingDocs=requirements.filter(r=>r.cost_category_id===i.cost_category_id && r.is_mandatory &&
      !documents.some(d=>d.claim_item_id===i.id && d.document_type_id===r.document_type_id)).map(r=>`${r.name} (${r.code})`);
    return {code:i.category_code,name:i.category_name,missing:missingDocs.length,missingDocs};
  });
  const warnings=itemIssues.length?[`${itemIssues.reduce((n,i)=>n+i.missing,0)} dokumen bukti belum diunggah. Pengajuan tetap dapat dikirim.`]:[];
  const blockingErrors=[];
  if(!items.some(i=>i.completion_status!=='EMPTY'))blockingErrors.push('Belum ada komponen biaya yang diisi.');
  if([claim.pic_name,claim.pic_position].some(v=>!String(v??'').trim() || v==='-'))blockingErrors.push('Nama dan jabatan penanggung jawab wajib diisi.');
  const [template]=(await tx.execute(sql`SELECT * FROM claim_letter_templates WHERE active ORDER BY is_default DESC,code LIMIT 1`)).rows;
  return {claim,items,revenues,documents,requirements,versions,template,validation:{isValid:!blockingErrors.length,blockingErrors,itemIssues,warnings}};
}
export async function readClaim(id:string) {
  return db.transaction(async tx=>{
    await tx.execute(sql`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY`);
    const [version]=(await tx.execute(sql`SELECT snapshot_json FROM claim_versions v JOIN claims c ON c.id=v.claim_id
      WHERE c.id=${id} AND c.status IN ('APPROVED','COMPLETED') AND v.stage='APPROVED'`)).rows;
    if(version){
      const snapshot=version.snapshot_json as Awaited<ReturnType<typeof claimBundle>>;
      const [current]=(await tx.execute(sql`SELECT status FROM claims WHERE id=${id}`)).rows;
      return {...snapshot,claim:{...snapshot.claim,...current}};
    }
    return claimBundle(tx,id);
  });
}
