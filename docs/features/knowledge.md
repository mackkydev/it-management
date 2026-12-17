# คลังความรู้ (Knowledge)

> รายละเอียดที่ย้ายมาจาก CLAUDE.md — กฎกลางอยู่ที่ CLAUDE.md, ไฟล์นี้อ่านเมื่อทำงานในระบบนี้ (แก้ฟีเจอร์แล้วอัปเดตไฟล์นี้)

## คลังความรู้ (เมนู งานฝ่าย IT → คลังความรู้ (Knowledge) `/knowledge`)
- migration `20261220090000_knowledge_base`: `knowledge_articles` (title / `group_name` / `symptom` / `sections` JSON หัวข้อ+รายละเอียดแบบนโยบาย = ขั้นตอนการแก้ไข ≥ 1 ขั้น / soft delete `deleted_at`) + `knowledge_files` (ไฟล์ละ ≤ 10MB ≤ 10 ไฟล์ ตรวจชนิดจากเนื้อไฟล์ — script/log = txt, เก็บ `knowledge/{id}/`) — `routes/knowledge.ts`, เทสต์ `tests/knowledge.test.ts`
- กลุ่มของปัญหา = ข้อมูล Drop Down list `knowledge_group` (แท็บใน `/dropdowns`, เก็บข้อความ เปลี่ยนชื่อ = เรื่องเดิมตาม, ฟอร์มใช้ `OptionPicker` + เพิ่มด่วน)
- สิทธิ์ `knowledge.view` / `knowledge.manage` (ตั้งต้น admin) + ปุ่ม `btn:knowledge:create`; `GET /knowledge?search=&group=` (ทุกคำต้องพบที่เรื่อง/อาการ/กลุ่ม/ขั้นตอน, group `-` = ไม่ระบุกลุ่ม, meta `groups` จำนวนต่อกลุ่ม), `GET/POST/PUT/DELETE /knowledge/:id` (multipart `sections[i][title|body]`, `files[]`, `remove_file_ids[]`, audit `knowledge.*`), ไฟล์ `/files/knowledge/{id}/files/{fileId}`
- หน้าเว็บ: รายการการ์ด + ค้นหา/กรองกลุ่ม → `/knowledge/{id}` (ขั้นตอนใช้ `PolicySectionAccordion openAll`) / `/knowledge/new` / `/knowledge/{id}/edit` (`knowledge-form.tsx` — `PolicySectionsEditor labels` = ข้อความขั้นตอน)
