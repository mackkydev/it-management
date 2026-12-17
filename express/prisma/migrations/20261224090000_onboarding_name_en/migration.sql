-- สิทธิ์พนักงานใหม่: ชื่อ - สกุลภาษาอังกฤษ (แสดงเหนือชื่อภาษาไทยในแบบฟอร์ม FM-HRM-03)
ALTER TABLE `onboarding_requests` ADD COLUMN `employee_name_en` VARCHAR(200) NULL AFTER `employee_name`;
