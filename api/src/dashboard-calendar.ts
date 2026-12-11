import { BadRequestException } from '@nestjs/common';
import { sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { db } from './db';

export async function dashboardCalendar(permissions: string[], start: string, end: string) {
  if (!z.iso.date().safeParse(start).success || !z.iso.date().safeParse(end).success ||
      end <= start || Date.parse(end) - Date.parse(start) > 62 * 86400000) {
    throw new BadRequestException('Rentang kalender tidak valid.');
  }
  return db.transaction(async tx => {
    await tx.execute(sql`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY`);
    const events: { category: string; day: string; title: string; href: string }[] = [];
    const during = (day: SQL) => sql`${day} >= ${start}::date AND ${day} < ${end}::date`;
    async function read(permission: string, category: string, query: SQL, link: (key: string) => string) {
      if (!permissions.includes(permission)) return;
      for (const row of (await tx.execute(query)).rows) {
        events.push({category, day: String(row.day), title: String(row.title), href: link(String(row.key))});
      }
    }
    await read('branding.booking.view','Branding',sql`
      SELECT d.event_date::text AS day, concat(d.label, ' · ', g.brand_name,' · ',g.reference_no) title, g.reference_no key
      FROM booking_groups g CROSS JOIN LATERAL (VALUES (g.start_date,'Mulai tayang'),(g.end_date,'Akhir tayang')) d(event_date,label)
      WHERE ${during(sql`d.event_date`)}`, key => '/branding/bookings?ref='+encodeURIComponent(key));
    await read('spm.view','SPM',sql`
      SELECT occurred_date::text AS day,concat(violation_code,' · ',source_identifier,' · ',status) title FROM spm_findings
      WHERE ${during(sql`occurred_date`)}`, () => '/spm');
    await read('spm.view','Denda SPM',sql`
      SELECT (p.created_at AT TIME ZONE 'Asia/Jakarta')::date::text AS day,
        concat(f.violation_code,' · ',f.source_identifier,' · Rp ',p.amount,' · ',p.doc_status) title
      FROM spm_penalties p JOIN spm_findings f ON f.id=p.finding_id
      WHERE ${during(sql`(p.created_at AT TIME ZONE 'Asia/Jakarta')::date`)}`, () => '/spm/penalties');
    await read('claim.claim.view','Klaim subsidi',sql`
      SELECT d.event_date::text AS day,concat(d.label,' · ',c.claim_number) title,c.id key FROM claims c
      CROSS JOIN LATERAL (VALUES ((c.submission_date AT TIME ZONE 'Asia/Jakarta')::date,'Diajukan'),
        ((c.verified_at AT TIME ZONE 'Asia/Jakarta')::date,'Diverifikasi')) d(event_date,label)
      WHERE c.archived_at IS NULL AND ${during(sql`d.event_date`)}`, key => '/claim/'+key);
    await read('branding.documents.view','Nota Dinas',sql`
      SELECT (signed_at AT TIME ZONE 'Asia/Jakarta')::date::text AS day,concat(number,' · ',signed_by_name) title
      FROM notas WHERE ${during(sql`(signed_at AT TIME ZONE 'Asia/Jakarta')::date`)}`, () => '/branding/documents');
    await read('branding.reports.view','Klaim branding',sql`
      SELECT (created_at AT TIME ZONE 'Asia/Jakarta')::date::text AS day,
        concat('Laporan tersimpan · ',title,' · periode ',to_char(report_month,'MM/YYYY')) title
      FROM income_reports WHERE ${during(sql`(created_at AT TIME ZONE 'Asia/Jakarta')::date`)}`, () => '/branding/pendapatan/klaim');
    return events.sort((a,b)=>a.day.localeCompare(b.day)||a.title.localeCompare(b.title,'id'));
  });
}
