INSERT INTO "PlatformModule" ("code", "displayName", "isAvailable")
VALUES ('transport', 'Student transport', true)
ON CONFLICT ("code") DO UPDATE
SET "displayName" = EXCLUDED."displayName",
    "isAvailable" = EXCLUDED."isAvailable";

INSERT INTO "SchoolModule" ("schoolId", "moduleCode", "enabled")
SELECT "id", 'transport', true FROM "School"
ON CONFLICT ("schoolId", "moduleCode") DO NOTHING;

INSERT INTO "Permission" ("id", "code", "description") VALUES
    (gen_random_uuid(), 'school:transport:read', 'View school transport routes and linked student transport details.'),
    (gen_random_uuid(), 'school:transport:manage', 'Manage transport vehicles, drivers, routes, stops, and student allocations.')
ON CONFLICT ("code") DO UPDATE SET "description" = EXCLUDED."description";

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT role."id", permission."id"
FROM "SchoolRole" role
JOIN "Permission" permission ON permission."code" IN ('school:transport:read', 'school:transport:manage')
WHERE role."code" = 'SCHOOL_ADMIN'
ON CONFLICT ("roleId", "permissionId") DO NOTHING;

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT role."id", permission."id"
FROM "SchoolRole" role
JOIN "Permission" permission ON permission."code" = 'school:transport:read'
WHERE role."code" = 'PARENT'
ON CONFLICT ("roleId", "permissionId") DO NOTHING;
