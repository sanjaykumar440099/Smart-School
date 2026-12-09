INSERT INTO "Permission" ("id", "code", "description")
VALUES (gen_random_uuid(), 'school:analytics:manage', 'Manage scheduled school analytics reports.')
ON CONFLICT ("code") DO UPDATE SET "description" = EXCLUDED."description";

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT role."id", permission."id"
FROM "SchoolRole" role
JOIN "Permission" permission ON permission."code" = 'school:analytics:manage'
WHERE role."code" = 'SCHOOL_ADMIN'
ON CONFLICT ("roleId", "permissionId") DO NOTHING;
