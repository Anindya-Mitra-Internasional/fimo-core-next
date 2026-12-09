INSERT INTO permissions(code,module) VALUES
 ('platform.home.view','platform'),('platform.dashboard.view','platform'),('platform.notifications.view','platform'),
 ('platform.search.view','platform'),('photo_stamp.view','photo_stamp'),('agent.use','agent'),
 ('workspace.applications','workspace'),('workspace.drive','workspace');
INSERT INTO permissions SELECT 'workspace.app.'||s,'workspace' FROM unnest(ARRAY['ticketing','gps','fms','cctv','easygo','mail','erp','cekat']) s;
INSERT INTO permissions SELECT 'workspace.drive.'||s,'workspace' FROM unnest(ARRAY['peta-transum','template-pengalihan','berkas-branding','data-bus']) s;
INSERT INTO role_permissions SELECT 'superadmin',code FROM permissions WHERE module IN ('platform','photo_stamp','agent','workspace') ON CONFLICT DO NOTHING;
CREATE VIEW agent_branding_fleet AS SELECT no_polisi,fleet_no,hull_no,route,bus_type,operator FROM buses;
CREATE VIEW agent_branding_bookings AS SELECT g.reference_no,g.brand_name,g.company_name,i.bus_no_polisi_snapshot AS plate,
 g.start_date,g.end_date,CASE WHEN g.end_date<booking_today() THEN 'SELESAI' ELSE d.status END status
 FROM booking_details d JOIN booking_groups g ON g.id=d.group_id JOIN booking_bus_identity i ON i.booking_id=d.id;
CREATE VIEW agent_branding_revenue_monthly AS SELECT key AS period,contracts,buses,revenue FROM monthly_recap;
CREATE VIEW agent_branding_nota_dinas AS SELECT number,status,created_at,signed_at FROM notas;
CREATE VIEW agent_claim_summary AS SELECT claim_number,status,operator_name,period_year,period_month,calculated_subsidy,calculated_verified_subsidy FROM claim_listing WHERE archived_at IS NULL;
CREATE VIEW agent_claim_items AS SELECT c.claim_number,i.category_code,i.category_name,i.nominal_base,i.calculated_total,i.verified_amount FROM claims c JOIN claim_items i ON i.claim_id=c.id WHERE c.archived_at IS NULL;
CREATE VIEW agent_claim_subsidy_monthly AS SELECT period,claim_count,requested,disbursed,fines,monitoring_net FROM claim_monthly_recap;
CREATE VIEW agent_claim_documents AS SELECT c.claim_number,t.name document_type,f.file_name,e.page_count,e.uploaded_at FROM claims c JOIN claim_evidence e ON c.id=e.claim_id
 JOIN claim_document_types t ON t.id=e.document_type_id JOIN file_objects f ON f.id=e.object_id WHERE c.archived_at IS NULL;
CREATE VIEW agent_audit_recent AS SELECT occurred_at,action,'bus' module FROM bus_audit UNION ALL SELECT occurred_at,action,'document' FROM file_audit
 UNION ALL SELECT created_at,action,'claim' FROM claim_audit UNION ALL SELECT created_at,action,'spm' FROM spm_audit;
CREATE TABLE agent_queries(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),actor_id uuid NOT NULL REFERENCES staff,scope text NOT NULL,rows_returned int NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp());
