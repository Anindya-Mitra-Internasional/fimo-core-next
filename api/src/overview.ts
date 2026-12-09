import { BadRequestException, Controller, Get, Query, Req } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { authorize, type RequestContext } from './access';
import { db } from './db';

@Controller('branding/overview')
export class OverviewController {
  @Get()
  async overview(@Req() request:RequestContext, @Query() query:unknown) {
    const actor = await authorize(request,'branding.dashboard.view');
    const period = z.object({start:z.iso.date(),end:z.iso.date()}).safeParse(query);
    if (!period.success || period.data.start > period.data.end) throw new BadRequestException('Periode tidak valid.');
    const {start,end} = period.data;
    const can = (permission:string) => actor.permissions.includes(permission);
    return db.transaction(async tx => {
      await tx.execute(sql`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY`);
      const buses = can('branding.bus.view') ? (await tx.execute(sql`
        SELECT id,no_polisi,hull_no,route FROM buses ORDER BY route,no_polisi`)).rows : [];
      const bookings = can('branding.booking.view') ? (await tx.execute(sql`
        SELECT d.id,d.bus_id,g.id transaction_id,g.reference_no,g.brand_name,g.company_name,
          d.placement,g.start_date::text,g.end_date::text,d.status
        FROM booking_details d JOIN booking_groups g ON d.group_id=g.id ORDER BY g.end_date,d.id`)).rows : [];
      const trend = can('branding.booking.view') ? (await tx.execute(sql`
        WITH monthly AS (SELECT revenue_month,sum(amount) AS revenue FROM income_candidates
          WHERE revenue_month BETWEEN date_trunc('month',${start}::date) AND date_trunc('month',${end}::date)
          GROUP BY revenue_month)
        SELECT to_char(revenue_month,'YYYY-MM') AS month,revenue::text,sum(revenue) OVER()::text AS total
        FROM monthly ORDER BY revenue_month`)).rows : [];
      const reminders = can('branding.booking.view') ? (await tx.execute(sql`
        SELECT reference_no AS "referenceNo",company AS "clientName",buses,end_date::text AS "endDate",days
        FROM expiration_reminders ORDER BY days,reference_no`)).rows : [];
      const records = can('branding.documents.view') ? (await tx.execute(sql`
        SELECT id,brand_name,company_name FROM branding_clients ORDER BY brand_name`)).rows : [];
      const docs = can('branding.documents.view') ? (await tx.execute(sql`
        SELECT record_id,doc_type FROM admin_documents WHERE current`)).rows : [];
      return {buses,bookings,trend,reminders,records,docs,total:trend[0]?.total ?? '0'};
    });
  }
}
