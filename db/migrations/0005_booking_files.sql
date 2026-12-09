CREATE TABLE file_objects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  object_key text NOT NULL UNIQUE, version_id text, checksum text NOT NULL CHECK(length(checksum)=64),
  size integer NOT NULL CHECK(size>0), mime text NOT NULL, file_name text NOT NULL,
  state text NOT NULL DEFAULT 'PENDING' CHECK(state IN ('PENDING','ABANDONED','READY')),
  created_by uuid NOT NULL REFERENCES staff, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CHECK ((state='READY')=(version_id IS NOT NULL))
);
CREATE FUNCTION protect_ready_object() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.state='READY' THEN RAISE EXCEPTION 'File final tidak dapat diubah.' USING ERRCODE='23514'; END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER file_objects_frozen BEFORE UPDATE OR DELETE ON file_objects FOR EACH ROW EXECUTE FUNCTION protect_ready_object();
CREATE TABLE branding_clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), brand_name text NOT NULL CHECK(btrim(brand_name)<>''),company_name text,
  brand_key text GENERATED ALWAYS AS (lower(btrim(brand_name))) STORED,
  company_key text GENERATED ALWAYS AS (lower(btrim(coalesce(company_name,'')))) STORED,
  UNIQUE(brand_key,company_key)
);
CREATE TABLE admin_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),record_id uuid NOT NULL REFERENCES branding_clients,
  doc_type text NOT NULL CHECK(doc_type IN ('PKS','ADDENDUM','INVOICE','BUKTI_TRANSFER','KWITANSI','FAKTUR_PAJAK','MOCKUP','LAINNYA')),
  object_id uuid NOT NULL UNIQUE REFERENCES file_objects, current boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE UNIQUE INDEX current_admin_document ON admin_documents(record_id,doc_type) WHERE current;
CREATE TABLE bus_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),bus_id uuid NOT NULL REFERENCES buses,
  booking_id uuid REFERENCES booking_details,object_id uuid NOT NULL UNIQUE REFERENCES file_objects
);
CREATE TABLE file_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,actor_id uuid NOT NULL REFERENCES staff,
  action text NOT NULL,entity_id uuid NOT NULL,occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TRIGGER file_audit_frozen BEFORE UPDATE OR DELETE ON file_audit FOR EACH ROW EXECUTE FUNCTION reject_history_change();
