BEGIN;
-- Browser-controlled legacy flags are not ownership proof. Existing endpoints
-- remain out of delivery until they pass the new server verification flow.
ALTER TABLE notification_endpoints ADD COLUMN IF NOT EXISTS verified_at timestamp;
COMMIT;
