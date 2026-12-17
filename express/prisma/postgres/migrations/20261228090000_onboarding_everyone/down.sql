DELETE FROM "role_permissions"
WHERE "role" = 'viewer' AND "permission_id" IN (SELECT "id" FROM "permissions" WHERE "key" = 'onboarding.create');
