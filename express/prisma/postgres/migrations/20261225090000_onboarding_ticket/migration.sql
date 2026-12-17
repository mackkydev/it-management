-- สิทธิ์พนักงานใหม่: ใบแจ้งงานที่เปิดให้ฝ่าย IT — คู่กับ migration MySQL ชื่อเดียวกัน
ALTER TABLE "onboarding_requests" ADD COLUMN "ticket_id" BIGINT;
CREATE INDEX "onboarding_requests_ticket_id_index" ON "onboarding_requests"("ticket_id");
ALTER TABLE "onboarding_requests" ADD CONSTRAINT "onboarding_requests_ticket_id_foreign" FOREIGN KEY ("ticket_id") REFERENCES "it_tickets"("id") ON DELETE SET NULL ON UPDATE RESTRICT;
