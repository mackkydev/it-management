-- สิทธิ์พนักงานใหม่: ฝ่าย IT ทำงานในหน้าใบคำขอ (ไม่เปิดใบแจ้งงาน) — status เพิ่ม in_progress / it_done
-- credentials = แถวข้อมูลบัญชีที่ส่งกลับผู้แจ้ง (JSON เข้ารหัส APP_KEY), view_password = รหัสเปิดดู (bcrypt)
ALTER TABLE `onboarding_requests`
  ADD COLUMN `assignee_id` BIGINT NULL AFTER `completed_at`,
  ADD COLUMN `accepted_at` DATETIME(0) NULL AFTER `assignee_id`,
  ADD COLUMN `it_done_at` DATETIME(0) NULL AFTER `accepted_at`,
  ADD COLUMN `credentials` TEXT NULL AFTER `it_done_at`,
  ADD COLUMN `view_password` VARCHAR(255) NULL AFTER `credentials`,
  ADD COLUMN `view_failures` INT NOT NULL DEFAULT 0 AFTER `view_password`,
  ADD COLUMN `view_locked_until` DATETIME(0) NULL AFTER `view_failures`,
  ADD COLUMN `created_user_id` BIGINT NULL AFTER `view_locked_until`,
  ADD COLUMN `kpi_entry_id` BIGINT NULL AFTER `created_user_id`;
CREATE INDEX `onboarding_requests_assignee_id_index` ON `onboarding_requests`(`assignee_id`);
CREATE INDEX `onboarding_requests_created_user_id_index` ON `onboarding_requests`(`created_user_id`);
CREATE INDEX `onboarding_requests_kpi_entry_id_index` ON `onboarding_requests`(`kpi_entry_id`);
ALTER TABLE `onboarding_requests` ADD CONSTRAINT `onboarding_requests_assignee_id_foreign` FOREIGN KEY (`assignee_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE RESTRICT;
ALTER TABLE `onboarding_requests` ADD CONSTRAINT `onboarding_requests_created_user_id_foreign` FOREIGN KEY (`created_user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE RESTRICT;
ALTER TABLE `onboarding_requests` ADD CONSTRAINT `onboarding_requests_kpi_entry_id_foreign` FOREIGN KEY (`kpi_entry_id`) REFERENCES `kpi_entries`(`id`) ON DELETE SET NULL ON UPDATE RESTRICT;
