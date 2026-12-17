-- สิทธิ์พนักงานใหม่: ลำดับงาน — คู่กับ migration MySQL ชื่อเดียวกัน
ALTER TABLE "onboarding_requests"
  ADD COLUMN "status" CITEXT NOT NULL DEFAULT 'submitted',
  ADD COLUMN "sent_by" BIGINT,
  ADD COLUMN "sent_at" TIMESTAMP(0),
  ADD COLUMN "completed_at" TIMESTAMP(0);
UPDATE "onboarding_requests" SET "status" = 'sent_to_it', "sent_by" = "created_by", "sent_at" = "created_at" WHERE "ticket_id" IS NOT NULL;
UPDATE "onboarding_requests" o SET "status" = 'completed', "completed_at" = t.closed_at FROM "it_tickets" t WHERE t.id = o.ticket_id AND t.status = 'completed';
CREATE INDEX "onboarding_requests_status_index" ON "onboarding_requests"("status", "deleted_at");
CREATE INDEX "onboarding_requests_sent_by_index" ON "onboarding_requests"("sent_by");
ALTER TABLE "onboarding_requests" ADD CONSTRAINT "onboarding_requests_sent_by_foreign" FOREIGN KEY ("sent_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE RESTRICT;
