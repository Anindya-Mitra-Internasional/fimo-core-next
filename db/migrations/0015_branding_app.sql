CREATE TABLE branding_app_prices (
  package text NOT NULL CHECK(package IN ('HOME_SLIDE','HOME_POPUP')),
  months integer NOT NULL CHECK(months IN (1,3,6,12)),
  gross integer NOT NULL CHECK(gross>0),
  PRIMARY KEY(package,months)
);
INSERT INTO branding_app_prices VALUES
 ('HOME_SLIDE',1,1300000),('HOME_SLIDE',3,3705000),('HOME_SLIDE',6,7020000),('HOME_SLIDE',12,12480000),
 ('HOME_POPUP',1,2200000),('HOME_POPUP',3,6270000),('HOME_POPUP',6,11880000),('HOME_POPUP',12,21120000);
CREATE TABLE branding_app_bookings (
 group_id uuid NOT NULL REFERENCES booking_groups,
 slot text NOT NULL CHECK(slot IN ('A','B')),notes text,booking_date date,
 PRIMARY KEY(group_id,slot),
 package text NOT NULL,months integer NOT NULL,gross integer NOT NULL CHECK(gross>0),
 status text NOT NULL CHECK(status IN ('BOOKING','PROSES','BERJALAN','SELESAI')),
 FOREIGN KEY(package,months) REFERENCES branding_app_prices
);
ALTER TABLE branding_payment_plans ADD COLUMN app numeric(20,0) NOT NULL DEFAULT 0 CHECK(app>=0);
ALTER TABLE branding_payment_plans DROP CONSTRAINT branding_payment_plans_check;
ALTER TABLE branding_payment_plans ADD CHECK(indoor+outdoor+app>0);

ALTER TABLE branding_penalty_rates ADD COLUMN app numeric(6,3) NOT NULL DEFAULT 1 CHECK(app BETWEEN 0 AND 100);

CREATE FUNCTION check_app_period() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE period booking_groups%ROWTYPE;
BEGIN
  IF NEW.status='SELESAI' THEN RETURN NEW; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('fimo.app.slot.'||NEW.slot));
  SELECT * INTO STRICT period FROM booking_groups WHERE id=NEW.group_id;
  IF EXISTS(SELECT FROM branding_app_bookings a JOIN booking_groups g ON g.id=a.group_id
    WHERE a.slot=NEW.slot AND a.group_id<>NEW.group_id AND a.status<>'SELESAI'
      AND g.end_date>=booking_today() AND g.end_date>=period.start_date AND g.start_date<=period.end_date) THEN
    RAISE EXCEPTION 'Slot App % sudah dipesan pada periode tersebut.',NEW.slot USING ERRCODE='23P01';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_app_period BEFORE INSERT OR UPDATE OF status,slot,group_id ON branding_app_bookings
 FOR EACH ROW EXECUTE FUNCTION check_app_period();

CREATE FUNCTION branding_claim_penalties(payment_dates jsonb)
RETURNS TABLE(installment_id uuid,settled date,days int,outdoor_penalty numeric,indoor_penalty numeric,app_penalty numeric)
LANGUAGE sql STABLE AS $$
 SELECT f.*,round(plan.app*rate.app*f.days/100) FROM installment_penalties(payment_dates) f
 JOIN branding_installments t ON t.id=f.installment_id JOIN branding_payment_plans plan USING(group_id)
 JOIN branding_penalty_rates rate ON rate.id=plan.rate_id
$$;
CREATE OR REPLACE VIEW monthly_recap AS
 WITH lines AS (
 SELECT c.*,CASE WHEN c.installment_id IS NULL THEN c.revenue_month ELSE coalesce(r.report_month,c.revenue_month) END recap_month,coalesce(i.amount,c.amount) revenue,
 i.report_id, i.snapshot saved
 FROM income_candidates c LEFT JOIN income_items i ON i.group_id=c.id AND
 ((c.installment_id IS NOT NULL AND i.installment_id=c.installment_id) OR
 (i.installment_id IS NULL AND c.installment_id IS NULL AND i.revenue_month=c.revenue_month))
 LEFT JOIN income_reports r ON r.id=i.report_id
 ), sums AS (
 SELECT recap_month,count(DISTINCT id)::int contracts,sum(revenue) revenue,
 (SELECT count(DISTINCT m->>'bus_id')::int FROM lines l CROSS JOIN LATERAL jsonb_array_elements(l.members) m WHERE l.recap_month=a.recap_month) buses,
 jsonb_agg(jsonb_build_object('key',key,'brand',brand_name,'company',company_name,'buses',buses,'revenue',revenue::text,
 'reference',reference_no,'ordinal',ordinal,'due',due_date,'principal',coalesce(saved->>'principal',amount::text),
 'outdoorPenalty',saved->>'outdoorPenalty','indoorPenalty',saved->>'indoorPenalty','appPenalty',saved->>'appPenalty','reportId',report_id)
 ORDER BY revenue DESC,key) groups FROM lines a GROUP BY recap_month
 )
 SELECT to_char(recap_month,'YYYY-MM') key,contracts,buses,groups,revenue::text,
 sum(revenue) OVER(ORDER BY recap_month)::text cumulative,
 sum(revenue) OVER(PARTITION BY extract(year FROM recap_month))::text year_total,
 dense_rank() OVER(ORDER BY revenue)::int revenue_rank FROM sums;
