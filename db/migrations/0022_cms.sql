INSERT INTO module_registry(code) VALUES ('cms');
INSERT INTO permissions(code,module) VALUES
 ('cms.view','cms'),('cms.edit','cms'),('cms.publish','cms'),('cms.transport.publish','cms');

CREATE TABLE cms_state (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 revision integer NOT NULL DEFAULT 0 CHECK(revision>=0)
);
INSERT INTO cms_state DEFAULT VALUES;

-- A single typed draft collection, partitioned so IDs and order survive a rollback.
CREATE TABLE cms_draft (
 kind text NOT NULL, id text NOT NULL, position integer NOT NULL CHECK(position>=0),
 body jsonb NOT NULL CHECK(jsonb_typeof(body)='object'),
 PRIMARY KEY(kind,id)
) PARTITION BY LIST(kind);
CREATE TABLE cms_content PARTITION OF cms_draft FOR VALUES IN ('news','page','setting');
CREATE TABLE cms_media PARTITION OF cms_draft FOR VALUES IN ('media');
CREATE TABLE cms_routes PARTITION OF cms_draft FOR VALUES IN ('route');
CREATE TABLE cms_stops PARTITION OF cms_draft FOR VALUES IN ('stop','trial');
CREATE TABLE cms_fares PARTITION OF cms_draft FOR VALUES IN ('fare','policy');
CREATE TABLE cms_assets (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 object_id uuid NOT NULL UNIQUE REFERENCES file_objects
);
CREATE TABLE cms_publications (
 version integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 revision integer NOT NULL UNIQUE,
 published_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 actor uuid NOT NULL REFERENCES staff,
 restored_from integer REFERENCES cms_publications,
 payload jsonb NOT NULL CHECK(jsonb_typeof(payload)='array')
);
CREATE TABLE cms_audit (
 seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, at timestamptz NOT NULL DEFAULT clock_timestamp(),
 actor uuid REFERENCES staff, action text NOT NULL, revision integer NOT NULL, changes jsonb NOT NULL
);
CREATE TRIGGER cms_audit_fixed BEFORE UPDATE OR DELETE ON cms_audit FOR EACH ROW EXECUTE FUNCTION reject_history_change();
CREATE TRIGGER cms_publications_fixed BEFORE UPDATE OR DELETE ON cms_publications FOR EACH ROW EXECUTE FUNCTION reject_history_change();
CREATE TRIGGER cms_assets_fixed BEFORE UPDATE OR DELETE ON cms_assets FOR EACH ROW EXECUTE FUNCTION reject_history_change();
CREATE TABLE cms_stats (
 day date NOT NULL, event text NOT NULL CHECK(event IN ('visit','feature_click','route_search')),
 feature text NOT NULL CHECK(feature IN ('home','routes','fares','cards','news','app','help','commercial','map')),
 hits bigint NOT NULL DEFAULT 1 CHECK(hits>0), PRIMARY KEY(day,event,feature)
);
