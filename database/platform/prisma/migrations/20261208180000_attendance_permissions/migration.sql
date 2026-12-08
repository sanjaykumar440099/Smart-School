INSERT INTO "Permission" ("id", "code", "description")
VALUES
    (gen_random_uuid(), 'school:attendance:read', 'View attendance rosters, summaries, and reports.'),
    (gen_random_uuid(), 'school:attendance:manage', 'Record and update student and staff attendance.')
ON CONFLICT ("code") DO UPDATE
SET "description" = EXCLUDED."description";

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT role."id", permission."id"
FROM "SchoolRole" AS role
JOIN "Permission" AS permission
    ON permission."code" IN ('school:attendance:read', 'school:attendance:manage')
WHERE role."code" = 'SCHOOL_ADMIN'
ON CONFLICT ("roleId", "permissionId") DO NOTHING;
