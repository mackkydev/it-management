-- คลังความรู้ (Knowledge): เรื่อง + อาการ/รายละเอียด + ขั้นตอนการแก้ไข (sections แบบนโยบาย) + กลุ่มปัญหา (ข้อมูล Drop Down list knowledge_group เก็บเป็นข้อความ) + ไฟล์แนบ
CREATE TABLE `knowledge_articles` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `title` VARCHAR(200) NOT NULL,
    `group_name` VARCHAR(100) NULL,
    `symptom` TEXT NULL,
    `sections` JSON NOT NULL,
    `created_by` BIGINT NULL,
    `updated_by` BIGINT NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,
    `deleted_at` DATETIME(0) NULL,

    INDEX `knowledge_articles_group_name_index`(`group_name`),
    INDEX `knowledge_articles_deleted_at_index`(`deleted_at`),
    INDEX `knowledge_articles_created_by_index`(`created_by`),
    INDEX `knowledge_articles_updated_by_index`(`updated_by`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_as_ci;

CREATE TABLE `knowledge_files` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `article_id` BIGINT NOT NULL,
    `original_name` VARCHAR(255) NOT NULL,
    `path` VARCHAR(255) NOT NULL,
    `mime` VARCHAR(100) NOT NULL,
    `size` INTEGER NOT NULL,
    `uploaded_by` BIGINT NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    INDEX `knowledge_files_article_id_index`(`article_id`),
    INDEX `knowledge_files_uploaded_by_index`(`uploaded_by`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_as_ci;

ALTER TABLE `knowledge_articles` ADD CONSTRAINT `knowledge_articles_created_by_foreign` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE RESTRICT;
ALTER TABLE `knowledge_articles` ADD CONSTRAINT `knowledge_articles_updated_by_foreign` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE RESTRICT;
ALTER TABLE `knowledge_files` ADD CONSTRAINT `knowledge_files_article_id_foreign` FOREIGN KEY (`article_id`) REFERENCES `knowledge_articles`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;
ALTER TABLE `knowledge_files` ADD CONSTRAINT `knowledge_files_uploaded_by_foreign` FOREIGN KEY (`uploaded_by`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE RESTRICT;
