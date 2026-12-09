INSERT INTO "PlatformModule" ("code", "displayName", "isAvailable")
VALUES ('inventory', 'Inventory', true)
ON CONFLICT ("code") DO UPDATE
SET "displayName" = EXCLUDED."displayName",
    "isAvailable" = EXCLUDED."isAvailable";

INSERT INTO "SchoolModule" ("schoolId", "moduleCode", "enabled")
SELECT "id", 'inventory', true FROM "School"
ON CONFLICT ("schoolId", "moduleCode") DO NOTHING;

INSERT INTO "Permission" ("id", "code", "description") VALUES
    (gen_random_uuid(), 'school:inventory:read', 'View school supply stock, storage locations, and movement history.'),
    (gen_random_uuid(), 'school:inventory:manage', 'Manage inventory items, locations, receipts, issues, and stock adjustments.')
ON CONFLICT ("code") DO UPDATE SET "description" = EXCLUDED."description";

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT role."id", permission."id"
FROM "SchoolRole" role
JOIN "Permission" permission ON permission."code" IN ('school:inventory:read', 'school:inventory:manage')
WHERE role."code" = 'SCHOOL_ADMIN'
ON CONFLICT ("roleId", "permissionId") DO NOTHING;
