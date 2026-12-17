-- ข้อความถึงผู้ใช้ (เมนู ข้อความ /messages) — คู่กับ migration MySQL ชื่อเดียวกัน
CREATE TABLE "messages" (
    "id" BIGSERIAL NOT NULL,
    "uuid" CITEXT NOT NULL,
    "thread_id" BIGINT,
    "sender_id" BIGINT,
    "subject" CITEXT,
    "body" CITEXT NOT NULL,
    "audience" JSONB,
    "recipient_count" INTEGER NOT NULL DEFAULT 0,
    "sender_deleted_at" TIMESTAMP(0),
    "created_at" TIMESTAMP(0),
    "updated_at" TIMESTAMP(0),

    CONSTRAINT "messages_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "message_recipients" (
    "id" BIGSERIAL NOT NULL,
    "message_id" BIGINT NOT NULL,
    "user_id" BIGINT NOT NULL,
    "read_at" TIMESTAMP(0),
    "deleted_at" TIMESTAMP(0),
    "created_at" TIMESTAMP(0),

    CONSTRAINT "message_recipients_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "messages_uuid_unique" ON "messages"("uuid");
CREATE INDEX "messages_thread_id_index" ON "messages"("thread_id");
CREATE INDEX "messages_sender_id_sender_deleted_at_index" ON "messages"("sender_id", "sender_deleted_at");
CREATE INDEX "message_recipients_user_id_deleted_at_read_at_index" ON "message_recipients"("user_id", "deleted_at", "read_at");
CREATE UNIQUE INDEX "message_recipients_message_id_user_id_unique" ON "message_recipients"("message_id", "user_id");

ALTER TABLE "messages" ADD CONSTRAINT "messages_thread_id_foreign" FOREIGN KEY ("thread_id") REFERENCES "messages"("id") ON DELETE CASCADE ON UPDATE RESTRICT;
ALTER TABLE "messages" ADD CONSTRAINT "messages_sender_id_foreign" FOREIGN KEY ("sender_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE RESTRICT;
ALTER TABLE "message_recipients" ADD CONSTRAINT "message_recipients_message_id_foreign" FOREIGN KEY ("message_id") REFERENCES "messages"("id") ON DELETE CASCADE ON UPDATE RESTRICT;
ALTER TABLE "message_recipients" ADD CONSTRAINT "message_recipients_user_id_foreign" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- แจ้งเตือนชนิดใหม่ kind message → subject_ref อ่าน message_id ด้วย (แถวเดิมไม่มี message_id จึงไม่ต้องคำนวณใหม่)
CREATE OR REPLACE FUNCTION eam_subject_ref(payload text) RETURNS citext
LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE j jsonb;
BEGIN
  BEGIN
    j := payload::jsonb;
  EXCEPTION WHEN others THEN
    RETURN NULL;
  END;
  IF jsonb_typeof(j) <> 'object' THEN
    RETURN NULL;
  END IF;
  RETURN COALESCE(j->>'ticket_id', j->>'leave_id', j->>'vehicle_booking_id', j->>'loan_id', j->>'vpn_id', j->>'zoom_booking_id', j->>'repair_order_id', j->>'message_id')::citext;
END
$$;
