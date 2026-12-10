ALTER TABLE booking_details DROP CONSTRAINT booking_details_placement_check;
ALTER TABLE booking_details ADD CHECK (placement IN ('FULL_BODY','SIDE_BODY','LEFT_BODY','RIGHT_BODY','BACK_BODY','HANDGRIP','SEAT_COVER','ACRYLIC_CENTER','ACRYLIC_DRIVER','CEILING_PANEL'));

CREATE FUNCTION booking_slots(code text) RETURNS text[] LANGUAGE sql IMMUTABLE STRICT AS $$
  SELECT CASE code WHEN 'FULL_BODY' THEN ARRAY['LEFT_BODY','RIGHT_BODY','BACK_BODY']
    WHEN 'SIDE_BODY' THEN ARRAY['LEFT_BODY','RIGHT_BODY'] ELSE ARRAY[code] END
$$;

CREATE OR REPLACE FUNCTION check_booking_period() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE period booking_groups%ROWTYPE;
BEGIN
  IF TG_OP='UPDATE' AND NEW.id<>OLD.id THEN
    RAISE EXCEPTION 'UUID booking tidak dapat diubah.' USING ERRCODE='23514';
  END IF;
  PERFORM lock_booking_buses(ARRAY[NEW.bus_id,CASE WHEN TG_OP='UPDATE' THEN OLD.bus_id END]);
  SELECT * INTO STRICT period FROM booking_groups WHERE id=NEW.group_id;
  IF NEW.status<>'SELESAI' AND period.end_date>=booking_today()
     AND EXISTS (SELECT FROM booking_details d JOIN booking_groups g ON g.id=d.group_id
       WHERE d.bus_id=NEW.bus_id AND d.id<>NEW.id AND d.status<>'SELESAI'
         AND g.end_date>=booking_today() AND g.start_date<=period.end_date AND g.end_date>=period.start_date
         AND booking_slots(d.placement) && booking_slots(NEW.placement)) THEN
    RAISE EXCEPTION 'Penempatan bus sudah terisi pada periode tersebut.' USING ERRCODE='23P01';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER booking_check_period ON booking_details;
CREATE TRIGGER booking_check_period BEFORE INSERT OR UPDATE OF id,bus_id,group_id,status,placement ON booking_details
  FOR EACH ROW EXECUTE FUNCTION check_booking_period();

CREATE FUNCTION booking_placement_label(code text) RETURNS text LANGUAGE sql IMMUTABLE STRICT AS $$
  SELECT CASE code
    WHEN 'FULL_BODY' THEN 'Full Body'
    WHEN 'SIDE_BODY' THEN 'Side Body'
    WHEN 'LEFT_BODY' THEN 'Left Body'
    WHEN 'RIGHT_BODY' THEN 'Right Body'
    WHEN 'BACK_BODY' THEN 'Back Body'
    WHEN 'HANDGRIP' THEN 'Handgrip'
    WHEN 'SEAT_COVER' THEN 'Cover Kursi'
    WHEN 'ACRYLIC_CENTER' THEN 'Akrilik Tengah'
    WHEN 'ACRYLIC_DRIVER' THEN 'Akrilik Belakang Pengemudi'
    WHEN 'CEILING_PANEL' THEN 'Ceiling Panel'
  END
$$;
CREATE OR REPLACE FUNCTION quote_booking_bus(master buses, version integer, placement text, duration integer)
RETURNS TABLE(snapshot jsonb, warning text) LANGUAGE plpgsql STABLE AS $$
DECLARE media text := nullif(btrim(master.media_bus),'');
BEGIN
  IF duration IS NULL THEN RAISE EXCEPTION 'Durasi minimal 26 hari.' USING ERRCODE='23514'; END IF;
  IF version IS NULL THEN RETURN QUERY SELECT NULL::jsonb,'Pricelist belum dikonfigurasi.'::text; RETURN; END IF;
  IF media IS NULL THEN
    SELECT CASE WHEN count(DISTINCT media_key)=1 THEN min(r.media) ELSE nullif(btrim(master.bus_type),'') END
      INTO media FROM pricing_rows r WHERE r.version=$2;
  END IF;
  snapshot:=pricing_quote(version,media,booking_placement_label(placement),duration);
  RETURN NEXT;
EXCEPTION WHEN invalid_parameter_value THEN
  snapshot:=NULL; warning:=SQLERRM; RETURN NEXT;
END $$;

CREATE OR REPLACE VIEW live_fleet_recap AS
SELECT b.hull_no AS "hullNo",b.route,b.no_polisi AS "noPolisi",b.bus_type AS "busType",
  g.id IS NOT NULL active,g.brand_name AS "brandName",g.start_date::text AS "startDate",g.end_date::text AS "endDate",g.reference_no AS "referenceNo",
  booking_placement_label(g.placement) AS "placementLabel"
FROM buses b LEFT JOIN LATERAL (SELECT g.*,d.placement FROM booking_details d JOIN booking_groups g ON g.id=d.group_id
 WHERE d.bus_id=b.id AND d.status<>'SELESAI' AND booking_today() BETWEEN g.start_date AND g.end_date ORDER BY g.start_date DESC,d.id LIMIT 1) g ON true;
