-- ย้อนกลับ (รันด้วย psql เอง) — หลังย้อน ไฟล์ dump ต้องกู้แบบ 2 รอบ (deploy/README.md หัวข้อ "กู้คืนข้อมูล")
ALTER FUNCTION eam_subject_ref(text) RESET search_path;
