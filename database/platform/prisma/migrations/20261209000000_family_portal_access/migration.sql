INSERT INTO "PlatformModule" ("code", "displayName", "isAvailable")
VALUES ('portal', 'Parent and student portal', true)
ON CONFLICT ("code") DO UPDATE
SET "displayName" = EXCLUDED."displayName",
    "isAvailable" = EXCLUDED."isAvailable";

INSERT INTO "SchoolModule" ("schoolId", "moduleCode", "enabled")
SELECT "id", 'portal', true FROM "School"
ON CONFLICT ("schoolId", "moduleCode") DO NOTHING;

INSERT INTO "Permission" ("id", "code", "description") VALUES
    (gen_random_uuid(), 'school:portal:read', 'View linked child school records and manage leave requests.'),
    (gen_random_uuid(), 'school:portal:manage', 'Manage parent access links and review student leave requests.')
ON CONFLICT ("code") DO UPDATE SET "description" = EXCLUDED."description";

INSERT INTO "SchoolRole" ("id", "schoolId", "code", "displayName", "isSystem", "createdAt")
SELECT gen_random_uuid(), "id", 'PARENT', 'Parent', true, NOW()
FROM "School"
ON CONFLICT ("schoolId", "code") DO NOTHING;

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT role."id", permission."id"
FROM "SchoolRole" role
JOIN "Permission" permission ON permission."code" = 'school:portal:read'
WHERE role."code" = 'PARENT'
ON CONFLICT ("roleId", "permissionId") DO NOTHING;

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT role."id", permission."id"
FROM "SchoolRole" role
JOIN "Permission" permission ON permission."code" IN ('school:portal:read', 'school:portal:manage')
WHERE role."code" = 'SCHOOL_ADMIN'
ON CONFLICT ("roleId", "permissionId") DO NOTHING;
