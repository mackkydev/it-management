-- สิทธิ์พนักงานใหม่: ใบแจ้งงาน (เพิ่มสิทธิ์) ที่เปิดให้ฝ่าย IT จากใบคำขอ FM-HRM-03 — ลบใบงาน = ส่งใหม่ได้
ALTER TABLE `onboarding_requests` ADD COLUMN `ticket_id` BIGINT NULL AFTER `receiver_signed_on`;
CREATE INDEX `onboarding_requests_ticket_id_index` ON `onboarding_requests`(`ticket_id`);
ALTER TABLE `onboarding_requests` ADD CONSTRAINT `onboarding_requests_ticket_id_foreign` FOREIGN KEY (`ticket_id`) REFERENCES `it_tickets`(`id`) ON DELETE SET NULL ON UPDATE RESTRICT;
