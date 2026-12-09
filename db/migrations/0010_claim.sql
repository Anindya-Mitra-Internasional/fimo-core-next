INSERT INTO permissions SELECT 'claim.' || p, 'claim' FROM unnest(ARRAY[
 'dashboard.view','claim.view','claim.create','claim.edit','claim.submit','claim.verify',
 'claim.approve','claim.delete','reports.view','master.view','master.manage']) p;
INSERT INTO role_permissions SELECT 'superadmin',code FROM permissions WHERE module='claim';

CREATE TABLE claim_vehicle_types (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code text NOT NULL UNIQUE, name text NOT NULL, description text, active boolean NOT NULL DEFAULT true
);
CREATE TABLE claim_regulation_versions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),code text NOT NULL UNIQUE,title text NOT NULL,legal_basis text,
 effective_date date NOT NULL DEFAULT booking_today(),active boolean NOT NULL DEFAULT true
);
CREATE TABLE claim_cost_categories (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),regulation_version_id uuid NOT NULL REFERENCES claim_regulation_versions,
 vehicle_type_id uuid NOT NULL REFERENCES claim_vehicle_types,code text NOT NULL,name text NOT NULL,description text,
 category_type text NOT NULL CHECK(category_type IN ('DIRECT_COST','INDIRECT_COST','SUPPORTING_COST','SUBTOTAL')),
 parent_id uuid,level integer NOT NULL DEFAULT 1 CHECK(level>0),sort_order integer NOT NULL DEFAULT 0,
 is_input boolean NOT NULL DEFAULT false,active boolean NOT NULL DEFAULT true,
 UNIQUE(id,regulation_version_id,vehicle_type_id), UNIQUE(regulation_version_id,vehicle_type_id,code),
 FOREIGN KEY(parent_id,regulation_version_id,vehicle_type_id) REFERENCES claim_cost_categories(id,regulation_version_id,vehicle_type_id),
 CHECK(parent_id IS DISTINCT FROM id),CHECK(NOT is_input OR category_type<>'SUBTOTAL')
);
CREATE TABLE claim_document_types (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),code text NOT NULL UNIQUE,name text NOT NULL,description text,default_sort_order int NOT NULL DEFAULT 1);
CREATE TABLE claim_document_requirements (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),cost_category_id uuid NOT NULL REFERENCES claim_cost_categories,
 document_type_id uuid NOT NULL REFERENCES claim_document_types,is_mandatory boolean NOT NULL DEFAULT true,
 allowed_mime_types text NOT NULL DEFAULT 'application/pdf', max_size_bytes integer NOT NULL DEFAULT 15728640 CHECK(max_size_bytes>0),
 UNIQUE(cost_category_id,document_type_id)
);
CREATE TABLE claim_letter_templates (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),code text NOT NULL UNIQUE,name text NOT NULL,header_title text NOT NULL,
 header_subtitle text, body_template text,signatory_name text,signatory_title text,is_default boolean NOT NULL DEFAULT false, active boolean NOT NULL DEFAULT true
);
CREATE UNIQUE INDEX claim_one_default ON claim_letter_templates(is_default) WHERE is_default AND active;

