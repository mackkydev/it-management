-- ย้อนกลับ: subject_ref กลับเป็นแบบไม่อ่าน message_id แล้วลบตารางข้อความ (สิทธิ์ messages.* คงไว้ได้)
ALTER TABLE `notifications`
    MODIFY COLUMN `subject_ref` VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_as_ci
        GENERATED ALWAYS AS (IF(JSON_VALID(`data`), COALESCE(
            JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.ticket_id')),
            JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.leave_id')),
            JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.vehicle_booking_id')),
            JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.loan_id')),
            JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.vpn_id')),
            JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.zoom_booking_id')),
            JSON_UNQUOTE(JSON_EXTRACT(`data`, '$.repair_order_id'))), NULL)) STORED;
DROP TABLE IF EXISTS `message_recipients`;
DROP TABLE IF EXISTS `messages`;
