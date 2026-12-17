ALTER TABLE "onboarding_requests" DROP CONSTRAINT "onboarding_requests_kpi_entry_id_foreign", DROP CONSTRAINT "onboarding_requests_created_user_id_foreign", DROP CONSTRAINT "onboarding_requests_assignee_id_foreign";
DROP INDEX "onboarding_requests_kpi_entry_id_index";
DROP INDEX "onboarding_requests_created_user_id_index";
DROP INDEX "onboarding_requests_assignee_id_index";
ALTER TABLE "onboarding_requests" DROP COLUMN "kpi_entry_id", DROP COLUMN "created_user_id", DROP COLUMN "view_locked_until", DROP COLUMN "view_failures", DROP COLUMN "view_password", DROP COLUMN "credentials", DROP COLUMN "it_done_at", DROP COLUMN "accepted_at", DROP COLUMN "assignee_id";
