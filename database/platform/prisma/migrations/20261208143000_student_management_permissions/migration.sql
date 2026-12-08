INSERT INTO "Permission" ("id", "code", "description")
VALUES
    (gen_random_uuid(), 'school:students:read', 'View student records and class enrollments.'),
    (gen_random_uuid(), 'school:students:manage', 'Register students and manage academic setup.')
ON CONFLICT ("code") DO UPDATE
SET "description" = EXCLUDED."description";

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT role."id", permission."id"
FROM "SchoolRole" AS role
JOIN "Permission" AS permission
    ON permission."code" IN ('school:students:read', 'school:students:manage')
WHERE role."code" = 'SCHOOL_ADMIN'
ON CONFLICT ("roleId", "permissionId") DO NOTHING;
