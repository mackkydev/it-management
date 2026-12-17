-- สิทธิ์พนักงานใหม่: ฝ่าย IT ทำงานในหน้าใบคำขอ — คู่กับ migration MySQL ชื่อเดียวกัน
ALTER TABLE "onboarding_requests"
  ADD COLUMN "assignee_id" BIGINT,
  ADD COLUMN "accepted_at" TIMESTAMP(0),
  ADD COLUMN "it_done_at" TIMESTAMP(0),
  ADD COLUMN "credentials" CITEXT,
  ADD COLUMN "view_password" CITEXT,
  ADD COLUMN "view_failures" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "view_locked_until" TIMESTAMP(0),
  ADD COLUMN "created_user_id" BIGINT,
  ADD COLUMN "kpi_entry_id" BIGINT;
CREATE INDEX "onboarding_requests_assignee_id_index" ON "onboarding_requests"("assignee_id");
CREATE INDEX "onboarding_requests_created_user_id_index" ON "onboarding_requests"("created_user_id");
CREATE INDEX "onboarding_requests_kpi_entry_id_index" ON "onboarding_requests"("kpi_entry_id");
ALTER TABLE "onboarding_requests" ADD CONSTRAINT "onboarding_requests_assignee_id_foreign" FOREIGN KEY ("assignee_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE RESTRICT;
ALTER TABLE "onboarding_requests" ADD CONSTRAINT "onboarding_requests_created_user_id_foreign" FOREIGN KEY ("created_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE RESTRICT;
ALTER TABLE "onboarding_requests" ADD CONSTRAINT "onboarding_requests_kpi_entry_id_foreign" FOREIGN KEY ("kpi_entry_id") REFERENCES "kpi_entries"("id") ON DELETE SET NULL ON UPDATE RESTRICT;
