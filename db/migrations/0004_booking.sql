INSERT INTO permissions (code, module) VALUES
  ('branding.booking.view','branding'), ('branding.booking.manage','branding'),
  ('branding.booking.delete','branding'), ('branding.booking.add_bus','branding'),
  ('branding.total.override','branding');
INSERT INTO role_permissions SELECT 'superadmin',code FROM permissions
  WHERE code LIKE 'branding.booking.%' OR code='branding.total.override';

CREATE FUNCTION booking_duration(starts date, ends date) RETURNS integer
LANGUAGE sql IMMUTABLE STRICT AS $$
  SELECT CASE
    WHEN ends-starts+1 < 26 THEN NULL
    WHEN ends-starts+1 <= 34 THEN 1
    ELSE (extract(year FROM ends)::int-extract(year FROM starts)::int)*12
      + extract(month FROM ends)::int-extract(month FROM starts)::int+1 END
$$;
CREATE FUNCTION booking_today() RETURNS date LANGUAGE sql STABLE AS $$
  SELECT (statement_timestamp() AT TIME ZONE 'Asia/Jakarta')::date
$$;
CREATE TABLE booking_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_no text NOT NULL UNIQUE DEFAULT ('REF-' || to_char(booking_today(),'YYYYMM') || '-' || upper(left(gen_random_uuid()::text,8))),
  company_name text,
  brand_name text NOT NULL CHECK (btrim(brand_name)<>''),
  start_date date NOT NULL,
  end_date date NOT NULL,
  company_key text GENERATED ALWAYS AS (lower(btrim(coalesce(company_name,'')))) STORED,
  brand_key text GENERATED ALWAYS AS (lower(btrim(brand_name))) STORED,
  CHECK (booking_duration(start_date,end_date) IS NOT NULL),
  UNIQUE (company_key,brand_key,start_date,end_date)
);

CREATE TABLE booking_details (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES booking_groups,
  bus_id uuid NOT NULL REFERENCES buses,
  placement text NOT NULL CHECK (placement IN ('FULL_BODY','SIDE_BODY','BACK_BODY')),
  status text NOT NULL DEFAULT 'BOOKING' CHECK (status IN ('BOOKING','PROSES','BERJALAN','SELESAI')),
  booking_date date,
  notes text,
  created_by uuid NOT NULL REFERENCES staff,
  updated_by uuid NOT NULL REFERENCES staff,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX booking_details_bus ON booking_details(bus_id);
CREATE INDEX booking_details_group ON booking_details(group_id);
CREATE FUNCTION retain_group_attributes() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.id,NEW.reference_no,NEW.company_name,NEW.brand_name,NEW.start_date,NEW.end_date) IS DISTINCT FROM
     (OLD.id,OLD.reference_no,OLD.company_name,OLD.brand_name,OLD.start_date,OLD.end_date) THEN RAISE EXCEPTION 'Perubahan periode atau identitas grup harus memindahkan anggota ke grup tujuan.' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER booking_group_attributes BEFORE UPDATE ON booking_groups
  FOR EACH ROW EXECUTE FUNCTION retain_group_attributes();

CREATE FUNCTION lock_booking_buses(ids uuid[]) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM id FROM buses WHERE id=ANY(ids) ORDER BY id FOR UPDATE;
END $$;
CREATE FUNCTION booking_overlap(bus uuid, starts date, ends date, except_detail uuid DEFAULT NULL)
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT EXISTS (
    SELECT FROM booking_details d JOIN booking_groups g ON g.id=d.group_id
    WHERE d.bus_id=bus AND d.id IS DISTINCT FROM except_detail AND d.status <> 'SELESAI'
      AND g.end_date>=booking_today() AND g.start_date<=ends AND g.end_date>=starts
  )
$$;
CREATE FUNCTION check_booking_period() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE period booking_groups%ROWTYPE;
BEGIN
  IF TG_OP='UPDATE' AND NEW.id<>OLD.id THEN
    RAISE EXCEPTION 'UUID booking tidak dapat diubah.' USING ERRCODE='23514';
  END IF;
  PERFORM lock_booking_buses(ARRAY[NEW.bus_id,CASE WHEN TG_OP='UPDATE' THEN OLD.bus_id END]);
  SELECT * INTO STRICT period FROM booking_groups WHERE id=NEW.group_id;
  IF NEW.status<>'SELESAI' AND period.end_date>=booking_today()
     AND booking_overlap(NEW.bus_id,period.start_date,period.end_date,NEW.id) THEN
    RAISE EXCEPTION 'Bus sudah memiliki booking aktif pada periode tersebut.' USING ERRCODE='23P01';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER booking_check_period BEFORE INSERT OR UPDATE OF id,bus_id,group_id,status ON booking_details
  FOR EACH ROW EXECUTE FUNCTION check_booking_period();

ALTER TABLE booking_bus_identity ADD UNIQUE (booking_id,bus_id);
ALTER TABLE booking_details ADD FOREIGN KEY(id,bus_id) REFERENCES booking_bus_identity(booking_id,bus_id)
  DEFERRABLE INITIALLY DEFERRED;
CREATE FUNCTION snapshot_booking_member() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO booking_bus_identity(booking_id,bus_id) VALUES(NEW.id,NEW.bus_id)
    ON CONFLICT (booking_id) DO UPDATE SET bus_id=excluded.bus_id
    WHERE booking_bus_identity.bus_id<>excluded.bus_id;
  RETURN NULL;
END $$;
CREATE TRIGGER booking_member_identity AFTER INSERT OR UPDATE OF bus_id ON booking_details
  FOR EACH ROW EXECUTE FUNCTION snapshot_booking_member();

