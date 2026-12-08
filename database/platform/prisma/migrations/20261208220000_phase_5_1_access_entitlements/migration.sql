INSERT INTO "PlatformModule" ("code", "displayName", "isAvailable")
VALUES ('staff', 'Teacher and staff', true)
ON CONFLICT ("code") DO UPDATE
SET "displayName" = EXCLUDED."displayName",
    "isAvailable" = EXCLUDED."isAvailable";

INSERT INTO "SchoolModule" ("schoolId", "moduleCode", "enabled")
SELECT "id", 'staff', true
FROM "School"
ON CONFLICT ("schoolId", "moduleCode") DO NOTHING;

UPDATE "SchoolModule"
SET "enabled" = true
WHERE "moduleCode" IN ('dashboard', 'admissions', 'staff', 'attendance', 'fees');

INSERT INTO "Permission" ("id", "code", "description")
VALUES
    (gen_random_uuid(), 'school:fees:refund:request', 'Request a fee refund already issued by the school.'),
    (gen_random_uuid(), 'school:fees:refund:approve', 'Review another school member''s fee refund request.')
ON CONFLICT ("code") DO UPDATE
SET "description" = EXCLUDED."description";

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT role."id", permission."id"
FROM "SchoolRole" role
JOIN "Permission" permission ON permission."code" IN ('school:fees:refund:request', 'school:fees:refund:approve')
WHERE role."code" = 'SCHOOL_ADMIN'
ON CONFLICT ("roleId", "permissionId") DO NOTHING;

DELETE FROM "RolePermission"
WHERE "permissionId" = (SELECT "id" FROM "Permission" WHERE "code" = 'school:fees:refund');

INSERT INTO "SchoolRole" ("id", "schoolId", "code", "displayName", "isSystem", "createdAt")
SELECT gen_random_uuid(), "id", 'FINANCE_CLERK', 'Finance Clerk', true, NOW()
FROM "School"
ON CONFLICT ("schoolId", "code") DO NOTHING;

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT role."id", permission."id"
FROM "SchoolRole" role
JOIN "Permission" permission ON permission."code" IN ('school:fees:read', 'school:fees:manage', 'school:fees:refund:request')
WHERE role."code" = 'FINANCE_CLERK'
ON CONFLICT ("roleId", "permissionId") DO NOTHING;
