CREATE TABLE income_reports(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),report_month date NOT NULL CHECK(extract(day FROM report_month)=1),
  title text NOT NULL,total numeric(20,2) NOT NULL,object_id uuid NOT NULL UNIQUE REFERENCES file_objects,
  created_by uuid NOT NULL REFERENCES staff,created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE income_items(
  report_id uuid NOT NULL REFERENCES income_reports,group_id uuid NOT NULL REFERENCES booking_groups,revenue_month date NOT NULL,
  amount numeric(20,2) NOT NULL CHECK(amount>0), snapshot jsonb NOT NULL,
  PRIMARY KEY(group_id,revenue_month)
);
CREATE TRIGGER income_reports_frozen BEFORE UPDATE OR DELETE ON income_reports FOR EACH ROW EXECUTE FUNCTION reject_history_change();
CREATE TRIGGER income_items_frozen BEFORE UPDATE OR DELETE ON income_items FOR EACH ROW EXECUTE FUNCTION reject_history_change();
CREATE VIEW income_candidates AS
WITH grouped AS (
 SELECT g.id,g.reference_no,g.brand_name,g.company_name,g.brand_key,g.company_key,
   m::date AS revenue_month,string_agg(DISTINCT CASE WHEN g.end_date<booking_today() THEN 'SELESAI' ELSE d.status END,', ' ORDER BY CASE WHEN g.end_date<booking_today() THEN 'SELESAI' ELSE d.status END) AS status,
   count(DISTINCT d.bus_id)::int AS buses,sum((v.effective_snapshot->>'monthlyRevenue')::numeric) AS amount,
   jsonb_agg(jsonb_build_object('booking_id',d.id,'bus_id',d.bus_id,'plate',i.bus_no_polisi_snapshot,'fleet',i.bus_fleet_no_snapshot,
    'hull',i.bus_hull_no_snapshot,'route',i.bus_route_snapshot,'type',i.bus_type_snapshot,'operator',i.bus_operator_snapshot,
    'snapshot_at',i.snapshot_at,'pricing',v.effective_snapshot) ORDER BY d.id) AS members
 FROM booking_groups g JOIN booking_details d ON d.group_id=g.id JOIN booking_values v ON v.id=d.id JOIN booking_bus_identity i ON i.booking_id=d.id
 CROSS JOIN LATERAL generate_series(date_trunc('month',g.start_date::timestamp),date_trunc('month',g.end_date::timestamp),interval '1 month') m
 WHERE (v.effective_snapshot->>'monthlyRevenue')::numeric>0 GROUP BY g.id,m
)
SELECT grouped.*,id::text||'::'||to_char(revenue_month,'YYYY-MM') AS key,
 EXISTS(SELECT FROM income_items saved WHERE saved.group_id=grouped.id AND saved.revenue_month=grouped.revenue_month) AS claimed
FROM grouped;
CREATE VIEW monthly_recap AS
WITH amounts AS (
 SELECT revenue_month,count(*)::int contracts,sum(amount) revenue,
  (SELECT count(DISTINCT m->>'bus_id')::int FROM income_candidates ic CROSS JOIN LATERAL jsonb_array_elements(ic.members) m WHERE ic.revenue_month=c.revenue_month) AS buses,
  jsonb_agg(jsonb_build_object('brand',brand_name,'company',company_name,'buses',buses,'revenue',amount::text) ORDER BY amount DESC,id) AS groups
 FROM income_candidates c GROUP BY revenue_month)
SELECT to_char(revenue_month,'YYYY-MM') key,contracts,buses,groups,revenue::text,
  sum(revenue) OVER(ORDER BY revenue_month)::text cumulative,
  sum(revenue) OVER(PARTITION BY extract(year FROM revenue_month))::text AS year_total,
  dense_rank() OVER(ORDER BY revenue)::int AS revenue_rank FROM amounts;

CREATE VIEW live_fleet_recap AS
SELECT b.hull_no AS "hullNo",b.route,b.no_polisi AS "noPolisi",b.bus_type AS "busType",
  g.id IS NOT NULL active,g.brand_name AS "brandName",g.start_date::text AS "startDate",g.end_date::text AS "endDate",g.reference_no AS "referenceNo",
  CASE g.placement WHEN 'FULL_BODY' THEN 'Full Body' WHEN 'SIDE_BODY' THEN 'Side Body' WHEN 'BACK_BODY' THEN 'Back Body' END AS "placementLabel"
FROM buses b LEFT JOIN LATERAL (SELECT g.*,d.placement FROM booking_details d JOIN booking_groups g ON g.id=d.group_id
 WHERE d.bus_id=b.id AND d.status<>'SELESAI' AND booking_today() BETWEEN g.start_date AND g.end_date ORDER BY g.start_date DESC,d.id LIMIT 1) g ON true;