ALTER TABLE booking_details ADD COLUMN pricing_snapshot jsonb;
ALTER TABLE booking_details ADD COLUMN updated_at timestamptz NOT NULL DEFAULT clock_timestamp();
CREATE FUNCTION protect_booking_detail() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status='SELESAI' OR EXISTS(SELECT FROM booking_groups WHERE id=OLD.group_id AND end_date<booking_today()) THEN
    RAISE EXCEPTION 'Transaksi selesai di History hanya dapat dilihat.' USING ERRCODE='55000';
  END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  IF OLD.pricing_snapshot IS DISTINCT FROM NEW.pricing_snapshot OR OLD.created_by<>NEW.created_by
     OR OLD.created_at<>NEW.created_at THEN
    RAISE EXCEPTION 'Snapshot dan atribut pembuatan tidak dapat diubah.' USING ERRCODE='23514';
  END IF;
  NEW.updated_at:=clock_timestamp();
  RETURN NEW;
END $$;
CREATE TRIGGER booking_00_detail_frozen BEFORE UPDATE OR DELETE ON booking_details
  FOR EACH ROW EXECUTE FUNCTION protect_booking_detail();

-- A missing tariff is a business warning. Propagate every other database failure.
CREATE FUNCTION quote_booking_bus(master buses, version integer, placement text, duration integer)
RETURNS TABLE(snapshot jsonb, warning text) LANGUAGE plpgsql STABLE AS $$
DECLARE media text := nullif(btrim(master.media_bus),'');
BEGIN
  IF duration IS NULL THEN RAISE EXCEPTION 'Durasi minimal 26 hari.' USING ERRCODE='23514'; END IF;
  IF version IS NULL THEN RETURN QUERY SELECT NULL::jsonb,'Pricelist belum dikonfigurasi.'::text; RETURN; END IF;
  IF media IS NULL THEN
    SELECT CASE WHEN count(DISTINCT media_key)=1 THEN min(r.media) ELSE nullif(btrim(master.bus_type),'') END
      INTO media FROM pricing_rows r WHERE r.version=$2;
  END IF;
  snapshot:=pricing_quote(version,media,CASE placement WHEN 'FULL_BODY' THEN 'Full Body'
    WHEN 'SIDE_BODY' THEN 'Side Body' WHEN 'BACK_BODY' THEN 'Back Body' END,duration);
  RETURN NEXT;
EXCEPTION WHEN invalid_parameter_value THEN
  snapshot:=NULL; warning:=SQLERRM; RETURN NEXT;
END $$;

CREATE TABLE booking_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id uuid NOT NULL REFERENCES staff,
  group_id uuid NOT NULL REFERENCES booking_groups,
  detail_id uuid, action text NOT NULL, changes jsonb NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TRIGGER booking_audit_frozen BEFORE UPDATE OR DELETE ON booking_audit
  FOR EACH ROW EXECUTE FUNCTION reject_history_change();

CREATE TABLE booking_adjustments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES booking_groups,
  computed_total numeric(20,2) NOT NULL CHECK (computed_total>0),
  adjusted_total numeric(20,2) NOT NULL CHECK (adjusted_total>=0),
  ratio numeric(18,8) GENERATED ALWAYS AS (round(adjusted_total/computed_total,8)) STORED,
  reason text NOT NULL CHECK (btrim(reason)<>''),
  created_by uuid NOT NULL REFERENCES staff,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  is_active boolean NOT NULL DEFAULT true
);
CREATE UNIQUE INDEX booking_one_active_adjustment ON booking_adjustments(group_id) WHERE is_active;
CREATE FUNCTION protect_booking_adjustment() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='UPDATE' AND OLD.is_active AND NOT NEW.is_active
     AND (NEW.id,NEW.group_id,NEW.computed_total,NEW.adjusted_total,NEW.reason,NEW.created_by,NEW.created_at)
       IS NOT DISTINCT FROM (OLD.id,OLD.group_id,OLD.computed_total,OLD.adjusted_total,OLD.reason,OLD.created_by,OLD.created_at)
  THEN RETURN NEW; END IF;
  RAISE EXCEPTION 'Riwayat override tidak dapat diubah.' USING ERRCODE='23514';
END $$;
CREATE TRIGGER booking_adjustment_frozen BEFORE UPDATE OR DELETE ON booking_adjustments
  FOR EACH ROW EXECUTE FUNCTION protect_booking_adjustment();

CREATE VIEW booking_values AS
SELECT d.id, d.group_id, d.pricing_snapshot,
  CASE WHEN d.pricing_snapshot IS NOT NULL THEN d.pricing_snapshot || jsonb_build_object(
    'basePrice', round((d.pricing_snapshot->>'basePrice')::numeric * coalesce(a.ratio,1),2)::text,
    'totalWithPpn', round((d.pricing_snapshot->>'totalWithPpn')::numeric * coalesce(a.ratio,1),2)::text,
    'monthlyRevenue', round((d.pricing_snapshot->>'monthlyRevenue')::numeric * coalesce(a.ratio,1),2)::text,
    'ppn',round((d.pricing_snapshot->>'ppn')::numeric * coalesce(a.ratio,1),2)::text)
  END AS effective_snapshot
FROM booking_details d LEFT JOIN booking_adjustments a ON a.group_id=d.group_id AND a.is_active;
INSERT INTO permissions VALUES ('branding.documents.view','branding'),('branding.documents.manage','branding'),('branding.reports.view','branding');
INSERT INTO role_permissions SELECT 'superadmin',code FROM permissions WHERE code LIKE 'branding.documents.%' OR code='branding.reports.view';

INSERT INTO permissions VALUES ('branding.dashboard.view','branding');
INSERT INTO role_permissions VALUES ('superadmin','branding.dashboard.view');
