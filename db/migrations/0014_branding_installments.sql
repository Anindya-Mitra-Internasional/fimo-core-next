CREATE TABLE branding_penalty_rates (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  effective_from date NOT NULL,
  outdoor numeric(6,3) NOT NULL CHECK(outdoor BETWEEN 0 AND 100),
  indoor numeric(6,3) NOT NULL CHECK(indoor BETWEEN 0 AND 100),
  created_by uuid REFERENCES staff,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
INSERT INTO branding_penalty_rates(effective_from,outdoor,indoor) VALUES ('0001-01-01',1,0.5);
CREATE TRIGGER freeze_penalty_rates BEFORE UPDATE OR DELETE ON branding_penalty_rates
 FOR EACH ROW EXECUTE FUNCTION reject_history_change();

CREATE TABLE branding_payment_plans (
  group_id uuid PRIMARY KEY REFERENCES booking_groups,
  rate_id bigint NOT NULL REFERENCES branding_penalty_rates,
  allocations jsonb NOT NULL,
  outdoor numeric(20,0) NOT NULL CHECK(outdoor>=0),
  indoor numeric(20,0) NOT NULL CHECK(indoor>=0),
  CHECK(indoor+outdoor>0)
);
CREATE TABLE branding_installments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES branding_payment_plans,
  ordinal integer NOT NULL CHECK(ordinal>0),
  due_date date NOT NULL,
  principal numeric(20,0) NOT NULL CHECK(principal>0),
  UNIQUE(group_id,ordinal), UNIQUE(group_id,id)
);
ALTER TABLE income_items DROP CONSTRAINT income_items_pkey;
ALTER TABLE income_items ADD COLUMN installment_id uuid,
 ADD FOREIGN KEY(group_id,installment_id) REFERENCES branding_installments(group_id,id);
CREATE UNIQUE INDEX income_legacy_once ON income_items(group_id,revenue_month) WHERE installment_id IS NULL;
CREATE UNIQUE INDEX income_installment_once ON income_items(installment_id) WHERE installment_id IS NOT NULL;

ALTER VIEW income_candidates RENAME TO legacy_income_candidates;
CREATE VIEW income_candidates AS
 SELECT l.*,NULL::uuid installment_id,NULL::int ordinal,NULL::date due_date
 FROM legacy_income_candidates l WHERE NOT EXISTS (SELECT FROM branding_payment_plans p WHERE p.group_id=l.id)
 UNION ALL
 SELECT g.id,g.reference_no,g.brand_name,g.company_name,g.brand_key,g.company_key,
 date_trunc('month',t.due_date)::date, 'PKS', (SELECT count(DISTINCT e->>'bus_id')::int FROM jsonb_array_elements(p.allocations) e),
 t.principal,p.allocations,g.id::text||'::'||t.id::text,
 EXISTS(SELECT FROM income_items i WHERE i.installment_id=t.id),t.id,t.ordinal,t.due_date
 FROM branding_installments t JOIN branding_payment_plans p USING(group_id) JOIN booking_groups g ON g.id=t.group_id;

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
 'outdoorPenalty',saved->>'outdoorPenalty','indoorPenalty',saved->>'indoorPenalty','reportId',report_id)
 ORDER BY revenue DESC,key) groups FROM lines a GROUP BY recap_month
 )
 SELECT to_char(recap_month,'YYYY-MM') key,contracts,buses,groups,revenue::text,
 sum(revenue) OVER(ORDER BY recap_month)::text cumulative,
 sum(revenue) OVER(PARTITION BY extract(year FROM recap_month))::text year_total,
 dense_rank() OVER(ORDER BY revenue)::int revenue_rank FROM sums;

CREATE OR REPLACE VIEW claim_branding_sources AS
 SELECT i.group_id, CASE WHEN i.installment_id IS NULL THEN i.revenue_month ELSE r.report_month END AS revenue_month,
 i.amount,i.report_id,i.installment_id FROM income_items i JOIN income_reports r ON r.id=i.report_id
 UNION ALL SELECT c.id,c.revenue_month,c.amount,NULL,c.installment_id FROM income_candidates c WHERE NOT c.claimed;

-- Allocate each overdue calendar day once within the reference. Previously
-- finalized periods take precedence, then the earliest installment in this PDF.
CREATE FUNCTION installment_penalties(payment_dates jsonb)
RETURNS TABLE(installment_id uuid,settled date,days int,outdoor_penalty numeric,indoor_penalty numeric)
LANGUAGE sql STABLE AS $$
 WITH selected AS (
   SELECT t.*,e.value::date settled,
     daterange(t.due_date+1,greatest(t.due_date,e.value::date)+1,'[)') late
   FROM jsonb_each_text(payment_dates) e
   JOIN branding_installments t ON t.group_id::text||'::'||t.id::text=e.key
 ), intervals AS (
   SELECT s.*,datemultirange(late)
     - coalesce((SELECT range_agg(daterange(t.due_date+1,
         greatest(t.due_date,(i.snapshot->>'settled')::date)+1,'[)'))
       FROM income_items i JOIN branding_installments t ON t.id=i.installment_id
       WHERE i.group_id=s.group_id),'{}'::datemultirange)
     - coalesce(range_agg(late) OVER(PARTITION BY group_id ORDER BY due_date,ordinal
         ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING),'{}'::datemultirange) billable
   FROM selected s
 ), charged AS (
   SELECT i.*,coalesce((SELECT sum(upper(span)-lower(span)) FROM unnest(billable) span),0)::int days
   FROM intervals i
 )
 SELECT c.id,c.settled,c.days,round(p.outdoor*r.outdoor*c.days/100),round(p.indoor*r.indoor*c.days/100)
 FROM charged c JOIN branding_payment_plans p USING(group_id) JOIN branding_penalty_rates r ON r.id=p.rate_id
$$;
