-- จองรถ: คืนรถ (บันทึกเลขไมล์สิ้นสุด = คืนรถ) + แจ้งเตือนเลยกำหนดคืนรถวันละครั้ง
ALTER TABLE `vehicle_bookings`
    ADD COLUMN `returned_at` DATETIME(0) NULL,
    ADD COLUMN `returned_by` BIGINT NULL,
    ADD COLUMN `overdue_notified_on` DATE NULL;

CREATE INDEX `vehicle_bookings_status_returned_at_end_on_index` ON `vehicle_bookings`(`status`, `returned_at`, `end_on`);

-- ข้อมูลเดิม: บันทึกเลขไมล์สิ้นสุดแล้ว = คืนแล้ว, ใช้งานจบก่อนวันนี้ (ก่อนมีการคืนรถ) = ถือว่าคืนแล้ว ไม่ขึ้นเลยกำหนด
UPDATE `vehicle_bookings`
   SET `returned_at` = COALESCE(`updated_at`, `created_at`, CURRENT_TIMESTAMP)
 WHERE `status` = 'confirmed' AND (`end_mileage` IS NOT NULL OR `end_on` < CURRENT_DATE);
