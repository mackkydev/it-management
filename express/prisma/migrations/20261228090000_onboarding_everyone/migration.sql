-- สิทธิ์พนักงานใหม่: ทุกคนแจ้งขอได้ — มอบ onboarding.create ให้กลุ่มตามตำแหน่งทุกกลุ่ม (รวมพนักงาน viewer)
-- ฐานใหม่ที่ยังไม่มีแถวสิทธิ์ = ไม่มีผล (ensurePermissions ใส่ตาม defaults ให้เอง)
INSERT IGNORE INTO `role_permissions` (`role`, `permission_id`, `created_at`)
SELECT g.`key`, p.`id`, NOW()
FROM `permissions` p
JOIN `permission_groups` g ON g.`key` IN ('admin', 'executive', 'division_manager', 'manager', 'viewer')
WHERE p.`key` = 'onboarding.create';
