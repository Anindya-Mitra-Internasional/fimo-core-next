ALTER TABLE staff ADD COLUMN job_title text, ADD COLUMN can_sign boolean NOT NULL DEFAULT true,
 ADD COLUMN signature_object uuid REFERENCES file_objects;
CREATE TABLE nota_counters(month date PRIMARY KEY, last_no integer NOT NULL CHECK(last_no BETWEEN 1 AND 999));

CREATE TABLE notas (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),number text NOT NULL UNIQUE,
 booking_id uuid REFERENCES booking_details ON DELETE RESTRICT, replaces uuid REFERENCES notas ON DELETE RESTRICT,
 body jsonb NOT NULL DEFAULT '{}',payment_terms jsonb NOT NULL DEFAULT '{"skema":"SEKALI"}',
 status text NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT','EDITED','FINAL')),
 created_by uuid NOT NULL REFERENCES staff,created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 updated_by uuid NOT NULL REFERENCES staff,
 signature_revision integer NOT NULL DEFAULT 0 CHECK(signature_revision>=0),
 signed_by uuid REFERENCES staff,signed_at timestamptz,signed_by_name text,signed_title text,
 signature_object uuid REFERENCES file_objects,signed_path text,
 final_at timestamptz,final_object uuid UNIQUE REFERENCES file_objects,final_snapshot jsonb,final_total numeric(22,2),
 CHECK((signed_by IS NULL AND signed_at IS NULL AND signed_by_name IS NULL AND signed_title IS NULL AND signature_object IS NULL AND signed_path IS NULL)
 OR (signed_by IS NOT NULL AND signed_at IS NOT NULL AND signed_by_name IS NOT NULL AND signature_object IS NOT NULL AND signed_path IS NOT NULL)),
 CHECK((status='FINAL' AND final_at IS NOT NULL AND final_object IS NOT NULL AND final_snapshot IS NOT NULL AND final_total IS NOT NULL)
 OR (status<>'FINAL' AND final_at IS NULL AND final_object IS NULL AND final_snapshot IS NULL AND final_total IS NULL))
);
CREATE FUNCTION nota_on_create() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE d date;seq integer;
BEGIN
 IF NEW.status<>'DRAFT' OR NEW.signed_by IS NOT NULL OR NEW.signature_revision<>0 THEN RAISE EXCEPTION 'Nota baru harus DRAFT.' USING ERRCODE='23514'; END IF;
 IF NEW.replaces IS NOT NULL AND NOT EXISTS(SELECT FROM notas WHERE id=NEW.replaces AND status='FINAL') THEN
   RAISE EXCEPTION 'Surat pengganti merujuk nota FINAL.' USING ERRCODE='23514';
 END IF;
 NEW.created_at:=statement_timestamp();d:=(NEW.created_at AT TIME ZONE 'Asia/Jakarta')::date;
 INSERT INTO nota_counters VALUES(date_trunc('month',d)::date,1)
 ON CONFLICT(month) DO UPDATE SET last_no=nota_counters.last_no+1 RETURNING last_no INTO seq;
 NEW.number:=to_char(d,'MM.DD.')||lpad(seq::text,3,'0')||'/AMI/U.6.10/NDN/'||to_char(d,'YYYY');
 RETURN NEW;
