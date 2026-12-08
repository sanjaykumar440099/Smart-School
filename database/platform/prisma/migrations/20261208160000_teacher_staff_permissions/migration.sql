INSERT INTO "Permission" ("id", "code", "description")
VALUES
    (gen_random_uuid(), 'school:staff:read', 'View staff records and subject allocations.'),
    (gen_random_uuid(), 'school:staff:manage', 'Manage staff records and subject allocations.')
ON CONFLICT ("code") DO UPDATE
SET "description" = EXCLUDED."description";

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT role."id", permission."id"
FROM "SchoolRole" AS role
JOIN "Permission" AS permission
    ON permission."code" IN ('school:staff:read', 'school:staff:manage')
WHERE role."code" = 'SCHOOL_ADMIN'
ON CONFLICT ("roleId", "permissionId") DO NOTHING;
