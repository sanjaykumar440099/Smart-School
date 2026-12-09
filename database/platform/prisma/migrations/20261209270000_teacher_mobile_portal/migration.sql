INSERT INTO "Permission" ("id", "code", "description")
VALUES
    (gen_random_uuid(), 'school:teacher:portal:read', 'View assigned teaching work in the teacher portal.'),
    (gen_random_uuid(), 'school:teacher:attendance:manage', 'Record attendance for assigned class sections.'),
    (gen_random_uuid(), 'school:teacher:learning:manage', 'Manage homework and submissions for assigned subjects.'),
    (gen_random_uuid(), 'school:teacher:exams:manage', 'Record exam marks for assigned subjects and sections.')
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "SchoolRole" ("id", "schoolId", "code", "displayName", "isSystem", "createdAt")
SELECT gen_random_uuid(), school."id", 'TEACHER', 'Teacher', true, NOW()
FROM "School" school
WHERE NOT EXISTS (
    SELECT 1 FROM "SchoolRole" role WHERE role."schoolId" = school."id" AND role."code" = 'TEACHER'
);

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT role."id", permission."id"
FROM "SchoolRole" role
JOIN "Permission" permission ON permission."code" IN (
    'school:teacher:portal:read',
    'school:teacher:attendance:manage',
    'school:teacher:learning:manage',
    'school:teacher:exams:manage'
)
WHERE role."code" = 'TEACHER'
ON CONFLICT ("roleId", "permissionId") DO NOTHING;
