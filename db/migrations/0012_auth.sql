CREATE EXTENSION IF NOT EXISTS pgcrypto;
ALTER TABLE staff ADD COLUMN password_hash text, ADD COLUMN must_change_password boolean NOT NULL DEFAULT false;
ALTER TABLE staff ADD COLUMN created_at timestamptz NOT NULL DEFAULT clock_timestamp();
CREATE UNIQUE INDEX staff_username_normalized ON staff(lower(username));
ALTER TABLE staff_sessions ADD COLUMN created_at timestamptz NOT NULL DEFAULT clock_timestamp();
CREATE TABLE login_attempts(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,username text NOT NULL,ip inet NOT NULL,occurred_at timestamptz NOT NULL DEFAULT clock_timestamp());
CREATE INDEX login_attempt_username ON login_attempts(username,occurred_at);
CREATE INDEX login_attempt_ip ON login_attempts(ip,occurred_at);
CREATE TABLE auth_audit(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,actor_id uuid,subject_id uuid,action text NOT NULL,occurred_at timestamptz NOT NULL DEFAULT clock_timestamp());
CREATE TRIGGER immutable_auth_audit BEFORE UPDATE OR DELETE ON auth_audit FOR EACH ROW EXECUTE FUNCTION reject_history_change();
INSERT INTO permissions VALUES('platform.users.view','platform'),('platform.users.manage','platform'),('platform.roles.manage','platform');
INSERT INTO role_permissions SELECT 'superadmin',code FROM permissions WHERE module='platform' ON CONFLICT DO NOTHING;
CREATE TABLE module_registry(code text PRIMARY KEY,enabled boolean NOT NULL DEFAULT true);
INSERT INTO module_registry(code) SELECT DISTINCT module FROM permissions;
ALTER TABLE permissions ADD CONSTRAINT permissions_module_fk FOREIGN KEY(module) REFERENCES module_registry(code);
CREATE FUNCTION limit_staff_sessions() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM id FROM staff WHERE id=NEW.staff_id FOR UPDATE;
 NEW.expires_at:=least(NEW.expires_at,clock_timestamp()+interval '20 hours');
 DELETE FROM staff_sessions WHERE staff_id=NEW.staff_id AND expires_at<=clock_timestamp();
 DELETE FROM staff_sessions WHERE digest IN (SELECT digest FROM staff_sessions WHERE staff_id=NEW.staff_id ORDER BY created_at DESC,digest OFFSET 8);
 RETURN NEW;
END $$;
CREATE TRIGGER session_limit BEFORE INSERT ON staff_sessions FOR EACH ROW EXECUTE FUNCTION limit_staff_sessions();
CREATE FUNCTION lock_staff_access() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(hashtext('fimo.superadmin'));
 RETURN NULL;
END $$;
CREATE TRIGGER staff_access_lock BEFORE UPDATE OR DELETE ON staff FOR EACH STATEMENT EXECUTE FUNCTION lock_staff_access();
CREATE FUNCTION protect_staff_access() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.active AND OLD.role='superadmin' AND (NOT NEW.active OR NEW.role<>'superadmin') AND NOT EXISTS(SELECT FROM staff WHERE id<>OLD.id AND active AND role='superadmin') THEN
 RAISE EXCEPTION 'Superadmin aktif terakhir harus dipertahankan' USING ERRCODE='23514'; END IF;
 IF NOT NEW.active OR NEW.password_hash IS DISTINCT FROM OLD.password_hash THEN DELETE FROM staff_sessions WHERE staff_id=OLD.id; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER staff_access_guard BEFORE UPDATE ON staff FOR EACH ROW EXECUTE FUNCTION protect_staff_access();
CREATE FUNCTION protect_staff_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.active AND OLD.role='superadmin' AND NOT EXISTS(SELECT FROM staff WHERE id<>OLD.id AND active AND role='superadmin') THEN
 RAISE EXCEPTION 'Superadmin aktif terakhir harus dipertahankan' USING ERRCODE='23514'; END IF;
 RETURN OLD;
END $$;
CREATE TRIGGER staff_delete_guard BEFORE DELETE ON staff FOR EACH ROW EXECUTE FUNCTION protect_staff_delete();
