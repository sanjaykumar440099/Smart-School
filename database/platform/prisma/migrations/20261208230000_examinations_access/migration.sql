INSERT INTO "PlatformModule" ("code", "displayName", "isAvailable")
VALUES ('examinations', 'Examinations', true)
ON CONFLICT ("code") DO UPDATE
SET "displayName" = EXCLUDED."displayName",
    "isAvailable" = EXCLUDED."isAvailable";

INSERT INTO "SchoolModule" ("schoolId", "moduleCode", "enabled")
SELECT "id", 'examinations', true FROM "School"
ON CONFLICT ("schoolId", "moduleCode") DO NOTHING;

INSERT INTO "Permission" ("id", "code", "description") VALUES
    (gen_random_uuid(), 'school:exams:read', 'View examinations, marks, report cards, and performance summaries.'),
    (gen_random_uuid(), 'school:exams:manage', 'Create examinations, schedules, grade bands, and enter marks.')
ON CONFLICT ("code") DO UPDATE SET "description" = EXCLUDED."description";

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT role."id", permission."id"
FROM "SchoolRole" role
JOIN "Permission" permission ON permission."code" IN ('school:exams:read', 'school:exams:manage')
WHERE role."code" = 'SCHOOL_ADMIN'
ON CONFLICT ("roleId", "permissionId") DO NOTHING;
