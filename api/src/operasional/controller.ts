import {BadRequestException, ConflictException, Controller, Get, Post, Query, Req} from '@nestjs/common';
import {z} from 'zod';
import {authorize,type RequestContext} from '../access';
import {pool} from '../db';
import {parseTab, SheetFormatError, tabs, type Point} from './parser';
import {readSheets, type SheetReader} from './sheets';

export async function refresh(actor:string, read:SheetReader=readSheets){
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    const {rows:[lock]}=await client.query("SELECT pg_try_advisory_xact_lock(hashtext('fimo.operasional')) AS available");
    if(!lock.available)throw new ConflictException('Refresh masih berlangsung. Tunggu sebentar.');
    const {rows:[log]}=await client.query(`INSERT INTO operasional_refresh_log(triggered_by,status)
      VALUES ($1,'running') RETURNING id`,[actor]);
    await client.query('SAVEPOINT before_import');
    let status='success', warnings:string[]=[], written=0;
    try{
      const responses=await read();
      const facts:Point[]=[], transactions:Point[]=[];
      for(const tab of tabs){
        const parsed=parseTab(tab,responses.get(tab)??{},responses.year??'');
        for(const point of parsed.points)(tab==='Pendapatan'?transactions:facts).push(point);
        warnings=warnings.concat(parsed.warnings);
      }
      await client.query(`INSERT INTO operasional_fakta(periode,trayek,metrik,nilai)
        SELECT periode,label,metric,value FROM jsonb_to_recordset($1::jsonb)
          AS r(periode date,label text,metric text,value numeric)
        ON CONFLICT(periode,trayek,metrik) DO UPDATE SET nilai=excluded.nilai`,[JSON.stringify(facts)]);
      await client.query(`INSERT INTO operasional_transaksi(periode,tipe_pembayaran,jumlah_transaksi)
        SELECT periode,label,value FROM jsonb_to_recordset($1::jsonb)
          AS r(periode date,label text,value numeric)
        ON CONFLICT(periode,tipe_pembayaran) DO UPDATE SET jumlah_transaksi=excluded.jumlah_transaksi`,[JSON.stringify(transactions)]);
      written=facts.length+transactions.length;
      if(warnings.length)status='warning';
    }catch(error){
      await client.query('ROLLBACK TO SAVEPOINT before_import');
      status='failed';
      // Never persist response bodies, cell contents, service account details or driver errors.
      warnings=[error instanceof SheetFormatError?error.message:'Periksa koneksi, konfigurasi, dan akses Sheet.'];
    }
    await client.query(`UPDATE operasional_refresh_log SET status=$1,finished_at=clock_timestamp(),
      rows_upserted=$2,warnings=$3::jsonb WHERE id=$4`,[status,written,JSON.stringify(warnings),log.id]);
    await client.query('COMMIT');
    return {status,written,warningCount:warnings.length};
  }catch(error){
    await client.query('ROLLBACK');
    throw error;
  }finally{client.release();}
}

@Controller('operasional')
export class OperationalController {
  @Post('refresh')
  async update(@Req() req:RequestContext){
    const actor=await authorize(req,'operasional.refresh',true);
    return refresh(actor.id);
  }

  @Get()
  async summary(@Req() req:RequestContext,@Query('periode') raw?:string){
    await authorize(req,'operasional.view');
    if(!z.string().regex(/^20\d\d-(0[1-9]|1[0-2])$/).optional().safeParse(raw).success)
      throw new BadRequestException('Periode tidak valid.');
    // A single snapshot covers the log, both series and the previous December.
    const {rows:[data]}=await pool.query(`WITH dates AS (
        SELECT DISTINCT periode FROM operasional_fakta UNION SELECT DISTINCT periode FROM operasional_transaksi
      ), selected AS (
        SELECT coalesce($1::date,max(periode) FILTER(WHERE periode<=booking_today()),booking_today()) AS d FROM dates
      ), bounds AS (
        SELECT d,date_trunc('year',d::timestamp)::date AS jan FROM selected
      )
      SELECT to_char(d,'YYYY-MM') AS periode,
        ARRAY(SELECT DISTINCT extract(year FROM periode)::int FROM dates ORDER BY 1 DESC) AS years,
        (SELECT json_build_object('status',status,'at',finished_at,'rows',rows_upserted,
          'warnings',jsonb_array_length(warnings),'message',CASE WHEN status='failed' THEN warnings->>0 END)
          FROM operasional_refresh_log ORDER BY id DESC LIMIT 1) AS last,
        coalesce((SELECT json_agg(json_build_object('month',to_char(periode,'YYYY-MM'),'label',trayek,'metric',metrik,'value',nilai))
          FROM operasional_fakta WHERE periode>=jan-interval '1 month' AND periode<jan+interval '1 year'),'[]') AS facts,
        coalesce((SELECT json_agg(json_build_object('month',to_char(periode,'YYYY-MM'),'label',tipe_pembayaran,'metric','transaksi','value',jumlah_transaksi))
          FROM operasional_transaksi WHERE periode>=jan-interval '1 month' AND periode<jan+interval '1 year'),'[]') AS payments
      FROM bounds`,[raw?raw+'-01':null]);
    return data;
  }
}
