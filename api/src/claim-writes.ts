import {BadRequestException,ConflictException,ForbiddenException} from '@nestjs/common';
import {sql} from 'drizzle-orm';
import {z} from 'zod';
import type {Tx} from './files';
import {auditClaim,claimBundle,editable,money,note,reviewer,title,validate} from './claim-data';

type Values=Record<string,unknown>;
const itemInput=z.object({id:z.uuid(),nominal_base:money,tax_type:z.enum(['NONE','PPN_11'])}).strict();
const revenueInput=z.object({revenue_code:title,revenue_name:title,category:z.enum(['TICKET','BRANDING']),nominal:money}).strict();
const amountInput=z.object({id:z.uuid(),amount:money}).strict();
function unique(rows:string[]){
  if(new Set(rows).size!==rows.length)throw new BadRequestException('Ada baris duplikat.');
}
async function compareRows(tx:Tx,expected:unknown[],query:ReturnType<typeof sql>){
  const checked=(await tx.execute(query)).rows;
  if(checked.length!==expected.length || checked.some(r=>r.matches!==true))
    throw new ConflictException('Verifikasi penyimpanan gagal. Seluruh perubahan dibatalkan.');
}
export async function saveItems(tx:Tx,c:Values,raw:unknown,actor:string){
  editable(c.status);
  const rows=validate(z.array(itemInput).min(1),raw);unique(rows.map(r=>r.id));
  const input=sql`jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) AS x(id uuid,nominal_base numeric,tax_type text)`;
  const found=await tx.execute(sql`SELECT i.id FROM claim_items i JOIN ${input} ON i.id=x.id WHERE claim_id=${c.id}`);
  if(found.rows.length!==rows.length)throw new BadRequestException('Item dari klaim lain atau tidak tersedia.');
  await tx.execute(sql`UPDATE claim_items i SET nominal_base=x.nominal_base,tax_type=x.tax_type,verified_amount=NULL
    FROM ${input} WHERE i.id=x.id AND i.claim_id=${c.id}`);
  await compareRows(tx,rows,sql`SELECT (i.nominal_base=x.nominal_base AND i.tax_type=x.tax_type) matches
    FROM ${input} JOIN claim_items i ON i.id=x.id AND i.claim_id=${c.id}`);
  await auditClaim(tx,String(c.id),actor,'claim.items',rows);
}
export async function saveRevenues(tx:Tx,c:Values,raw:unknown,actor:string){
  editable(c.status);
  const rows=validate(z.array(revenueInput),raw);unique(rows.map(r=>r.revenue_code));
  const input=sql`jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) AS x(revenue_code text,revenue_name text,category text,nominal numeric)`;
  await tx.execute(sql`DELETE FROM claim_revenues WHERE claim_id=${c.id} AND source_key IS NULL AND revenue_code NOT IN(SELECT revenue_code FROM ${input})`);
  await tx.execute(sql`INSERT INTO claim_revenues(claim_id,revenue_code,revenue_name,category,nominal)
    SELECT ${c.id},revenue_code,revenue_name,category,nominal FROM ${input}
    ON CONFLICT(claim_id,revenue_code) DO UPDATE SET revenue_name=excluded.revenue_name,category=excluded.category,nominal=excluded.nominal,verified_amount=NULL
    WHERE claim_revenues.source_key IS NULL`);
  await compareRows(tx,rows,sql`SELECT (r.revenue_name=x.revenue_name AND r.category=x.category AND r.nominal=x.nominal) matches
    FROM ${input} JOIN claim_revenues r ON r.revenue_code=x.revenue_code AND r.claim_id=${c.id}`);
  await auditClaim(tx,String(c.id),actor,'claim.revenues',rows);
}
export async function verifyClaim(tx:Tx,c:Values,raw:unknown,actor:string){
  reviewer(c,actor);
  const prior=await tx.execute(sql`SELECT 1 FROM claim_versions WHERE claim_id=${c.id} AND stage='SUBMITTED' AND created_by=${actor} LIMIT 1`);
  if(prior.rows.length)throw new ForbiddenException('Pengaju tidak dapat memverifikasi klaim sendiri.');
  const batch=validate(z.object({items:z.array(amountInput).min(1),revenues:z.array(amountInput)}).strict(),raw);
  const lists=[{table:'claim_items',bound:'calculated_total',rows:batch.items},{table:'claim_revenues',bound:'nominal',rows:batch.revenues}];
  for(const {table,bound,rows} of lists){
    unique(rows.map(r=>r.id));
    const input=sql`jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) AS x(id uuid,amount numeric)`;
    const [check]=(await tx.execute(sql`SELECT count(*)::int total,count(x.id)::int matched,
      coalesce(bool_and(x.amount BETWEEN 0 AND r.${sql.identifier(bound)}),true) valid
      FROM ${sql.identifier(table)} r LEFT JOIN ${input} ON x.id=r.id WHERE r.claim_id=${c.id}`)).rows;
    if(check.total!==rows.length || check.matched!==rows.length || !check.valid)
      throw new BadRequestException('Setiap baris wajib diverifikasi. Nilai harus antara 0 dan nilai usulan.');
  }
  for(const {table,rows} of lists){
    // The parent lock and the validation above establish that every row already exists.
    // Insert from the complete source row so a conflicting ID outside this claim can never be updated.
    const columns=table==='claim_items'?['id','claim_id','cost_category_id','category_code','category_name','category_type','nominal_base','tax_type','notes']:
      ['id','claim_id','revenue_code','revenue_name','category','nominal','source_key','notes'];
    const names=sql.join(columns.map(k=>sql.identifier(k)),sql`, `);
    const existing=sql.join(columns.map(k=>sql`r.${sql.identifier(k)}`),sql`, `);
    const input=sql`jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) AS x(id uuid,amount numeric)`;
    // Postgres fires BEFORE INSERT even for the update path of an upsert.
    // Verified rows may only update an existing row during review.
    await tx.execute(sql`INSERT INTO ${sql.identifier(table)}(${names},verified_amount)
      SELECT ${existing},x.amount FROM ${sql.identifier(table)} r JOIN ${input} ON x.id=r.id WHERE r.claim_id=${c.id}
      ON CONFLICT(id) DO UPDATE SET verified_amount=excluded.verified_amount`);
    await compareRows(tx,rows,sql`SELECT r.verified_amount=x.amount matches FROM ${input}
      JOIN ${sql.identifier(table)} r ON r.id=x.id AND r.claim_id=${c.id}`);
  }
  await tx.execute(sql`UPDATE claims SET verified_by=${actor},verified_at=clock_timestamp() WHERE id=${c.id}`);
  await auditClaim(tx,String(c.id),actor,'claim.verified_save',batch);
}
export async function transition(tx:Tx,c:Values,action:string,actor:string,rawReason:unknown){
  const reason=validate(note,rawReason??''),id=String(c.id);
  if(action==='archive'){
    editable(c.status);
    await tx.execute(sql`UPDATE claims SET archived_at=clock_timestamp(),archived_by=${actor} WHERE id=${id}`);
  }else if(action==='submit'){
    editable(c.status);const bundle=await claimBundle(tx,id);
    if(!bundle.validation.isValid)throw new BadRequestException(bundle.validation.blockingErrors.join(' '));
    const version=Number(c.current_version)+(c.status==='REVISION_REQUIRED'?1:0);
    await tx.execute(sql`INSERT INTO claim_versions(claim_id,stage,version_number,snapshot_json,revision_reason,created_by)
      VALUES(${id},'SUBMITTED',${version},${JSON.stringify(bundle)}::jsonb,${reason||null},${actor})`);
    await tx.execute(sql`UPDATE claim_items SET verified_amount=NULL WHERE claim_id=${id} AND verified_amount IS NOT NULL`);
    await tx.execute(sql`UPDATE claim_revenues SET verified_amount=NULL WHERE claim_id=${id} AND verified_amount IS NOT NULL`);
    await tx.execute(sql`UPDATE claims SET status='IN_REVIEW',submitted_by=${actor},submission_date=clock_timestamp(),current_version=${version},
      verified_at=NULL,verified_by=NULL WHERE id=${id}`);
  }else if(action==='approve'){
    if(c.status!=='IN_REVIEW' || !c.verified_at)throw new ConflictException('Verifikasi semua nilai terlebih dahulu.');
    const previous=await tx.execute(sql`SELECT 1 FROM claim_audit WHERE claim_id=${id} AND action='claim.verified_save' AND actor_id=${actor}
     `);
    if(c.verified_by===actor || previous.rows.length)throw new ForbiddenException('Verifikator tidak dapat menyetujui klaim yang sama.');
    await tx.execute(sql`UPDATE claims SET status='APPROVED',approved_by=${actor} WHERE id=${id}`);
    const bundle=await claimBundle(tx,id);
    await tx.execute(sql`INSERT INTO claim_versions(claim_id,stage,version_number,snapshot_json,revision_reason,created_by)
      VALUES(${id},'APPROVED',${c.current_version},${JSON.stringify(bundle)}::jsonb,${reason||null},${actor})`);
  }else if(action==='complete'){
    if(c.status!=='APPROVED')throw new ConflictException('Tandai Selesai hanya untuk klaim Disetujui.');
    await tx.execute(sql`UPDATE claims SET status='COMPLETED' WHERE id=${id}`);
  }else if(action==='revision'||action==='reject'){
    reviewer(c,actor);
    await tx.execute(sql`UPDATE claims SET status='REVISION_REQUIRED' WHERE id=${id}`);
  }else throw new BadRequestException('Aksi klaim tidak dikenal.');
  await auditClaim(tx,id,actor,'claim.'+action,{reason,from:c.status});
  if(action!=='archive'){
    const [record]=(await tx.execute(sql`SELECT status,current_version FROM claims WHERE id=${id}`)).rows;
    await tx.execute(sql`INSERT INTO notifications(dedupe_key,event_type,module_code,severity,title,description,entity_id,href)
      VALUES(${['claim',id,record.current_version,record.status].join(':')},'claim.status','claim','info',${'Klaim '+c.claim_number},
      ${'Status klaim: '+record.status},${id},${'/claim/'+id}) ON CONFLICT(dedupe_key) DO NOTHING`);
  }
}
