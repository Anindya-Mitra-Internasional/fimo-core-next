-- Existing snapshots have no proven historical operator. Leave them NULL.
ALTER TABLE booking_bus_identity ADD COLUMN bus_operator_snapshot text;

CREATE FUNCTION capture_booking_operator() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='UPDATE' THEN
    IF OLD.bus_operator_snapshot IS DISTINCT FROM NEW.bus_operator_snapshot THEN
      RAISE EXCEPTION 'booking operator snapshot is immutable' USING ERRCODE='23514';
    END IF;
    IF NEW.bus_id=OLD.bus_id THEN RETURN NEW; END IF;
  END IF;
  SELECT operator INTO NEW.bus_operator_snapshot FROM buses WHERE id=NEW.bus_id FOR SHARE;
  RETURN NEW;
END $$;

CREATE TRIGGER booking_operator_capture BEFORE INSERT OR UPDATE ON booking_bus_identity
FOR EACH ROW EXECUTE FUNCTION capture_booking_operator();
