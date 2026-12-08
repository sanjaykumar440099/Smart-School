INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT role."id", permission."id"
FROM "SchoolRole" role
JOIN "Permission" permission ON permission."code" = 'school:dashboard:read'
WHERE role."code" = 'FINANCE_CLERK'
ON CONFLICT ("roleId", "permissionId") DO NOTHING;
