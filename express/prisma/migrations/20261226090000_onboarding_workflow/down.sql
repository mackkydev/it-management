ALTER TABLE `onboarding_requests` DROP FOREIGN KEY `onboarding_requests_sent_by_foreign`;
DROP INDEX `onboarding_requests_sent_by_index` ON `onboarding_requests`;
DROP INDEX `onboarding_requests_status_index` ON `onboarding_requests`;
ALTER TABLE `onboarding_requests` DROP COLUMN `completed_at`, DROP COLUMN `sent_at`, DROP COLUMN `sent_by`, DROP COLUMN `status`;
