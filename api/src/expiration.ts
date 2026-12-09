import {BadRequestException,ConflictException,Controller,Get,NotFoundException,Param,Post,Query,Req,StreamableFile} from '@nestjs/common';
import {sql} from 'drizzle-orm';
import {z} from 'zod';
import {db} from './db';
import {authorize,type RequestContext} from './access';
import {getObject} from './objects';
import {fileAudit,storeFile,type Tx} from './files';
import {newLetter,signature,toBytes} from './presentation/stationery';
function dateLabel(s:string){return new Intl.DateTimeFormat('id-ID',{dateStyle:'long',timeZone:'Asia/Jakarta'}).format(new Date(s+'T00:00:00+07:00'));}
type Row={id:string;group_id:string;reference_no:string;company_name:string|null;brand_name:string;start_date:string;end_date:string;bus_no_polisi_snapshot:string;bus_hull_no_snapshot:string|null};
async function members(tx:Tx,ref:string,end?:string) {
  if(end && !z.iso.date().safeParse(end).success)throw new BadRequestException('Tanggal akhir tidak valid.');
  return (await tx.execute(sql`SELECT d.id,g.id group_id,g.reference_no,g.company_name,g.brand_name,g.start_date::text,g.end_date::text,
    i.bus_no_polisi_snapshot,i.bus_hull_no_snapshot,i.bus_operator_snapshot,i.bus_type_snapshot,i.bus_route_snapshot,i.bus_fleet_no_snapshot,i.snapshot_at
    FROM booking_groups g JOIN booking_details d ON d.group_id=g.id JOIN booking_bus_identity i ON i.booking_id=d.id
    WHERE g.reference_no=${ref} AND (${end||null}::date IS NULL OR g.end_date=${end||null}::date) ORDER BY i.bus_no_polisi_snapshot,d.id`)).rows as unknown as Row[];
}
async function writePdf(rows:Row[]){
  const r=rows[0],company=r.company_name||r.brand_name;
  const b=await newLetter();
  b.line('PEMBERITAHUAN BERAKHIRNYA MASA PEMASANGAN BRANDING',{size:13,bold:true});b.space(4);
  b.line('Kepada Yth.: '+company);b.line('Perihal: Pemberitahuan Berakhirnya Masa Pemasangan Branding');b.space(10);
  b.line('Dengan hormat,');b.space(5);
  b.line('Sehubungan dengan kerja sama pemasangan media branding pada armada Trans Jogja, bersama ini kami informasikan bahwa masa pemasangan branding '+company+' akan berakhir pada tanggal '+dateLabel(r.end_date)+', dengan rincian sebagai berikut:');b.space(5);
  b.line('Nama Perusahaan: '+company);b.line('Nomor Referensi: '+r.reference_no);b.line('Periode Pemasangan: '+dateLabel(r.start_date)+' s.d. '+dateLabel(r.end_date));
  b.line('Jumlah Armada: '+rows.length+' unit');b.line('Daftar armada: '+rows.map(i=>i.bus_no_polisi_snapshot+(i.bus_hull_no_snapshot?' (lambung '+i.bus_hull_no_snapshot+')':'')).join(', '));b.space(8);
  b.line('Berkenaan dengan hal tersebut, kami mohon konfirmasi mengenai rencana kelanjutan atau perpanjangan masa pemasangan branding dimaksud sebelum periode kerja sama berakhir. Konfirmasi tersebut diperlukan sebagai dasar bagi kami dalam melakukan penyesuaian administrasi, penjadwalan, serta pengelolaan media branding pada armada Trans Jogja.');
  b.space(8);b.line('Demikian pemberitahuan ini kami sampaikan. Atas perhatian dan kerja sama yang telah terjalin, kami mengucapkan terima kasih.');
  signature(b,'Manajer Transportasi','Wahyu Saktiaji');return Buffer.from(await toBytes(b.doc));
}
@Controller('branding/expiration')
export class ExpirationController {
  @Get('preview')
  async preview(@Req() req:RequestContext,@Query('ref') ref='',@Query('end') end?:string){
    await authorize(req,'branding.documents.view');
    return db.transaction(async tx=>{
      const rows=await members(tx,ref,end);
      const history=(await tx.execute(sql`SELECT f.id,l.end_date::text,f.file_name,l.created_at,jsonb_build_object('display_name',s.display_name,'username',s.username) actor
        FROM expiration_letters l JOIN booking_groups g ON g.id=l.group_id JOIN file_objects f ON f.id=l.object_id JOIN staff s ON s.id=l.actor_id
        WHERE g.reference_no=${ref} ORDER BY l.created_at DESC`)).rows;
      return {rows,history};
    });
  }
  private async saved(actor:string,ref:string,end:string) {
    const [f]=(await db.execute(sql`SELECT f.* FROM expiration_letters l JOIN booking_groups g ON g.id=l.group_id JOIN file_objects f ON f.id=l.object_id
      WHERE g.reference_no=${ref} AND l.end_date=${end}::date`)).rows;
    if(!f)return;
    const bytes=await getObject(String(f.object_key),String(f.version_id),String(f.checksum));
    await db.transaction(tx=>fileAudit(tx,actor,String(f.id),'expiration.download'));
    return new StreamableFile(bytes,{type:'application/pdf',disposition:'inline; filename="'+f.file_name+'"'});
  }
  @Get(':ref/pdf')
  async download(@Req() req:RequestContext,@Param('ref') ref:string,@Query('end') end:string){
    const actor=await authorize(req,'branding.documents.view');
    if(!z.iso.date().safeParse(end).success)throw new BadRequestException();
    const existing=await this.saved(actor.id,ref,end);if(!existing)throw new NotFoundException();return existing;
  }
  @Post(':ref/pdf')
  async create(@Req() req:RequestContext,@Param('ref') ref:string,@Query('end') end?:string){
    const actor=await authorize(req,'branding.documents.manage',true);
    const rows=await db.transaction(tx=>members(tx,ref,end));if(!rows.length)throw new NotFoundException();
    const first=rows[0],existing=await this.saved(actor.id,ref,first.end_date);if(existing)return existing;
    const bytes=await writePdf(rows),name='Surat-Pemberitahuan-'+first.reference_no+'-'+first.end_date+'.pdf';
    try{
      await storeFile({buffer:bytes,mimetype:'application/pdf',originalname:name},actor.id,async(tx,id)=>{
        await tx.execute(sql`SELECT id FROM booking_groups WHERE id=${first.group_id} FOR UPDATE`);
        await tx.execute(sql`LOCK TABLE booking_details IN SHARE MODE`);
        if(JSON.stringify(await members(tx,ref,end))!==JSON.stringify(rows))throw new ConflictException('Armada berubah. Muat ulang surat.');
        await tx.execute(sql`INSERT INTO expiration_letters(group_id,end_date,object_id,actor_id,snapshot)
          VALUES(${first.group_id},${first.end_date},${id},${actor.id},${JSON.stringify(rows)}::jsonb)`);
        await fileAudit(tx,actor.id,id,'expiration.create');
      });
    }catch(error){
      if((error as {cause?:{code?:string}}).cause?.code!=='23505')throw error;
    }
    const result=await this.saved(actor.id,ref,first.end_date);if(!result)throw new NotFoundException();return result;
  }
}
