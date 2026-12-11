INSERT INTO roles(code) VALUES ('custom') ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role,permission) VALUES ('custom','platform.home.view') ON CONFLICT DO NOTHING;

INSERT INTO role_permissions(role,permission)
SELECT 'superadmin',code FROM permissions ON CONFLICT DO NOTHING;

CREATE FUNCTION grant_new_superadmin_permission() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO role_permissions(role,permission) VALUES ('superadmin',NEW.code) ON CONFLICT DO NOTHING;
  RETURN NEW;
END $$;
CREATE TRIGGER permission_superadmin_default AFTER INSERT ON permissions
FOR EACH ROW EXECUTE FUNCTION grant_new_superadmin_permission();

CREATE TABLE module_state_history (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  module text NOT NULL, enabled boolean NOT NULL, previous_enabled boolean NOT NULL,
  staff_id uuid, db_actor text NOT NULL, changed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE FUNCTION record_module_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO module_state_history(module,enabled,previous_enabled,staff_id,db_actor)
  VALUES (NEW.code,NEW.enabled,OLD.enabled,nullif(current_setting('fimo.module_actor',true),'')::uuid,session_user);
  RETURN NEW;
END $$;
CREATE TRIGGER module_change AFTER UPDATE OF enabled ON module_registry
FOR EACH ROW WHEN (NEW.enabled IS DISTINCT FROM OLD.enabled) EXECUTE FUNCTION record_module_change();
CREATE TRIGGER module_history_immutable BEFORE UPDATE OR DELETE ON module_state_history
FOR EACH ROW EXECUTE FUNCTION reject_history_change();