CREATE TABLE claims (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), claim_number text UNIQUE NOT NULL,
 vehicle_type_id uuid NOT NULL REFERENCES claim_vehicle_types,regulation_version_id uuid NOT NULL REFERENCES claim_regulation_versions,
 period_month integer NOT NULL CHECK(period_month BETWEEN 1 AND 12),period_year integer NOT NULL CHECK(period_year BETWEEN 2020 AND 9999),
 operator_name text NOT NULL CHECK(btrim(operator_name)<>''),pic_name text NOT NULL DEFAULT '-',pic_position text NOT NULL DEFAULT '-',notes text,
 profit_percentage numeric NOT NULL DEFAULT 7 CHECK(profit_percentage=7),
 status text NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT','IN_REVIEW','REVISION_REQUIRED','APPROVED','COMPLETED')),
 current_version int NOT NULL DEFAULT 1 CHECK(current_version>0),verified_at timestamptz,submission_date timestamptz,
 created_by uuid NOT NULL REFERENCES staff,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),archived_at timestamptz,archived_by uuid REFERENCES staff,
 CHECK ((archived_at IS NULL)=(archived_by IS NULL))
);
CREATE TABLE claim_items (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),claim_id uuid NOT NULL REFERENCES claims,cost_category_id uuid NOT NULL REFERENCES claim_cost_categories,
 category_level integer NOT NULL DEFAULT 1 CHECK(category_level>0),category_code text NOT NULL,category_name text NOT NULL,category_type text NOT NULL CHECK(category_type IN ('DIRECT_COST','INDIRECT_COST','SUPPORTING_COST')),
 nominal_base numeric(20,2) NOT NULL DEFAULT 0 CHECK(nominal_base>=0),tax_type text NOT NULL DEFAULT 'NONE' CHECK(tax_type IN ('NONE','PPN_11')),
 calculated_tax numeric GENERATED ALWAYS AS (CASE WHEN tax_type='PPN_11' THEN round(nominal_base*0.11,2) ELSE 0 END) STORED,
 calculated_total numeric GENERATED ALWAYS AS (nominal_base+CASE WHEN tax_type='PPN_11' THEN round(nominal_base*0.11,2) ELSE 0 END) STORED,
 verified_amount numeric(20,2) CHECK(verified_amount BETWEEN 0 AND calculated_total),notes text,
 UNIQUE(claim_id,cost_category_id),UNIQUE(id,claim_id)
);
CREATE TABLE claim_revenues (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), claim_id uuid NOT NULL REFERENCES claims,revenue_code text NOT NULL,revenue_name text NOT NULL,
 category text NOT NULL CHECK(category IN ('TICKET','BRANDING')), nominal numeric(20,2) NOT NULL CHECK(nominal>=0),
 verified_amount numeric(20,2) CHECK(verified_amount BETWEEN 0 AND nominal),notes text,
 source_key text UNIQUE, UNIQUE(claim_id,revenue_code)
);
CREATE TABLE claim_evidence (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),claim_id uuid NOT NULL REFERENCES claims,claim_item_id uuid NOT NULL,
 document_type_id uuid NOT NULL REFERENCES claim_document_types,object_id uuid NOT NULL REFERENCES file_objects,
 page_count integer NOT NULL CHECK(page_count>0),uploaded_by uuid NOT NULL REFERENCES staff,uploaded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(claim_item_id,claim_id) REFERENCES claim_items(id,claim_id),UNIQUE(claim_item_id,document_type_id)
);
CREATE TABLE claim_versions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),claim_id uuid NOT NULL REFERENCES claims,version_number int NOT NULL,
 stage text CHECK(stage IN ('SUBMITTED','APPROVED')) NOT NULL,snapshot_json jsonb NOT NULL,revision_reason text,
 created_by uuid NOT NULL REFERENCES staff,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),UNIQUE(claim_id,version_number,stage)
);
CREATE TRIGGER claim_version_immutable BEFORE UPDATE OR DELETE ON claim_versions FOR EACH ROW EXECUTE FUNCTION reject_history_change();

-- Annual visible serials stay unique even when staff enter older periods out of order.
-- Each monthly counter records its own allocations and its last issued annual serial.
CREATE TABLE claim_counters(prefix text NOT NULL,period date NOT NULL, allocations int NOT NULL, last_serial bigint NOT NULL, PRIMARY KEY(prefix,period));
CREATE FUNCTION claim_number_on_insert() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE v_prefix text;v_period date;serial bigint;
BEGIN
 SELECT 'CLM-'||upper(left(code,1))||'-'||NEW.period_year INTO STRICT v_prefix FROM claim_vehicle_types WHERE id=NEW.vehicle_type_id AND active FOR SHARE;
 PERFORM 1 FROM claim_regulation_versions WHERE id=NEW.regulation_version_id AND active FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Regulasi tidak aktif' USING ERRCODE='23514'; END IF;
 v_period:=make_date(NEW.period_year,NEW.period_month,1);
 PERFORM pg_advisory_xact_lock(hashtextextended(v_prefix,0));
 SELECT coalesce(max(c.last_serial),0)+1 INTO serial FROM claim_counters c WHERE c.prefix=v_prefix;
 INSERT INTO claim_counters VALUES(v_prefix,v_period,1,serial) ON CONFLICT ON CONSTRAINT claim_counters_pkey
 DO UPDATE SET allocations=claim_counters.allocations+1,last_serial=excluded.last_serial;
 NEW.claim_number:=v_prefix||'-'||lpad(serial::text,greatest(4,length(serial::text)), '0');
 RETURN NEW;
