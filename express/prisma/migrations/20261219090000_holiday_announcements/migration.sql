-- ไฟล์ประกาศวันหยุดบริษัท (รูป / PDF) ต่อชุดปฏิทินวันหยุด + ปี — ผู้ใช้ทุกคนกดดูได้, ผู้จัดการใช้อ่านเพื่อสร้างวันหยุด
CREATE TABLE `holiday_announcements` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `calendar_id` BIGINT NOT NULL,
    `year` SMALLINT NOT NULL,
    `path` VARCHAR(255) NOT NULL,
    `original_name` VARCHAR(255) NOT NULL,
    `mime` VARCHAR(100) NOT NULL,
    `size` INTEGER NOT NULL,
    `uploaded_by` BIGINT NULL,
    `created_at` DATETIME(0) NULL,

    INDEX `holiday_announcements_calendar_year_index`(`calendar_id`, `year`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_as_ci;

ALTER TABLE `holiday_announcements` ADD CONSTRAINT `holiday_announcements_calendar_id_foreign` FOREIGN KEY (`calendar_id`) REFERENCES `holiday_calendars`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;
ALTER TABLE `holiday_announcements` ADD CONSTRAINT `holiday_announcements_uploaded_by_foreign` FOREIGN KEY (`uploaded_by`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE RESTRICT;
