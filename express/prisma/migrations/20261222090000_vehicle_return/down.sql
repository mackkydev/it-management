-- ย้อนกลับ: ลบคอลัมน์คืนรถ / แจ้งเตือนเลยกำหนด (เลขไมล์สิ้นสุดคงอยู่)
DROP INDEX `vehicle_bookings_status_returned_at_end_on_index` ON `vehicle_bookings`;
ALTER TABLE `vehicle_bookings`
    DROP COLUMN `returned_at`,
    DROP COLUMN `returned_by`,
    DROP COLUMN `overdue_notified_on`;