END $$;
CREATE TRIGGER claim_number BEFORE INSERT ON claims FOR EACH ROW EXECUTE FUNCTION claim_number_on_insert();
CREATE FUNCTION claim_state_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' OR OLD.archived_at IS NOT NULL OR OLD.status='COMPLETED' THEN RAISE EXCEPTION 'Riwayat klaim terkunci' USING ERRCODE='23514'; END IF;
 IF (NEW.id,NEW.claim_number,NEW.vehicle_type_id,NEW.regulation_version_id,NEW.period_month,NEW.period_year,NEW.created_by,NEW.created_at)
 IS DISTINCT FROM (OLD.id,OLD.claim_number,OLD.vehicle_type_id,OLD.regulation_version_id,OLD.period_month,OLD.period_year,OLD.created_by,OLD.created_at)
 THEN RAISE EXCEPTION 'Identitas klaim terkunci' USING ERRCODE='23514'; END IF;
 IF NEW.status<>OLD.status AND (OLD.status,NEW.status) NOT IN (('DRAFT','IN_REVIEW'),('REVISION_REQUIRED','IN_REVIEW'),('IN_REVIEW','REVISION_REQUIRED'),('IN_REVIEW','APPROVED'),('APPROVED','COMPLETED'))
 THEN RAISE EXCEPTION 'Transisi klaim tidak sah' USING ERRCODE='23514'; END IF;
 IF OLD.status='APPROVED' AND (NEW.status<>'COMPLETED' OR to_jsonb(NEW)-'status'<>to_jsonb(OLD)-'status')
 OR NEW.archived_at IS NOT NULL AND OLD.status NOT IN ('DRAFT','REVISION_REQUIRED')
 THEN RAISE EXCEPTION 'Klaim sudah dikunci' USING ERRCODE='23514'; END IF;
 IF NEW.status='APPROVED' AND (NEW.verified_at IS NULL OR EXISTS(SELECT FROM claim_items WHERE claim_id=NEW.id AND verified_amount IS NULL)
 OR EXISTS(SELECT FROM claim_revenues WHERE claim_id=NEW.id AND verified_amount IS NULL))
 THEN RAISE EXCEPTION 'Verifikasi setiap nilai terlebih dahulu' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER claim_freeze BEFORE UPDATE OR DELETE ON claims FOR EACH ROW EXECUTE FUNCTION claim_state_guard();
CREATE FUNCTION claim_child_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE parent claims;owner_id uuid;
BEGIN
 owner_id:=CASE WHEN TG_OP='DELETE' THEN OLD.claim_id ELSE NEW.claim_id END;
 SELECT * INTO STRICT parent FROM claims WHERE id=owner_id FOR UPDATE;
 IF TG_OP='UPDATE' AND NEW.claim_id<>OLD.claim_id THEN RAISE EXCEPTION 'Klaim induk terkunci' USING ERRCODE='23514'; END IF;
 IF parent.archived_at IS NOT NULL OR parent.status NOT IN ('DRAFT','REVISION_REQUIRED') THEN
   IF parent.archived_at IS NULL AND parent.status='IN_REVIEW' AND TG_OP='UPDATE' AND TG_TABLE_NAME IN ('claim_items','claim_revenues')
      AND (to_jsonb(NEW)-ARRAY['verified_amount','calculated_tax','calculated_total'])=(to_jsonb(OLD)-ARRAY['verified_amount','calculated_tax','calculated_total']) THEN RETURN NEW; END IF;
   RAISE EXCEPTION 'Rincian klaim terkunci' USING ERRCODE='23514';
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER claim_item_insert_guard AFTER INSERT ON claim_items FOR EACH ROW EXECUTE FUNCTION claim_child_guard();
CREATE TRIGGER claim_item_guard BEFORE UPDATE OR DELETE ON claim_items FOR EACH ROW EXECUTE FUNCTION claim_child_guard();
CREATE TRIGGER claim_revenue_insert_guard AFTER INSERT ON claim_revenues FOR EACH ROW EXECUTE FUNCTION claim_child_guard();
CREATE TRIGGER claim_revenue_guard BEFORE UPDATE OR DELETE ON claim_revenues FOR EACH ROW EXECUTE FUNCTION claim_child_guard();
CREATE TRIGGER claim_evidence_guard BEFORE INSERT OR UPDATE OR DELETE ON claim_evidence FOR EACH ROW EXECUTE FUNCTION claim_child_guard();

CREATE VIEW claim_calculations AS
SELECT c.id AS claim_id,mode.verified,
 direct AS total_direct_cost,indirect AS total_indirect_cost,support AS total_supporting_cost,
 direct+indirect AS total_base_cost,round((direct+indirect)*0.07,2) AS total_profit,
 op.cost AS total_operational_cost,ticket,branding,ticket+branding AS total_revenue,op.cost-ticket-branding AS calculated_subsidy
