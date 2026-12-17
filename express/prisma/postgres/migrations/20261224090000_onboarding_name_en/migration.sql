-- สิทธิ์พนักงานใหม่: ชื่อ - สกุลภาษาอังกฤษ — คู่กับ migration MySQL ชื่อเดียวกัน
ALTER TABLE "onboarding_requests" ADD COLUMN "employee_name_en" CITEXT;
