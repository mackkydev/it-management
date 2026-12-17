ALTER TABLE "onboarding_requests" DROP CONSTRAINT "onboarding_requests_ticket_id_foreign";
DROP INDEX "onboarding_requests_ticket_id_index";
ALTER TABLE "onboarding_requests" DROP COLUMN "ticket_id";
