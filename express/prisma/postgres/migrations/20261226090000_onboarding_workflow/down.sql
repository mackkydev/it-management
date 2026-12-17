ALTER TABLE "onboarding_requests" DROP CONSTRAINT "onboarding_requests_sent_by_foreign";
DROP INDEX "onboarding_requests_sent_by_index";
DROP INDEX "onboarding_requests_status_index";
ALTER TABLE "onboarding_requests" DROP COLUMN "completed_at", DROP COLUMN "sent_at", DROP COLUMN "sent_by", DROP COLUMN "status";
