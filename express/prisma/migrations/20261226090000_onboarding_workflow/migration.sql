-- สิทธิ์พนักงานใหม่: ลำดับงาน ผู้แจ้ง → ฝ่ายบุคคล → ฝ่าย IT → ฝ่ายบุคคลรับงาน → แจ้งผู้แจ้ง
-- status: submitted (รอฝ่ายบุคคล) / sent_to_it (ส่งฝ่าย IT แล้ว) / completed (ฝ่ายบุคคลรับงาน — ใบแจ้งงานปิดแล้ว)
ALTER TABLE `onboarding_requests`
  ADD COLUMN `status` VARCHAR(20) NOT NULL DEFAULT 'submitted' AFTER `doc_no`,
  ADD COLUMN `sent_by` BIGINT NULL AFTER `ticket_id`,
  ADD COLUMN `sent_at` DATETIME(0) NULL AFTER `sent_by`,
  ADD COLUMN `completed_at` DATETIME(0) NULL AFTER `sent_at`;
-- ใบเดิม: มีใบแจ้งงานแล้ว = ส่งฝ่าย IT แล้ว (ใบงานปิดแล้ว = เสร็จสิ้น)
UPDATE `onboarding_requests` SET `status` = 'sent_to_it', `sent_by` = `created_by`, `sent_at` = `created_at` WHERE `ticket_id` IS NOT NULL;
UPDATE `onboarding_requests` SET `status` = 'completed', `completed_at` = (SELECT t.closed_at FROM `it_tickets` t WHERE t.id = `onboarding_requests`.`ticket_id`)
  WHERE `ticket_id` IN (SELECT t.id FROM `it_tickets` t WHERE t.status = 'completed');
CREATE INDEX `onboarding_requests_status_index` ON `onboarding_requests`(`status`, `deleted_at`);
CREATE INDEX `onboarding_requests_sent_by_index` ON `onboarding_requests`(`sent_by`);
ALTER TABLE `onboarding_requests` ADD CONSTRAINT `onboarding_requests_sent_by_foreign` FOREIGN KEY (`sent_by`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE RESTRICT;
