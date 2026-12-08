INSERT INTO permissions VALUES ('branding.pricing.view', 'branding'), ('branding.pricing.manage', 'branding');
INSERT INTO role_permissions SELECT 'superadmin', code FROM permissions WHERE code LIKE 'branding.pricing.%';

CREATE TABLE pricing_versions (
  version integer PRIMARY KEY CHECK (version > 0),
  ppn_enabled boolean NOT NULL,
  ppn_percent numeric(5,2) NOT NULL DEFAULT 11 CHECK (ppn_percent = 11),
  published_by uuid NOT NULL REFERENCES staff,
  published_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE pricing_rows (
  version integer NOT NULL REFERENCES pricing_versions DEFERRABLE INITIALLY DEFERRED,
  media text NOT NULL CHECK (media = btrim(media) AND length(media) BETWEEN 1 AND 128),
  placement text NOT NULL CHECK (placement = btrim(placement) AND length(placement) BETWEEN 1 AND 128),
  media_key text GENERATED ALWAYS AS (lower(media)) STORED,
  placement_key text GENERATED ALWAYS AS (lower(placement)) STORED,
  row_order bigint NOT NULL DEFAULT 1,
  months integer NOT NULL CHECK (months > 0),
  price numeric(20,2) NOT NULL CHECK (price >= 0 AND price <> 'NaN'),
  PRIMARY KEY (version, media_key, placement_key, months)
);

CREATE TRIGGER pricing_version_frozen BEFORE UPDATE OR DELETE ON pricing_versions
FOR EACH ROW EXECUTE FUNCTION reject_history_change();
CREATE TRIGGER pricing_row_frozen BEFORE UPDATE OR DELETE ON pricing_rows
FOR EACH ROW EXECUTE FUNCTION reject_history_change();

-- Publish the version header last in the same transaction as its complete matrix.
CREATE FUNCTION prevent_late_pricing_row() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('fimo.publish-pricing'));
  IF EXISTS (SELECT FROM pricing_versions WHERE version=NEW.version) THEN
    RAISE EXCEPTION 'Published prices are immutable' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER pricing_rows_closed BEFORE INSERT ON pricing_rows
FOR EACH ROW EXECUTE FUNCTION prevent_late_pricing_row();

CREATE TABLE pricing_publish_audit (
  version integer PRIMARY KEY REFERENCES pricing_versions,
  actor_id uuid NOT NULL REFERENCES staff,
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TRIGGER pricing_audit_frozen BEFORE UPDATE OR DELETE ON pricing_publish_audit
FOR EACH ROW EXECUTE FUNCTION reject_history_change();

CREATE FUNCTION pricing_quote(request_version integer, request_media text, request_space text, duration integer)
RETURNS jsonb LANGUAGE plpgsql STABLE AS $$
DECLARE
  config pricing_versions%ROWTYPE;
  media_name text := nullif(btrim(request_media), '');
  space_name text := btrim(request_space);
  parts text[];
  part text;
  amount numeric;
  monthly numeric;
  base numeric := 0;
  tax numeric;
  used_monthly boolean := false;
BEGIN
  SELECT * INTO config FROM pricing_versions WHERE version=request_version;
  IF NOT FOUND THEN RAISE EXCEPTION 'Versi pricelist tidak ditemukan.' USING ERRCODE='P0002'; END IF;
  IF duration IS NULL OR duration < 1 THEN RAISE EXCEPTION 'Durasi harus positif.' USING ERRCODE='22023'; END IF;
  IF media_name IS NULL THEN
    SELECT min(media) INTO media_name FROM pricing_rows WHERE version=request_version HAVING count(DISTINCT media_key)=1;
  END IF;
  IF NOT EXISTS (SELECT FROM pricing_rows WHERE version=request_version AND media_key=lower(media_name)) THEN
    RAISE EXCEPTION 'Media bus tidak dapat ditentukan pada pricelist ini.' USING ERRCODE='22023';
  END IF;
  IF EXISTS (SELECT FROM pricing_rows WHERE version=request_version AND media_key=lower(media_name) AND placement_key=lower(space_name)) THEN
    parts:=ARRAY[lower(space_name)];
  ELSIF lower(space_name)='side body' THEN parts:=ARRAY['left body','right body'];
  ELSIF lower(space_name)='back body' THEN parts:=ARRAY['full back body'];
  ELSE RAISE EXCEPTION 'Space iklan tidak ditemukan.' USING ERRCODE='22023';
  END IF;
  FOREACH part IN ARRAY parts LOOP
    SELECT max(price) FILTER (WHERE months=duration), max(price) FILTER (WHERE months=1)
      INTO amount,monthly FROM pricing_rows
      WHERE version=request_version AND media_key=lower(media_name) AND placement_key=part;
    IF amount IS NULL THEN
      IF monthly IS NULL THEN RAISE EXCEPTION 'Tier harga tidak tersedia: %',part USING ERRCODE='22023'; END IF;
      amount:=monthly*duration;
      used_monthly:=true;
    END IF;
    base:=base+amount;
  END LOOP;
  tax:=CASE WHEN config.ppn_enabled THEN round(base*config.ppn_percent/100) ELSE 0 END;
  RETURN jsonb_build_object('pricingVersion',request_version,'mediaBus',media_name,'space',space_name,
    'duration',duration,'basePrice',base::text,'ppn',tax::text,'totalWithPpn',(base+tax)::text,
    'monthlyRevenue',round(base/duration)::text,'pricingNote',CASE WHEN used_monthly THEN format('Dihitung %s × harga 1 bulan.',duration) ELSE '' END);
END $$;
