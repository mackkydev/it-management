# ลายเซ็น (user_signatures)

> รายละเอียดที่ย้ายมาจาก CLAUDE.md — กฎกลางอยู่ที่ CLAUDE.md, ไฟล์นี้อ่านเมื่อทำงานในระบบนี้ (แก้ฟีเจอร์แล้วอัปเดตไฟล์นี้)

## ลายเซ็น (user_signatures)
- โค้ดกลาง `express/src/services/signatures.ts`: ตรวจชนิดจากเนื้อไฟล์ → sharp (crop ขอบ, กว้าง ≤ 600px, PNG ใหม่ไม่มี metadata) → เก็บเข้ารหัส (`lib/file-crypt.ts`) ที่ `signatures/{user}/{uuid}.png.enc`
- ลายเซ็นใหม่ = อันเดิม `is_active=false` (ห้ามลบแถว/ไฟล์); ไฟล์ต้นฉบับส่งให้เจ้าของเท่านั้น — ใบแจ้งงานเก็บสำเนาของตัวเอง (`copySignatureTo` + audit `signature.used`)
- ใช้ลายเซ็นคนอื่นต้องมีสิทธิ์ `signature.use`; ทุกการอัปโหลด/เปลี่ยน/ลบ/นำไปใช้ลง `audit_logs`; JIT ของ API User ห้ามแตะลายเซ็น
- **บังคับลายเซ็นก่อนบันทึก/อนุมัติเอกสาร** = สวิตช์ `app_settings.require_signature` (หน้าตั้งค่าระบบ `signature-policy.tsx`, settings.manage = super_admin, audit `settings.require_signature`) — เปิดแล้วไม่มีลายเซ็นในโปรไฟล์ = 422 `eam.signature.required` ตอนแจ้งใบงาน (ยกเว้นเซ็นมาในคำขอ), อนุมัติใบงาน, ยื่นใบลา, อนุมัติใบลา (`requireSignature()` ใน services/signatures.ts; ไม่อนุมัติ/ส่งกลับ ไม่ตรวจ; ใบงานที่ระบบสร้างเองไม่ตรวจ; บันทึกผล/ปิดงานบังคับเซ็นในฟอร์มอยู่แล้ว) — `/auth/me` คืน `signature_required` + `has_signature` → `<SignatureNotice>` (`components/signature-notice.tsx`) เตือนในหน้าแจ้งงาน / ใบงานที่อนุมัติได้ / ขอลา / รออนุมัติลา
- เปิดบังคับลายเซ็น + ยังไม่มีลายเซ็นในโปรไฟล์ แล้ววาดลายเซ็นในเอกสาร (ฟอร์มแจ้งงาน — แสดง SignaturePad แทนแถบเตือน / บันทึกผล / อนุมัติผล) → `rememberDrawnSignature()` เก็บเป็นลายเซ็นโปรไฟล์ (source DRAW) ไว้ใช้ครั้งต่อไป
- ช่องวาดลายเซ็นในเอกสาร (`SignaturePad saveToProfile` — ฟอร์มแจ้งงาน / บันทึกผล / อนุมัติผล เมื่อผู้ใช้ยังไม่มีลายเซ็นในโปรไฟล์) มีปุ่ม "บันทึกเป็นลายเซ็นของฉัน" → `uploadSignature` (source DRAW) ไว้ใช้ครั้งต่อไป ไม่ขึ้นกับสวิตช์บังคับลายเซ็น
- `users.signature_path` เป็นคอลัมน์เดิม (ไม่ใช้แล้ว — คงไว้ตามกฎ additive)
