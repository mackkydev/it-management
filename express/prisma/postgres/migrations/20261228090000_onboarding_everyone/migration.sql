-- สิทธิ์พนักงานใหม่: ทุกคนแจ้งขอได้ — มอบ onboarding.create ให้กลุ่มตามตำแหน่งทุกกลุ่ม (รวมพนักงาน viewer)
INSERT INTO "role_permissions" ("role", "permission_id", "created_at")
SELECT g."key", p."id", NOW()
FROM "permissions" p
JOIN "permission_groups" g ON g."key" IN ('admin', 'executive', 'division_manager', 'manager', 'viewer')
WHERE p."key" = 'onboarding.create'
ON CONFLICT DO NOTHING;
