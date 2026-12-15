-- PostgreSQL อย่างเดียว (ฝั่ง MySQL ไม่มีฟังก์ชันนี้ — คอลัมน์ GENERATED ใช้นิพจน์ตรงๆ)
-- pg_restore ตั้ง search_path ว่าง แล้วคำนวณ notifications.subject_ref ใหม่ตอนใส่ข้อมูล
-- eam_subject_ref อ้างชนิด citext โดยไม่ระบุ schema จึงกู้ไฟล์ dump ไม่ได้ — ให้ฟังก์ชันกำหนด search_path ของตัวเอง
-- หมายเหตุ: CREATE OR REPLACE FUNCTION ครั้งต่อไปจะล้างค่านี้ ต้องใส่ SET search_path = pg_catalog, public ในนิยามใหม่ด้วย
ALTER FUNCTION eam_subject_ref(text) SET search_path = pg_catalog, public;
