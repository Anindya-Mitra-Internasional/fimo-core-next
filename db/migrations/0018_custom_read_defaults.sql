-- Owner-approved defaults for existing and future accounts using the custom role.
-- Account-specific roles, explicit account limits, admin and orphan permissions are untouched.
INSERT INTO role_permissions(role,permission)
SELECT 'custom',code FROM permissions
WHERE code IN ('platform.home.view','branding.documents.view','spm.view','photo_stamp.view')
ON CONFLICT DO NOTHING;
