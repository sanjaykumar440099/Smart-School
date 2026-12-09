INSERT INTO "PlatformModule" ("code", "displayName", "isAvailable")
VALUES ('library', 'Library', true)
ON CONFLICT ("code") DO UPDATE
SET "displayName" = EXCLUDED."displayName",
    "isAvailable" = EXCLUDED."isAvailable";

INSERT INTO "SchoolModule" ("schoolId", "moduleCode", "enabled")
SELECT "id", 'library', true FROM "School"
ON CONFLICT ("schoolId", "moduleCode") DO NOTHING;

INSERT INTO "Permission" ("id", "code", "description") VALUES
    (gen_random_uuid(), 'school:library:read', 'View the school library catalog and linked student loans.'),
    (gen_random_uuid(), 'school:library:manage', 'Manage library books, copies, loans, and returns.')
ON CONFLICT ("code") DO UPDATE SET "description" = EXCLUDED."description";

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT role."id", permission."id"
FROM "SchoolRole" role
JOIN "Permission" permission ON permission."code" IN ('school:library:read', 'school:library:manage')
WHERE role."code" = 'SCHOOL_ADMIN'
ON CONFLICT ("roleId", "permissionId") DO NOTHING;

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT role."id", permission."id"
FROM "SchoolRole" role
JOIN "Permission" permission ON permission."code" = 'school:library:read'
WHERE role."code" = 'PARENT'
ON CONFLICT ("roleId", "permissionId") DO NOTHING;
