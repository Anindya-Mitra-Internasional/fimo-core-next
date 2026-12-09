CREATE TABLE notifications(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),dedupe_key text NOT NULL UNIQUE,event_type text NOT NULL,module_code text NOT NULL,
 severity text NOT NULL,title text NOT NULL,description text NOT NULL,entity_id uuid NOT NULL,href text NOT NULL,
 occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),expires_at timestamptz,retired boolean NOT NULL DEFAULT false
);
CREATE TABLE notification_user_state(
 notification_id uuid NOT NULL REFERENCES notifications,user_id uuid NOT NULL REFERENCES staff,
 read_at timestamptz,dismissed_at timestamptz,ignored_at timestamptz,PRIMARY KEY(notification_id,user_id)
);
CREATE VIEW expiration_reminders AS SELECT g.id,g.reference_no,coalesce(g.company_name,g.brand_name) company,
 g.end_date,count(*)::int buses,g.end_date-booking_today() days,
 'branding.expiration:'||CASE WHEN g.end_date-booking_today()<=7 THEN 'h7:' ELSE 'h30:' END||g.reference_no||':'||g.end_date::text AS dedupe_key
 FROM booking_groups g JOIN booking_details d ON d.group_id=g.id WHERE d.status<>'SELESAI'
 AND g.end_date BETWEEN booking_today() AND booking_today()+30 GROUP BY g.id;
CREATE TABLE expiration_letters(
 group_id uuid REFERENCES booking_groups,end_date date NOT NULL,object_id uuid NOT NULL UNIQUE REFERENCES file_objects,
 actor_id uuid NOT NULL REFERENCES staff,snapshot jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(group_id,end_date)
);
CREATE TRIGGER expiration_letters_frozen BEFORE UPDATE OR DELETE ON expiration_letters FOR EACH ROW EXECUTE FUNCTION reject_history_change();
