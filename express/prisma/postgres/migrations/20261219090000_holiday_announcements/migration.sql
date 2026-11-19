-- ไฟล์ประกาศวันหยุดบริษัท (รูป / PDF) ต่อชุดปฏิทินวันหยุด + ปี — คู่กับ migration MySQL ชื่อเดียวกัน
CREATE TABLE "holiday_announcements" (
    "id" BIGSERIAL NOT NULL,
    "calendar_id" BIGINT NOT NULL,
    "year" SMALLINT NOT NULL,
    "path" CITEXT NOT NULL,
    "original_name" CITEXT NOT NULL,
    "mime" CITEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "uploaded_by" BIGINT,
    "created_at" TIMESTAMP(0),

    CONSTRAINT "holiday_announcements_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "holiday_announcements_calendar_year_index" ON "holiday_announcements"("calendar_id", "year");

ALTER TABLE "holiday_announcements" ADD CONSTRAINT "holiday_announcements_calendar_id_foreign" FOREIGN KEY ("calendar_id") REFERENCES "holiday_calendars"("id") ON DELETE CASCADE ON UPDATE RESTRICT;
ALTER TABLE "holiday_announcements" ADD CONSTRAINT "holiday_announcements_uploaded_by_foreign" FOREIGN KEY ("uploaded_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE RESTRICT;
