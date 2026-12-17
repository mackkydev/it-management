-- สิทธิ์พนักงานใหม่: ใบคำขออุปกรณ์สำนักงานและสิทธิ์การเข้าถึงข้อมูลในระบบ (FM-HRM-03) — access = ช่องติ๊กข้อ 2, items = ตารางข้อ 3
CREATE TABLE `onboarding_requests` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `doc_no` VARCHAR(40) NOT NULL,
    `employee_name` VARCHAR(200) NOT NULL,
    `position` VARCHAR(150) NULL,
    `department` VARCHAR(150) NULL,
    `branch_id` BIGINT NULL,
    `phone` VARCHAR(50) NULL,
    `work_start_date` DATE NULL,
    `access` JSON NOT NULL,
    `items` JSON NOT NULL,
    `it_signed_on` DATE NULL,
    `dept_signed_on` DATE NULL,
    `hr_signed_on` DATE NULL,
    `receiver_signed_on` DATE NULL,
    `created_by` BIGINT NULL,
    `updated_by` BIGINT NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,
    `deleted_at` DATETIME(0) NULL,

    UNIQUE INDEX `onboarding_requests_doc_no_unique`(`doc_no`),
    INDEX `onboarding_requests_deleted_at_created_at_index`(`deleted_at`, `created_at`),
    INDEX `onboarding_requests_branch_id_index`(`branch_id`),
    INDEX `onboarding_requests_created_by_index`(`created_by`),
    INDEX `onboarding_requests_updated_by_index`(`updated_by`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_as_ci;

ALTER TABLE `onboarding_requests` ADD CONSTRAINT `onboarding_requests_branch_id_foreign` FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`) ON DELETE SET NULL ON UPDATE RESTRICT;
ALTER TABLE `onboarding_requests` ADD CONSTRAINT `onboarding_requests_created_by_foreign` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE RESTRICT;
ALTER TABLE `onboarding_requests` ADD CONSTRAINT `onboarding_requests_updated_by_foreign` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE RESTRICT;
