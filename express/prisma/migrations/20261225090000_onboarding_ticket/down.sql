ALTER TABLE `onboarding_requests` DROP FOREIGN KEY `onboarding_requests_ticket_id_foreign`;
DROP INDEX `onboarding_requests_ticket_id_index` ON `onboarding_requests`;
ALTER TABLE `onboarding_requests` DROP COLUMN `ticket_id`;
