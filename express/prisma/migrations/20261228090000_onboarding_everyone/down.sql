-- ย้อนกลับ: ถอด onboarding.create ของกลุ่มพนักงาน (viewer) — กลุ่มอื่นมีอยู่แล้วตั้งแต่ก่อน migration นี้
DELETE FROM `role_permissions`
WHERE `role` = 'viewer' AND `permission_id` IN (SELECT `id` FROM (SELECT `id` FROM `permissions` WHERE `key` = 'onboarding.create') x);
