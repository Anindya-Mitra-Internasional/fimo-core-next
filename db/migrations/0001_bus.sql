CREATE TABLE permissions (
  code text PRIMARY KEY,
  module text NOT NULL
);
CREATE TABLE roles (code text PRIMARY KEY);
CREATE TABLE role_permissions (
  role text REFERENCES roles ON DELETE CASCADE,
  permission text REFERENCES permissions ON DELETE CASCADE,
  PRIMARY KEY (role, permission)
);
INSERT INTO roles VALUES ('superadmin');
INSERT INTO permissions VALUES ('branding.bus.view','branding'), ('branding.bus.manage','branding');
INSERT INTO role_permissions SELECT 'superadmin', code FROM permissions;

-- The API only consumes server-issued opaque sessions. The Bus module has no login issuer.
CREATE TABLE staff (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username text NOT NULL UNIQUE,
  display_name text NOT NULL,
  role text NOT NULL REFERENCES roles,
  active boolean NOT NULL DEFAULT true
);
CREATE TABLE staff_permission_limits (
  staff_id uuid REFERENCES staff ON DELETE CASCADE,
  permission text REFERENCES permissions ON DELETE CASCADE,
  PRIMARY KEY (staff_id, permission)
);
CREATE TABLE staff_sessions (
  digest text PRIMARY KEY,
  staff_id uuid NOT NULL REFERENCES staff ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE TABLE buses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  no_polisi text NOT NULL UNIQUE CHECK (no_polisi = upper(btrim(no_polisi)) AND length(no_polisi) BETWEEN 1 AND 32),
  fleet_no text, hull_no text, operator text, bus_type text, route text,
  media_bus text, color text, body_maker text
);
CREATE TABLE bus_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id uuid NOT NULL REFERENCES staff,
  bus_id uuid NOT NULL,
  action text NOT NULL CHECK (action IN ('create','update','delete')),
  changes jsonb NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
-- Durable references used by the photo, finding and booking writers in their transaction.
-- The audit UUID intentionally survives removal of a never-used master.
CREATE TABLE bus_usage (
  bus_id uuid NOT NULL REFERENCES buses ON DELETE RESTRICT,
  source text NOT NULL CHECK (length(btrim(source)) > 0),
  source_id uuid NOT NULL,
  PRIMARY KEY (bus_id,source,source_id)
);
CREATE FUNCTION reject_history_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'history is immutable' USING ERRCODE='23514';
END $$;
CREATE TRIGGER immutable_bus_usage BEFORE UPDATE OR DELETE ON bus_usage
FOR EACH ROW EXECUTE FUNCTION reject_history_change();
CREATE TRIGGER immutable_bus_audit BEFORE UPDATE OR DELETE ON bus_audit
FOR EACH ROW EXECUTE FUNCTION reject_history_change();

CREATE TABLE booking_bus_identity (
  booking_id uuid PRIMARY KEY,
  bus_id uuid NOT NULL REFERENCES buses ON DELETE RESTRICT,
  bus_no_polisi_snapshot text NOT NULL, bus_fleet_no_snapshot text,
  bus_hull_no_snapshot text, bus_route_snapshot text, bus_type_snapshot text,
  snapshot_at timestamptz NOT NULL
);
CREATE FUNCTION capture_booking_bus() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE master buses%ROWTYPE;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD.booking_id <> NEW.booking_id OR
      (NEW.bus_no_polisi_snapshot, NEW.bus_fleet_no_snapshot, NEW.bus_hull_no_snapshot,
       NEW.bus_route_snapshot, NEW.bus_type_snapshot, NEW.snapshot_at)
      IS DISTINCT FROM
      (OLD.bus_no_polisi_snapshot, OLD.bus_fleet_no_snapshot, OLD.bus_hull_no_snapshot,
       OLD.bus_route_snapshot, OLD.bus_type_snapshot, OLD.snapshot_at)
    THEN RAISE EXCEPTION 'booking identity is immutable' USING ERRCODE='23514'; END IF;
    IF OLD.bus_id = NEW.bus_id THEN RETURN NEW; END IF;
  END IF;
  SELECT * INTO master FROM buses WHERE id=NEW.bus_id FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown bus' USING ERRCODE='23503'; END IF;
  NEW.bus_no_polisi_snapshot := master.no_polisi;
  NEW.bus_fleet_no_snapshot := master.fleet_no;
  NEW.bus_hull_no_snapshot := master.hull_no;
  NEW.bus_route_snapshot := master.route;
  NEW.bus_type_snapshot := master.bus_type;
  NEW.snapshot_at := clock_timestamp();
  INSERT INTO bus_usage VALUES (master.id,'booking',NEW.booking_id) ON CONFLICT DO NOTHING;
  RETURN NEW;
END $$;
CREATE TRIGGER booking_identity_capture BEFORE INSERT OR UPDATE ON booking_bus_identity
FOR EACH ROW EXECUTE FUNCTION capture_booking_bus();
CREATE TRIGGER retain_booking_identity BEFORE DELETE ON booking_bus_identity
FOR EACH ROW EXECUTE FUNCTION reject_history_change();
