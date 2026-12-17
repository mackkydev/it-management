# ห้องประชุม / รถ ตามสาขา (ขอบเขตต่อกลุ่ม)

> รายละเอียดที่ย้ายมาจาก CLAUDE.md — กฎกลางอยู่ที่ CLAUDE.md, ไฟล์นี้อ่านเมื่อทำงานในระบบนี้ (แก้ฟีเจอร์แล้วอัปเดตไฟล์นี้)

## ห้องประชุม / รถ ตามสาขา (ขอบเขตต่อกลุ่ม)
- `app_settings.booking_scope` = `{ meeting: { group: "branch"|"all" }, vehicle: { … } }` ตั้งที่ส่วนท้ายหน้า `/role-permissions` (`GET/PUT /booking-scope`, access.manage / access.groups = เฉพาะกลุ่มที่ต่ำกว่า) — ไม่ตั้ง = ทุกสาขา (เหมือนก่อนมีการตั้งค่า), ได้ขอบเขตกว้างสุดของทุกกลุ่ม, super_admin = all — โค้ดกลาง `express/src/services/booking-scope.ts`
- `branch` = เห็น/จองห้อง-รถของสาขาตัวเอง + ที่ใช้ร่วมกัน (`branch_id` NULL); จัดการ (เพิ่ม/แก้ห้อง-รถ, `meeting.manage_any`, จัดคิวรถ) ได้เฉพาะสาขาตัวเอง — ของที่ใช้ร่วมกันจัดการได้เฉพาะขอบเขต all (`canSeeBranch` / `canManageBranch` / `branchWhere`); นอกขอบเขต = 404, resource คืน `can_manage`
- การจองรถเก็บสาขาที่ขอใช้ `vehicle_bookings.branch_id` (เลือกรถ = สาขาของรถ, ไม่เลือก = สาขาที่เลือกดู/สาขาผู้จอง) → แจ้งเตือน `requested` / ตัวเลขเมนู / รายการจัดคิว = ผู้จัดคิวของสาขานั้น + ขอบเขต all (`dispatchersFor` = `managesWhere` เงื่อนไขเดียวกัน)
- **ห้องประชุม / จองรถ ล็อกที่สาขาของผู้ใช้** (`lockedBranch()` ใน `lib/booking.ts`): ผู้ใช้ที่มีสาขา (อยู่ในรายการ) = `selectedBranch()` คืนสาขาตัวเองเสมอ ไม่สน cookie, `<BranchFilter>` แสดงสาขาแบบ disabled + แม่กุญแจ; ผู้ใช้ไม่มีสาขา = เลือกได้ตามขอบเขต
- หน้าเว็บ: ขอบเขต all เลือกดูสาขาด้วย `<BranchFilter>` (อยู่ในแถวหัวข้อหน้า — `PageHeader` actions ข้างปุ่มจอง; `components/branch-filter.tsx`, จำใน cookie `eam_branch_meeting` / `eam_branch_vehicle`, ไม่ตั้ง = สาขาของผู้ใช้) — server อ่านผ่าน `selectedBranch()` / `branchQuery()` ใน `frontend/src/lib/booking-scope.ts` (หน้าและ server action ใช้ค่าเดียวกัน); ฟอร์มเพิ่มห้อง/รถใช้ `branchChoices()` (ตั้งต้น = สาขาผู้เพิ่ม)
