INSERT INTO "Permission" ("id", "code", "description")
VALUES
    (gen_random_uuid(), 'school:fees:read', 'View fee structures, invoices, payment records, and reports.'),
    (gen_random_uuid(), 'school:fees:manage', 'Configure fees, issue invoices, and record received payments.'),
    (gen_random_uuid(), 'school:fees:refund', 'Record approved fee refunds and adjust the fee ledger.')
ON CONFLICT ("code") DO UPDATE
SET "description" = EXCLUDED."description";

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT role."id", permission."id"
FROM "SchoolRole" AS role
JOIN "Permission" AS permission ON permission."code" IN (
    'school:fees:read',
    'school:fees:manage',
    'school:fees:refund'
)
WHERE role."code" = 'SCHOOL_ADMIN'
ON CONFLICT ("roleId", "permissionId") DO NOTHING;
