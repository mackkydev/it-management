-- ข้อความถึงผู้ใช้ (เมนู ข้อความ /messages): ข้อความ + ผู้รับรายคน (อ่านแล้ว / ลบออกจากกล่อง) + ตอบกลับเป็นเรื่องเดียวกัน (thread_id)
CREATE TABLE `messages` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `uuid` CHAR(36) NOT NULL,
    `thread_id` BIGINT NULL,
    `sender_id` BIGINT NULL,
    `subject` VARCHAR(200) NULL,
    `body` TEXT NOT NULL,
    `audience` JSON NULL,
    `recipient_count` INTEGER NOT NULL DEFAULT 0,
    `sender_deleted_at` DATETIME(0) NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    UNIQUE INDEX `messages_uuid_unique`(`uuid`),
    INDEX `messages_thread_id_index`(`thread_id`),
    INDEX `messages_sender_id_sender_deleted_at_index`(`sender_id`, `sender_deleted_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_as_ci;

CREATE TABLE `message_recipients` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `message_id` BIGINT NOT NULL,
    `user_id` BIGINT NOT NULL,
    `read_at` DATETIME(0) NULL,
    `deleted_at` DATETIME(0) NULL,
    `created_at` DATETIME(0) NULL,

    INDEX `message_recipients_user_id_deleted_at_read_at_index`(`user_id`, `deleted_at`, `read_at`),
    UNIQUE INDEX `message_recipients_message_id_user_id_unique`(`message_id`, `user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_as_ci;

ALTER TABLE `messages` ADD CONSTRAINT `messages_thread_id_foreign` FOREIGN KEY (`thread_id`) REFERENCES `messages`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;
ALTER TABLE `messages` ADD CONSTRAINT `messages_sender_id_foreign` FOREIGN KEY (`sender_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE RESTRICT;
ALTER TABLE `message_recipients` ADD CONSTRAINT `message_recipients_message_id_foreign` FOREIGN KEY (`message_id`) REFERENCES `messages`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;
ALTER TABLE `message_recipients` ADD CONSTRAINT `message_recipients_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;

-- แจ้งเตือนชนิดใหม่ kind message → subject_ref อ่าน message_id (uuid ของข้อความแรกในเรื่อง) ด้วย — เปิดอ่านเรื่อง = แจ้งเตือนของเรื่องนั้นอ่านแล้ว
ALTER TABLE `notifications`
    MODIFY COLUMN `subject_ref` VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_as_ci
        GENERATED ALWAYS AS (IF(JSON_VALID(`data`), COALESCE(
            JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.ticket_id')),
            JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.leave_id')),
            JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.vehicle_booking_id')),
            JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.loan_id')),
            JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.vpn_id')),
            JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.zoom_booking_id')),
            JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.repair_order_id')),
            JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.message_id'))), NULL)) STORED;
