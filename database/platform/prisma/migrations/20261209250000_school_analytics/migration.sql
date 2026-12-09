INSERT INTO "PlatformModule" ("code", "displayName", "isAvailable")
VALUES ('analytics', 'Analytics and reports', true)
ON CONFLICT ("code") DO UPDATE
SET "displayName" = EXCLUDED."displayName",
    "isAvailable" = EXCLUDED."isAvailable";

INSERT INTO "SchoolModule" ("schoolId", "moduleCode", "enabled")
SELECT "id", 'analytics', true FROM "School"
ON CONFLICT ("schoolId", "moduleCode") DO NOTHING;

INSERT INTO "Permission" ("id", "code", "description")
VALUES (gen_random_uuid(), 'school:analytics:read', 'View school-wide analytics and reports.')
ON CONFLICT ("code") DO UPDATE SET "description" = EXCLUDED."description";

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT role."id", permission."id"
FROM "SchoolRole" role
JOIN "Permission" permission ON permission."code" = 'school:analytics:read'
WHERE role."code" = 'SCHOOL_ADMIN'
ON CONFLICT ("roleId", "permissionId") DO NOTHING;
