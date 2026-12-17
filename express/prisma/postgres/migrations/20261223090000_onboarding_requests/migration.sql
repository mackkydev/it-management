-- สิทธิ์พนักงานใหม่ (FM-HRM-03) — คู่กับ migration MySQL ชื่อเดียวกัน
CREATE TABLE "onboarding_requests" (
    "id" BIGSERIAL NOT NULL,
    "doc_no" CITEXT NOT NULL,
    "employee_name" CITEXT NOT NULL,
    "position" CITEXT,
    "department" CITEXT,
    "branch_id" BIGINT,
    "phone" CITEXT,
    "work_start_date" DATE,
    "access" JSONB NOT NULL,
    "items" JSONB NOT NULL,
    "it_signed_on" DATE,
    "dept_signed_on" DATE,
    "hr_signed_on" DATE,
    "receiver_signed_on" DATE,
    "created_by" BIGINT,
    "updated_by" BIGINT,
    "created_at" TIMESTAMP(0),
    "updated_at" TIMESTAMP(0),
    "deleted_at" TIMESTAMP(0),

    CONSTRAINT "onboarding_requests_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "onboarding_requests_doc_no_unique" ON "onboarding_requests"("doc_no");
CREATE INDEX "onboarding_requests_deleted_at_created_at_index" ON "onboarding_requests"("deleted_at", "created_at");
CREATE INDEX "onboarding_requests_branch_id_index" ON "onboarding_requests"("branch_id");
CREATE INDEX "onboarding_requests_created_by_index" ON "onboarding_requests"("created_by");
CREATE INDEX "onboarding_requests_updated_by_index" ON "onboarding_requests"("updated_by");

ALTER TABLE "onboarding_requests" ADD CONSTRAINT "onboarding_requests_branch_id_foreign" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE RESTRICT;
ALTER TABLE "onboarding_requests" ADD CONSTRAINT "onboarding_requests_created_by_foreign" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE RESTRICT;
ALTER TABLE "onboarding_requests" ADD CONSTRAINT "onboarding_requests_updated_by_foreign" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE RESTRICT;