END $$;
CREATE TRIGGER nota_create BEFORE INSERT ON notas FOR EACH ROW EXECUTE FUNCTION nota_on_create();
CREATE FUNCTION nota_protect() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE signer record;
BEGIN
 IF OLD.status='FINAL' THEN RAISE EXCEPTION 'Nota FINAL terkunci.' USING ERRCODE='55000'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 IF (NEW.id,NEW.number,NEW.created_at,NEW.created_by,NEW.replaces)
 IS DISTINCT FROM (OLD.id,OLD.number,OLD.created_at,OLD.created_by,OLD.replaces) THEN RAISE EXCEPTION 'Identitas nota terkunci.' USING ERRCODE='23514'; END IF;
 IF NEW.signature_revision=OLD.signature_revision+1 AND NEW.signed_by IS NOT NULL THEN
   IF NEW.status='FINAL' THEN RAISE EXCEPTION 'TTD hanya sebelum FINAL.' USING ERRCODE='55000'; END IF;
   SELECT s.id,coalesce(nullif(s.display_name,''),s.username) display_name,coalesce(nullif(btrim(s.job_title),''),'Manajer Transportasi') job_title,
     s.signature_object,o.object_key FROM staff s JOIN file_objects o ON o.id=s.signature_object AND o.state='READY' AND o.mime='image/png' AND o.size<=1048576
     WHERE s.id=NEW.signed_by AND s.active AND s.can_sign FOR SHARE OF s,o INTO signer;
   IF NOT FOUND THEN RAISE EXCEPTION 'TTD PNG atau izin penandatangan tidak tersedia.' USING ERRCODE='42501'; END IF;
   NEW.signed_by_name:=signer.display_name;NEW.signed_title:=signer.job_title;NEW.signed_path:=signer.object_key;
   NEW.signature_object:=signer.signature_object;NEW.signed_at:=clock_timestamp();
 ELSIF (NEW.signature_revision,NEW.signed_by,NEW.signed_at,NEW.signed_by_name,NEW.signed_title,NEW.signed_path,NEW.signature_object)
 IS DISTINCT FROM (OLD.signature_revision,OLD.signed_by,OLD.signed_at,OLD.signed_by_name,OLD.signed_title,OLD.signed_path,OLD.signature_object)
 THEN RAISE EXCEPTION 'Snapshot TTD terkunci.' USING ERRCODE='23514'; END IF;
 IF NEW.status='FINAL' THEN
   IF NEW.final_snapshot IS DISTINCT FROM nota_values(NEW.booking_id) OR NEW.final_total IS DISTINCT FROM (NEW.final_snapshot->>'total')::numeric
    OR NOT EXISTS(SELECT FROM file_objects WHERE id=NEW.final_object AND state='READY' AND mime='application/pdf') THEN
    RAISE EXCEPTION 'Snapshot FINAL tidak sesuai booking atau objek PDF.' USING ERRCODE='23514';
   END IF;
   NEW.final_at:=clock_timestamp();
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER nota_protect BEFORE UPDATE OR DELETE ON notas FOR EACH ROW EXECUTE FUNCTION nota_protect();
CREATE FUNCTION nota_values(detail uuid) RETURNS jsonb LANGUAGE sql STABLE AS $$
 WITH members AS (
 SELECT d.id,d.bus_id,g.brand_name,g.company_name,g.reference_no,d.placement,
   g.start_date::text,g.end_date::text,booking_duration(g.start_date,g.end_date) duration,
   v.effective_snapshot pricing_snapshot,i.bus_no_polisi_snapshot,i.bus_fleet_no_snapshot,i.bus_hull_no_snapshot,
   i.bus_route_snapshot,i.bus_type_snapshot,i.bus_operator_snapshot,i.snapshot_at bus_snapshot_at
 FROM booking_details d JOIN booking_groups g ON g.id=d.group_id JOIN booking_values v ON v.id=d.id
 JOIN booking_bus_identity i ON i.booking_id=d.id
 WHERE d.group_id=(SELECT group_id FROM booking_details WHERE id=detail)
 ), sums AS (
 SELECT coalesce(jsonb_agg(to_jsonb(m) ORDER BY id),'[]'::jsonb) AS members,
 coalesce(sum((pricing_snapshot->>'basePrice')::numeric),0) base,
 coalesce(sum((pricing_snapshot->>'ppn')::numeric),0) ppn,
 coalesce(sum((pricing_snapshot->>'totalWithPpn')::numeric),0) total FROM members m
 )
 SELECT jsonb_build_object('members',members,'base',base::text,'ppn',ppn::text,'total',total::text,
 'rounded_total',round(total)::text,'ppn_percent',CASE WHEN base=0 THEN 11 ELSE round(100*ppn/base) END) FROM sums
$$;


CREATE TABLE nota_signatures (
  nota_id uuid NOT NULL,revision integer NOT NULL,signer_id uuid NOT NULL REFERENCES staff,
  signer_name text NOT NULL,title text NOT NULL,object_id uuid NOT NULL REFERENCES file_objects,
  path text NOT NULL,signed_at timestamptz NOT NULL,PRIMARY KEY(nota_id,revision)
);
CREATE FUNCTION nota_retain_signature() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO nota_signatures VALUES(NEW.id,NEW.signature_revision,NEW.signed_by,NEW.signed_by_name,NEW.signed_title,NEW.signature_object,NEW.signed_path,NEW.signed_at);
 RETURN NULL;
END $$;
CREATE TRIGGER nota_signature_history AFTER UPDATE ON notas FOR EACH ROW
 WHEN (NEW.signature_revision<>OLD.signature_revision) EXECUTE FUNCTION nota_retain_signature();
CREATE TRIGGER nota_signature_immutable BEFORE UPDATE OR DELETE ON nota_signatures FOR EACH ROW EXECUTE FUNCTION reject_history_change();
