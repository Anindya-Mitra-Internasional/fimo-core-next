ALTER TABLE branding_app_prices DROP CONSTRAINT branding_app_prices_package_check,
  ADD CHECK(package IN ('HOME_SLIDE','POPUP','HOME_POPUP')),
  ALTER COLUMN gross DROP NOT NULL, ADD CHECK(gross IS NOT NULL OR package='POPUP');
INSERT INTO branding_app_prices(package,months,gross) SELECT 'POPUP',m,NULL FROM unnest(ARRAY[1,3,6,12]) m;

DROP TRIGGER guard_app_period ON branding_app_bookings;
ALTER TABLE branding_app_bookings DROP CONSTRAINT branding_app_bookings_pkey,
  ADD COLUMN id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  DROP COLUMN slot, ALTER COLUMN gross DROP NOT NULL;

CREATE OR REPLACE FUNCTION check_app_period() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE period booking_groups%ROWTYPE;
BEGIN
  IF NEW.status='SELESAI' THEN RETURN NEW; END IF;
  IF TG_OP='UPDATE' AND OLD.status<>'SELESAI' AND OLD.package=NEW.package AND OLD.group_id=NEW.group_id THEN RETURN NEW; END IF;
  -- Serialize competing reservations, including a bundle covering both areas.
  PERFORM pg_advisory_xact_lock(hashtext('fimo.app.areas'));
  SELECT * INTO STRICT period FROM booking_groups WHERE id=NEW.group_id;
  IF EXISTS(SELECT FROM branding_app_bookings a JOIN booking_groups g ON g.id=a.group_id
    WHERE a.id<>NEW.id AND (a.package=NEW.package OR 'HOME_POPUP' IN (NEW.package,a.package))
      AND a.status<>'SELESAI' AND g.end_date>=booking_today()
      AND g.end_date>=period.start_date AND g.start_date<=period.end_date) THEN
    RAISE EXCEPTION 'Area iklan App sudah terisi pada periode tersebut.' USING ERRCODE='23P01';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_app_period BEFORE INSERT OR UPDATE OF status,package,group_id ON branding_app_bookings
 FOR EACH ROW EXECUTE FUNCTION check_app_period();
