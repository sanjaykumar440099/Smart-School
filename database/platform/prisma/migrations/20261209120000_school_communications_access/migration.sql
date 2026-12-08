INSERT INTO "PlatformModule" ("code", "displayName", "isAvailable")
VALUES ('communications', 'School communications', true)
ON CONFLICT ("code") DO UPDATE
SET "displayName" = EXCLUDED."displayName",
    "isAvailable" = EXCLUDED."isAvailable";

INSERT INTO "SchoolModule" ("schoolId", "moduleCode", "enabled")
SELECT "id", 'communications', true FROM "School"
ON CONFLICT ("schoolId", "moduleCode") DO NOTHING;

INSERT INTO "Permission" ("id", "code", "description") VALUES
    (gen_random_uuid(), 'school:communications:read', 'View school announcements, calendar events, messages, and notifications.'),
    (gen_random_uuid(), 'school:communications:message', 'Start or reply to parent-school message threads.'),
    (gen_random_uuid(), 'school:communications:manage', 'Publish announcements, manage calendar events, and respond to parent messages.')
ON CONFLICT ("code") DO UPDATE SET "description" = EXCLUDED."description";

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT role."id", permission."id"
FROM "SchoolRole" role
JOIN "Permission" permission ON permission."code" IN ('school:communications:read', 'school:communications:message', 'school:communications:manage')
WHERE role."code" = 'SCHOOL_ADMIN'
ON CONFLICT ("roleId", "permissionId") DO NOTHING;

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT role."id", permission."id"
FROM "SchoolRole" role
JOIN "Permission" permission ON permission."code" IN ('school:communications:read', 'school:communications:message')
WHERE role."code" = 'PARENT'
ON CONFLICT ("roleId", "permissionId") DO NOTHING;