FROM claims c CROSS JOIN (VALUES(false),(true)) mode(verified)
CROSS JOIN LATERAL (SELECT coalesce(sum(val) FILTER(WHERE category_type='DIRECT_COST'),0) direct,
 coalesce(sum(val) FILTER(WHERE category_type='INDIRECT_COST'),0) indirect,coalesce(sum(val) FILTER(WHERE category_type='SUPPORTING_COST'),0) support
 FROM claim_items i CROSS JOIN LATERAL (SELECT CASE WHEN mode.verified THEN i.verified_amount ELSE i.calculated_total END val) n WHERE i.claim_id=c.id) costs
CROSS JOIN LATERAL (SELECT coalesce(sum(val) FILTER(WHERE category='TICKET'),0) ticket,coalesce(sum(val) FILTER(WHERE category='BRANDING'),0) branding
 FROM claim_revenues r CROSS JOIN LATERAL (SELECT CASE WHEN mode.verified THEN r.verified_amount ELSE r.nominal END val) n WHERE r.claim_id=c.id) revenues
CROSS JOIN LATERAL (SELECT direct+indirect+round((direct+indirect)*0.07,2)+support cost) op;

CREATE VIEW claim_listing AS
SELECT c.*,v.name vehicle_name,r.title regulation_title,a.total_direct_cost,a.total_indirect_cost,
 a.total_base_cost,a.total_profit,a.total_supporting_cost,a.total_operational_cost,a.total_revenue,a.calculated_subsidy,
 CASE WHEN c.verified_at IS NOT NULL THEN b.calculated_subsidy END calculated_verified_subsidy,
 CASE WHEN c.verified_at IS NOT NULL THEN b.total_operational_cost END total_verified_operational_cost,
 CASE WHEN c.verified_at IS NOT NULL THEN a.calculated_subsidy-b.calculated_subsidy END unpaid
FROM claims c JOIN claim_vehicle_types v ON v.id=c.vehicle_type_id JOIN claim_regulation_versions r ON r.id=c.regulation_version_id
JOIN claim_calculations a ON a.claim_id=c.id AND NOT a.verified
JOIN claim_calculations b ON b.claim_id=c.id AND b.verified;

-- Sum fines once per violation period, independently of the number of claims booked that month.
CREATE VIEW claim_monthly_recap AS
WITH claimed AS (
 SELECT make_date(period_year,period_month,1) period,count(*)::int claim_count,
 sum(total_operational_cost) operational,sum(calculated_subsidy) requested,
 coalesce(sum(calculated_verified_subsidy) FILTER(WHERE status IN ('APPROVED','COMPLETED')),0) disbursed
 FROM claim_listing WHERE archived_at IS NULL GROUP BY 1
), fines AS (
 SELECT date_trunc('month',(snapshot->>'occurred_date')::date)::date period,sum(amount) fines
 FROM spm_penalties WHERE monitoring_only GROUP BY 1
)
SELECT period,coalesce(claim_count,0) claim_count,coalesce(operational,0) operational,
 coalesce(requested,0) requested,coalesce(disbursed,0) disbursed,coalesce(fines.fines,0) fines,
 coalesce(disbursed,0)-coalesce(fines.fines,0) monitoring_net
FROM claimed FULL JOIN fines USING(period);

CREATE VIEW claim_branding_sources AS
SELECT group_id,revenue_month,amount,report_id FROM income_items
UNION ALL SELECT c.id,c.revenue_month,c.amount,NULL FROM income_candidates c WHERE NOT c.claimed;

CREATE TABLE claim_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,claim_id uuid REFERENCES claims,actor_id uuid NOT NULL REFERENCES staff,
 action text NOT NULL,detail jsonb NOT NULL DEFAULT '{}',created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TRIGGER claim_audit_frozen BEFORE UPDATE OR DELETE ON claim_audit FOR EACH ROW EXECUTE FUNCTION reject_history_change();
ALTER TABLE claims ADD COLUMN submitted_by uuid REFERENCES staff, ADD COLUMN verified_by uuid REFERENCES staff,
 ADD COLUMN approved_by uuid REFERENCES staff,
 ADD CONSTRAINT claim_reviewers_distinct CHECK(verified_by IS NULL OR submitted_by IS NOT NULL AND verified_by<>submitted_by),
 ADD CONSTRAINT claim_approvers_distinct CHECK(approved_by IS NULL OR verified_by IS NOT NULL AND approved_by<>verified_by),
 ADD CONSTRAINT claim_has_approver CHECK(status NOT IN ('APPROVED','COMPLETED') OR approved_by IS NOT NULL);
