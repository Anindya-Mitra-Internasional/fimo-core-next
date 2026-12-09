import {Controller,Get,Query,Req} from '@nestjs/common';
import {sql, type SQL} from 'drizzle-orm';
import {authorize,type RequestContext} from './access';
import {db} from './db';

@Controller('search')
export class SearchController{
  @Get()
  async search(@Req() req:RequestContext,@Query('q') raw?:string){
    const staff=await authorize(req,'platform.search.view');
    const q=typeof raw==='string'?raw.trim().slice(0,160):'';
    if(q.length<2)return {groups:[],spotlight:null};
    const term='%'+q.replace(/[\\%_]/g,'\\$&')+'%';
    const groups:{key:string;label:string;hits:Record<string,unknown>[]}[]=[];
    async function add(perm:string,key:string,label:string,statement:SQL,link:(row:Record<string,unknown>)=>string){
      if(!staff.permissions.includes(perm))return;
      const {rows}=await db.execute(statement);
      if(rows.length)groups.push({key,label,hits:rows.map(r=>({title:r.title,subtitle:r.subtitle,href:link(r)}))});
    }
    const esc=encodeURIComponent;
    await add('branding.bus.view','buses','Armada Branding',sql`SELECT no_polisi title,concat_ws(' · ',fleet_no,hull_no,operator,route) subtitle FROM buses
      WHERE concat_ws(' ',no_polisi,fleet_no,hull_no,operator,route,bus_type) ILIKE ${term} ORDER BY no_polisi LIMIT 12`,r=>'/branding/buses?q='+esc(String(r.title)));
    await add('branding.booking.view','bookings','Booking Branding',sql`SELECT brand_name title,company_name subtitle,reference_no FROM booking_groups
      WHERE concat_ws(' ',brand_name,company_name,reference_no) ILIKE ${term} ORDER BY start_date DESC,id LIMIT 12`,r=>'/branding/bookings?ref='+esc(String(r.reference_no)));
    await add('branding.documents.view','nota','Nota Dinas',sql`SELECT number title,body->>'perihal' subtitle FROM notas
      WHERE concat_ws(' ',number,body->>'perihal') ILIKE ${term} ORDER BY created_at DESC LIMIT 12`,()=>'/branding/documents');
    await add('branding.documents.view','records','Administrasi Branding',sql`SELECT brand_name title, company_name subtitle FROM branding_clients
      WHERE concat_ws(' ',brand_name,company_name) ILIKE ${term} ORDER BY brand_name LIMIT 12`,()=>'/branding/documents');
    await add('claim.claim.view','claims','Klaim Subsidi',sql`SELECT id,claim_number title,operator_name subtitle FROM claims WHERE archived_at IS NULL
      AND concat_ws(' ',claim_number,operator_name) ILIKE ${term} ORDER BY created_at DESC LIMIT 12`,r=>'/claim/'+r.id);
    await add('spm.view','spm-findings','Temuan SPM',sql`SELECT violation_code title,source_identifier subtitle FROM spm_findings
      WHERE concat_ws(' ',violation_code,source_identifier,operator_reported) ILIKE ${term} ORDER BY occurred_date DESC,id LIMIT 12`,()=>'/spm/reconciliation');
    await add('spm.view','spm-rates','Tarif SPM',sql`SELECT kode_pelanggaran title,deskripsi_pelanggaran subtitle FROM spm_rates
      WHERE active AND concat_ws(' ',kode_pelanggaran,deskripsi_pelanggaran) ILIKE ${term} ORDER BY kode_pelanggaran LIMIT 12`,()=>'/spm/rates');
    await add('platform.users.view','users','Pengguna',sql`SELECT id,display_name title,username subtitle FROM staff WHERE concat_ws(' ',display_name,username) ILIKE ${term} ORDER BY username LIMIT 12`,r=>'/admin/users/'+r.id);
    let spotlight=null;
    if(staff.permissions.includes('branding.bus.view')){
      const matches=(await db.execute(sql`SELECT *,upper(no_polisi)=upper(${q}) OR upper(hull_no)=upper(${q}) exact FROM buses
        WHERE concat_ws(' ',no_polisi,hull_no,fleet_no) ILIKE ${term} ORDER BY  exact DESC NULLS LAST,no_polisi LIMIT 2`)).rows;
      if(matches.length===1||matches[0]?.exact && !matches[1]?.exact){
        const bus=matches[0];
        const bookings=staff.permissions.includes('branding.booking.view')?(await db.execute(sql`SELECT g.brand_name,g.company_name,d.status,g.start_date::text,g.end_date::text
          FROM booking_details d JOIN booking_groups g ON g.id=d.group_id WHERE d.bus_id=${bus.id} ORDER BY g.start_date DESC LIMIT 20`)).rows:[];
        spotlight={bus,bookings};
      }
    }
    return {groups,spotlight};
  }
}
