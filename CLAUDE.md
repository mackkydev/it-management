# IT-SYSTEM — กฎการพัฒนา (Claude Code)

ระบบงานฝ่าย IT (ใบแจ้งงาน IT, คลังบัญชี/รหัสผ่าน, สัญญา vendor, สินทรัพย์ IT):
**Next.js 16 (App Router) + Express.js 5 API + PostgreSQL 18** (MySQL 8.4 เป็นทางเลือก) — รันบน Docker (`docker compose up -d`)
- Container: `it_express` (8020, API + scheduler), `it_pgsql` (5434, db `it_system`, user `it_app`), `it_adminer` (8081); profile `mysql`: `it_mysql` (3308), `it_phpmyadmin` (8082)
- หน้าเว็บบนเครื่องจริง = container `it_frontend` (profile `web`: `docker compose --profile web up -d --build`, `frontend/Dockerfile` แบบ Next.js standalone เมื่อ `NEXT_OUTPUT=standalone`) — เครื่องพัฒนาใช้ `npm run dev` ตามเดิม
- **ฐานข้อมูลใน compose ตั้งต้น = PostgreSQL 18** (`it_pgsql`, 127.0.0.1:5434, volume `it_pgsql`, `docker/pgsql/init.sh`) — schema/migration แยกชุดที่ `express/prisma/postgres/` (ข้อความเป็น citext), driver `src/db-postgres.ts` แปลง SQL แบบ MySQL ให้ — รายละเอียด/ข้อห้ามใน `express/prisma/postgres/README.md`; MySQL = ทางเลือก (`IT_DB_CLIENT=mysql`, `IT_DB_HOST=mysql`, `IT_DB_PORT=3306`, `COMPOSE_PROFILES=mysql` — คำสั่งที่ใส่ `--profile` เองต้องใส่ `--profile mysql` ด้วย) และยังเป็นต้นแบบของ schema/SQL/เทสต์: โค้ดที่รันบนเครื่อง (`express/.env`, `npm test`) ยังตั้งต้นเป็น MySQL → เปิดก่อนด้วย `docker compose --profile mysql up -d mysql`
- ฐานเดิมเก็บเป็นสำรอง ไม่ใช้งานแล้ว: PostgreSQL (profile `legacy-postgres`, volume `it-system_it_pg` — ย้ายมา MySQL 2026-10-05), MariaDB (profile `legacy-mariadb`, volume `it-system_it_db`)
- ชื่อภายในเดิมที่ตั้งใจคงไว้: cookie `eam_*`, prefix ข้อความ `eam.*`, `EAM_TOKEN_TTL_MINUTES`
- **ตั้งแต่ 2026-10-04 ใช้ Express อย่างเดียว** — ถอด Laravel (`backend/`, `it_api`) ออกแล้ว (ดูโค้ดเดิมจาก git history) ห้ามสร้างกลับมา
- ไฟล์แนบ/ลายเซ็น/ไฟล์ license อยู่ที่ `storage/private` (mount เป็น `/data/private` ใน container, ไม่ขึ้น git — ต้องสำรองแยก)
- ผู้ใช้ 2 แบบ (`users.type`): `LOCAL` (ผู้ใช้เดิมทั้งหมด, login อีเมล+รหัสผ่าน) / `API` (ผู้ใช้จาก REST API ต้นทาง — ไม่เก็บรหัสผ่าน, `connection_id`+`external_id`) — CHECK ใน DB บังคับ; rollback ด้วยมือ: `prisma/migrations/20261004120000_add_api_users_and_permissions/down.sql`
- ตำแหน่ง/ระดับ (`users.role`): `super_admin` (ผู้ดูแลระบบสูงสุด) > `admin` (ผู้ดูแลระบบ) > `executive` (ผู้บริหาร) > `division_manager` (ผู้จัดการฝ่าย) > `manager` (ผู้จัดการแผนก) > `viewer` (พนักงาน) + `auditor` (ผู้ตรวจสอบ อ่านอย่างเดียว — นอกลำดับ) — migration `20261119090000_executive_role`, ผู้ใช้ LOCAL และ API เป็นได้ทุกตำแหน่ง (ตำแหน่ง `it_staff` เลิกใช้ ตั้งแต่ migration `20261012090000_permission_groups`)

## ทั่วไป
- ตอบผู้ใช้เป็นภาษาไทย; โค้ด/ชื่อตัวแปรเป็นภาษาอังกฤษ
- แก้เฉพาะขอบเขตที่ขอ + ไฟล์ที่เกี่ยวข้องโดยตรง; ปัญหานอกขอบเขตให้รายงาน ไม่แก้เอง
- ไฟล์ที่มีภาษาไทย ห้ามใช้ PowerShell `Get-Content`/`Set-Content` แก้ไข — ใช้ Read/Edit/Write
- **เปิดเอกสารใน modal เสมอ ห้ามเปิด tab ใหม่** (PWA ไม่มีแถบ tab จึงกลับมาที่แอปไม่ได้): ไฟล์แนบ/รูป/หน้าพิมพ์ในระบบ ใช้ `<DocumentLink>` (`components/document-viewer.tsx` — `name` = ชื่อไฟล์, `kind="image"` = รูป, `kind="page"` + `title` = หน้าพิมพ์ เช่น `/leave-print/…`) หรือ `<PrintModal>` เมื่อแสดงเอกสารในหน้าเดียวกัน — ESLint `no-restricted-syntax` กัน `target="_blank"` กับ `/files`, `/policy-print`, `/leave-print`; `target="_blank"` ใช้ได้เฉพาะลิงก์ออกเว็บภายนอก (ZOOM, แผนที่, หน้าจัดการของระบบอื่น); หน้าพิมพ์ใหม่ต้องเพิ่ม path ใน `FRAMABLE` (`src/proxy.ts`) และ `next.config.ts` ไม่งั้นฝังในกล่องไม่ได้
- **ขนาดตัวอักษรต้องขยายตามการตั้งค่าของผู้ใช้ ทุกอย่างในเว็บรวมเมนู** (เล็ก = ขนาดเดิม / กลาง / ใหญ่ — `prefs.textSize`, cookie `eam_text_size`, `<html data-text-size>`, ตัวแปร `--text-*` ใน `globals.css`): ใช้ class `text-3xs` (10px) / `text-2xs` (11px) / `text-xs` ขึ้นไป ห้าม `text-[11px]` (ESLint กันไว้) หรือ `font-size` แบบ px/rem ตายตัว; กล่องที่มีข้อความอย่าล็อกความสูงตายตัวจนตัวอักษรใหญ่ล้น; ยกเว้นเอกสารที่พิมพ์ = คงขนาดเดิม (`.text-size-fixed` ใน `PrintDocument`, แบบฟอร์มเต็มแผ่นใช้หน่วย pt)
- **Tooltip ใช้ `<Tooltip>` (`components/tooltip.tsx`) และแสดงด้านบนเสมอ** — ไม่มีตัวเลือกตำแหน่ง (ชิดขอบบนจนไม่มีที่ = ลงด้านล่างเอง, เลื่อนซ้าย-ขวาไม่ให้ล้นจอเอง), ห้ามใช้ attribute `title` ของ HTML เป็น tooltip; ปุ่มไอคอนอย่างเดียวใช้ `btn.icon` + ครอบ `<Tooltip>` + ใส่ `aria-label`
- **ทุกหน้าที่พิมพ์หรือเรียกดูเอกสารต้องใช้เทมเพลตกลาง `components/document-template.tsx` ห้ามออกแบบเอง** (หน้าตาตามหน้ารายชื่อผู้ยอมรับนโยบาย): กล่อง = หัวข้อ + ปุ่มปิด (`DocumentModal`), แถวเครื่องมือ = คำแนะนำซ้าย + ปุ่มขวา (`DocumentToolbar` / `PrintToolbar`), กระดาษขาวบนพื้น `bg-canvas`; หน้าเอกสาร A4 ใหม่ครอบด้วย `<PrintDocument>` แล้วเปิดผ่าน `<DocumentLink kind="page">`, แบบฟอร์มเต็มแผ่นใช้ `<PrintModal>` — ESLint กันการเรียก `window.print()` นอกเทมเพลต
- **เอกสารที่พิมพ์หรือบันทึก PDF ต้องไม่มีวันเวลา ชื่อหน้า หรือ URL ที่เบราว์เซอร์ใส่เอง แสดงได้เฉพาะเลขหน้า**: ตั้งหน้ากระดาษจาก `lib/print-page.ts` ซึ่งเทมเพลตกลางใส่ให้แล้ว — `DOCUMENT_PRINT_CSS` = เอกสารยาวหลายหน้า (ขอบ 15mm + เลขหน้ากึ่งกลางล่าง), `SHEET_PRINT_CSS` = แบบฟอร์มเต็มแผ่น 1 แผ่น (ไม่มีขอบ ไม่มีเลขหน้า เพราะจะล้นไปหน้าใหม่); ESLint กันการเขียน `@page` เอง; ต้องประกาศกล่องขอบกระดาษว่างครบทุกตำแหน่ง ไม่งั้น Chrome/Edge ยังใส่ชื่อหน้า (ต้องใช้ Chrome/Edge 131 ขึ้นไป)
- หลังแก้ ต้องผ่าน: `npm test` + `npx tsc --noEmit` (ใน `express/`), `npm run lint`, `npx tsc --noEmit`, `npm run build` (ใน `frontend/`)

## การถามผู้ใช้ (ลดการรอคำตอบ)
- เรื่องที่มีทางเลือก "แนะนำ" ชัดเจนและย้อนกลับได้ (ชื่อ, รูปแบบ UI, ค่าเริ่มต้น, โครงสร้างโค้ด) → **เลือกตัวที่แนะนำแล้วทำต่อทันที ไม่ต้องถาม** แล้วแจ้งในสรุปว่าเลือกอะไร
- ถามและรอคำตอบเฉพาะเรื่องที่ย้อนกลับยากหรือกระทบภายนอก: ลบข้อมูลจริง, push/deploy, เปลี่ยน secret/สิทธิ์, ค่าใช้จ่าย, ความกำกวมที่ทำให้งานผิดทั้งหมด
- (Claude หยุดรอเมื่อถามคำถาม — ไม่มีการนับเวลาแล้วเลือกเอง จึงต้องเลี่ยงการถามตั้งแต่แรกตามกฎข้อบน)

## งานค้าง / ทำงานต่ออัตโนมัติ
- คิวงานค้างอยู่ที่ `.claude/pending-work.md` — งานตั้งเวลา `it-system-resume-pending-work` (ทุก 1 ชม. ขณะเปิดแอป Claude) ทำต่อทีละรายการ
- ถ้างานยังไม่เสร็จแล้วต้องหยุด (เช่น ใกล้ชน limit โควตา, รอผู้ใช้ตอบ) ให้เขียนสิ่งที่เหลือเป็น `- [ ]` ในคิวก่อนจบ
  พร้อมรายละเอียดครบในตัว (ไฟล์ที่เกี่ยวข้อง, ทำถึงไหนแล้ว, เกณฑ์ว่าเสร็จ) — รอบตั้งเวลาไม่เห็นบทสนทนาเดิม
- รอบที่รันจากการตั้งเวลา: ไม่มี `- [ ]` → จบทันที; ห้าม commit/push/deploy/ลบข้อมูลจริง; สิ่งที่ต้องให้ผู้ใช้ตัดสินใจ → ทำเครื่องหมาย `- [!]` แล้วข้าม

## ประหยัด token (บังคับ)
- **CLAUDE.md เก็บเฉพาะกฎที่ใช้ทุกงาน** — รายละเอียดฟีเจอร์อยู่ที่ `docs/features/<ระบบ>.md` (สารบัญด้านล่าง); แก้ฟีเจอร์แล้วอัปเดตไฟล์ของระบบนั้นเท่านั้น **ห้ามเพิ่มรายละเอียดฟีเจอร์ลง CLAUDE.md** (แก้ CLAUDE.md = ไฟล์ถูกโหลดใหม่ทั้งไฟล์เข้าบทสนทนา); แก้ CLAUDE.md เฉพาะเมื่อมีกฎใหม่ที่ใช้ทุกงาน
- อัปเดตเอกสาร (`docs/features/*`) **ครั้งเดียวตอนจบชุดงาน** (ก่อนสรุป/ก่อน commit) ไม่ใช่ทุกการแก้เล็กๆ ระหว่างทาง
- งานใหม่ที่ไม่เกี่ยวกับงานเดิมในเซสชัน → แนะนำผู้ใช้เปิดเซสชันใหม่ (หรือ `/compact`) ก่อนเริ่ม; บทสนทนายาวมากแล้ว (หลายฟีเจอร์ในเซสชันเดียว) → แนะนำ `/compact` ตอนจบงาน
- หาโค้ด: ดูสารบัญ `docs/features/` + ชื่อไฟล์/route ที่ระบุไว้ก่อน แล้วใช้ Grep เจาะจง — ไม่ไล่อ่านทั้งโฟลเดอร์; อ่านไฟล์ใหญ่เฉพาะช่วงบรรทัดที่ต้องใช้ (`offset`/`limit`), ไม่อ่านซ้ำไฟล์ที่เพิ่งอ่าน/แก้
- ผลลัพธ์คำสั่ง: เทสต์ = ให้เหลือแค่สรุป (`npx vitest run <ไฟล์> 2>&1 | grep -E "Tests |FAIL|AssertionError|Expected|Received"`), ชุดเต็ม (`npm test`) รันเบื้องหลังเขียนลงไฟล์แล้ว grep สรุป; build/lint ใช้ `| tail -20` หรือกรองเฉพาะ error; ห้ามพิมพ์ log/ข้อมูลยาว (buffer, JSON ทั้งก้อน, diff ทั้งไฟล์) ออกมาตรงๆ
- เทสต์ระหว่างพัฒนา = รันเฉพาะไฟล์ที่เกี่ยวข้อง; ชุดเต็มรันครั้งเดียวตอนจบงาน (อย่ารันพร้อม `docker compose build` — หน่วยความจำไม่พอแล้วล้มทั้งชุด)
- ภาพหน้าจอ / รูป: ใช้เมื่อต้องตรวจหน้าตาจริงเท่านั้น, ตรวจข้อความใช้ `get_page_text` / `read_page` แทน, ซูมเฉพาะส่วน (`zoom` + `scale`)
- งานค้นหาวงกว้าง (หลายโฟลเดอร์/หลายระบบ) ใช้ subagent (`Explore`) ให้สรุปผลกลับมา แทนการอ่านเองทั้งหมดในบทสนทนาหลัก

## กฎร่วมที่ดึงมาจากหัวข้อฟีเจอร์
- วันที่แสดงและกรอกเป็น **dd/MM/yyyy** (ไทย = พ.ศ., อังกฤษ = ค.ศ.) — แสดงผลใช้ `fmt.date/dateTime`, ช่องกรอกใช้ `<DateInput>` (`components/date-input.tsx` — พิมพ์ได้ + ปฏิทินป๊อปอัปในตัว) **ห้ามใช้ `<input type="date">` หรือสร้าง date picker เอง**; API ยังรับส่ง `YYYY-MM-DD`
- Dropdown ทุกที่ใช้ `<AppSelect>` (`components/app-select.tsx` — รายการลอย ตัวที่เลือกพื้นจาง + เครื่องหมายถูก, คีย์บอร์ด, ค้นหาเมื่อรายการ > 8) **ห้ามใช้ `<select>` ตรงๆ หรือสร้าง dropdown เอง**; ใส่ `<option>` เป็น children หรือส่ง `options` ได้, `onChange` รับ handler เดิมของ `<select>` ได้, ฟอร์ม GET ใช้ `name` + `defaultValue` (ส่งค่าผ่าน hidden input); กล่องลอยใหม่ใช้ `useFloating`/`useDismiss` จาก `components/floating.ts`
- ปุ่มส่งออก Excel ใช้ `<ConfirmDownload>` (`components/confirm-download.tsx` — ถามยืนยันก่อนดาวน์โหลด) และการนำเข้า Excel ต้องถาม `confirm(t("common.confirmImport", …))` ก่อนอัปโหลด — **ยกเว้นลิงก์ไฟล์ template ใช้ `<a>` ปกติ**
- กล่องยืนยัน/แจ้งเตือนใช้ `useConfirm()` / `useAlert()` (`components/dialog-provider.tsx` — `if (!(await confirm(msg))) return;`) **ห้ามใช้ `window.confirm` / `alert` / `prompt`**; ช่องรหัสผ่านใช้ `<PasswordInput>` (`components/password-input.tsx` — มีปุ่มกดดูรหัส) **ห้ามใช้ `<input type="password">` ตรงๆ**
- ตรวจสิทธิ์ด้วย `can(user, "key")` (Express — middleware auth โหลด `user.perms` ทุก request) / `has(user, "key")` (frontend จาก `/auth/me.permissions`, กลุ่มจาก `/auth/me.groups`) **ห้ามเช็ค role/flag ตรงๆ เพื่อให้สิทธิ์**
- เพิ่มสิทธิ์ใหม่: เพิ่มใน `PERMISSIONS` พร้อม `module`/`action`/`defaults` — `ensurePermissions()` (ตอน start server / seed / เทสต์) สร้าง key ใหม่ + สิทธิ์ตั้งต้น **ไม่แตะ key เดิมและการกำหนดสิทธิ์ที่ admin ปรับไว้**; แยก key เดิม = ใส่ `from` (คัดลอกการกำหนดสิทธิ์ของ key เดิมทั้งกลุ่มและรายคน)
- key เมนู = `href` ของเมนูใน `components/shell/nav.ts`, key ปุ่ม = `btn:<หน้า>:<ปุ่ม>` (**ห้ามมีจุด** — validator ของ API ใช้จุดแยก path)
- เพิ่มเมนูใหม่: ใส่ใน `NAV` พร้อม `visible` ตาม permission key แล้วจะขึ้นในหน้าสิทธิ์อัตโนมัติ; เพิ่มปุ่มใหม่: เพิ่มใน `BUTTONS` (ระบุ `page` = ชื่อเมนูของหน้า — หน้าสิทธิ์จัดกลุ่มตามนี้ เรียงตามลำดับในรายการ) แล้วครอบปุ่มด้วย `(await getAccess())("btn:...")` — ปุ่มใน client component ส่งเป็น prop (เช่น `canBook`, `canAddEvent`) ให้ซ่อนทางลัดที่ทำสิ่งเดียวกันด้วย (คลิกขวา / ดับเบิลคลิก / คลิกช่องว่าง)
- เป็นการซ่อนเพิ่มจากสิทธิ์เดิมเท่านั้น — สิทธิ์จริงต้องตรวจที่ API เสมอ
- **กฎตัวเลขแจ้งเตือน (ใช้กับเมนูใหม่ทุกเมนู)**: เรื่องที่ต้องให้คนจัดการ (รออนุมัติ / กำลังจะหมดอายุ / ต้องเพิ่มข้อมูล ฯลฯ) ต้องมีตัวเลขที่**เมนู** (`GET /menu-badges` key = href — `menu-badges.tsx` แสดงตาม href อัตโนมัติ) **และที่แท็บ**ของหน้านั้น (ป้ายแดง `bg-danger-500` ตัวเลขเดียวกัน) — นับเฉพาะผู้ที่จัดการได้ และหายเมื่อจัดการแล้ว; ตอนนี้: `/assets` สินทรัพย์ที่ต้องเพิ่ม (assets.create — `missingAssetCount`), `/licenses` กำลังจะหมดอายุ (assets.update — `expiringLicenseCount`), `/contracts` ใกล้หมดอายุ (contracts.update — `expiringContractCount`)
- ทุกการเปลี่ยนสิทธิ์/การตั้งค่า/การผูกบัญชีต้องลง `audit_logs` (ใช้ `audit()` — ตัด key ที่เป็น secret ให้อัตโนมัติ)
- ผู้ตรวจสอบ (`auditor`) อ่านอย่างเดียว: **endpoint ใหม่ที่เป็น GET ห้ามเขียนข้อมูล** (รายละเอียดใน `docs/features/permissions.md`)

## รายละเอียดรายระบบ (อ่านเฉพาะไฟล์ที่เกี่ยวกับงาน — `docs/features/`)
- ก่อนแก้ระบบใด ให้อ่านไฟล์ของระบบนั้นก่อน; แก้ฟีเจอร์แล้วอัปเดตไฟล์นั้น (ไม่ต้องแก้ CLAUDE.md นอกจากเป็นกฎใหม่ที่ใช้ทุกงาน)
- `docs/features/permissions.md` — สิทธิ์ (กลุ่ม/รายข้อ/ขอบเขตสาขา/auditor/ฟอร์มผู้ใช้/แผนก-ฝ่าย/Drop Down) + การมองเห็นเมนู/ปุ่ม
- `docs/features/tickets-assets.md` — ใบแจ้งงาน (สายอนุมัติ, ขั้นตอน, บันทึกผล, คิว IT, ตัวเลขเมนู) + สินทรัพย์ / License / ซอฟต์แวร์บนเครื่อง
- `docs/features/fixed-assets.md` — Fixed Assets จาก STEC SyteLine
- `docs/features/api-users.md` — API User (login ผ่าน REST API ต้นทาง) + audit_logs / IP ผู้ใช้
- `docs/features/signatures.md` — ลายเซ็น (user_signatures)
- `docs/features/security.md` — ความปลอดภัย (2FA, นโยบายรหัสผ่าน, นโยบายการใช้งาน, CSP) + เปิดดูข้อมูลลับ
- `docs/features/kpi.md` — KPI ฝ่าย IT
- `docs/features/vpn.md` — ยืม VPN
- `docs/features/calendar-leave.md` — ปฏิทิน / การลา / วันหยุดบริษัท
- `docs/features/meeting-rooms.md` — ห้องประชุม
- `docs/features/vehicles.md` — จองรถ
- `docs/features/booking-scope.md` — ห้องประชุม / รถ ตามสาขา (ขอบเขตต่อกลุ่ม)
- `docs/features/zoom.md` — จอง ZOOM
- `docs/features/repair-orders.md` — รายการส่งซ่อม + Vendor
- `docs/features/knowledge.md` — คลังความรู้ (Knowledge)
- `docs/features/onboarding.md` — สิทธิ์พนักงานใหม่ (FM-HRM-03)
- `docs/features/loans.md` — ยืมอุปกรณ์ IT (โน้ตบุ๊ก)
- `docs/features/dashboard.md` — Dashboard + ประกาศข่าวสาร

## เวอร์ชันโปรแกรม (หน้า /about)
- แหล่งเดียว: `frontend/src/lib/changelog.ts` — ระหว่างพัฒนาคงไว้ที่ **1.0.0** ห้ามเพิ่ม release/รายการทุกครั้งที่แก้; ออกเวอร์ชันจริงครั้งถัดไป (เมื่อผู้ใช้สั่ง) = เพิ่ม release ไว้บนสุดของ `CHANGELOG` (th/en ทุกบรรทัด) แล้ว `APP_VERSION` เปลี่ยนตาม
- ป้าย `vX.Y.Z` ข้างชื่อระบบ (คลิกไป /about) + จุดแดง "ใหม่" เฉพาะผู้ใช้ที่เคยใช้เวอร์ชันก่อนหน้า จนกว่าจะเปิด /about (จำใน localStorage; เปิดครั้งแรกจำเวอร์ชันปัจจุบันเงียบๆ ไม่แจ้ง)

## API (Express)
- endpoint อยู่ใต้ `/api/v1` (`express/src/routes`), ข้อความ th/en ที่ `express/src/lib/i18n.ts` ตาม `Accept-Language`
- ข้อมูล audit (เช่น `asset_movements`, `audit_logs`) ห้ามแก้/ลบผ่าน API; ลบข้อมูลหลักใช้ soft delete หรือบังคับปิดใช้งานแทนถ้ามีประวัติ
- **โครงสร้างฐานข้อมูลเป็นของ Prisma migrations** (`express/prisma/`) — เพิ่ม/แก้ตาราง: แก้ `schema.prisma` → `npm run db:migrate -- --name <ชื่อ>` (ใน `express/`)
  - เพิ่มแบบ additive เท่านั้น (ไม่ลบ/เปลี่ยนชื่อ/เปลี่ยนชนิดคอลัมน์เดิม) และใส่ `down.sql` สำหรับย้อนกลับ — ทดสอบกับสำเนาฐานจริงก่อน
  - ห้ามแก้ไฟล์ migration ที่ deploy แล้ว — สร้าง migration ใหม่เสมอ; ข้อมูลตั้งต้นอยู่ที่ `express/src/cli/seed.ts`
  - Prisma ใช้จัดการ schema เท่านั้น — API เรียกฐานข้อมูลผ่าน mysql2 (`src/db.ts`) เพิ่มคอลัมน์แล้วต้องแก้ query/resource ที่เกี่ยวข้องด้วย
  - migration ที่ Prisma สร้างใส่ `COLLATE utf8mb4_unicode_ci` — **ต้องแก้เป็น `utf8mb4_0900_as_ci`** ก่อน deploy (unicode_ci/ai_ci ถือว่า "ขาย" = "ข่าย")
  - MySQL ห้าม CHECK บนคอลัมน์ที่ FK มี referential action (Prisma ตั้ง `ON UPDATE CASCADE` เป็นค่าตั้งต้น — ใส่ `onUpdate: Restrict`)
  - **ทุก migration ต้องมีคู่ฝั่ง PostgreSQL**: `npm run db:pg:schema` แล้ว `DB_CLIENT=postgres DB_PORT=5434 npm run db:migrate -- --name <ชื่อเดียวกัน>` (+ SQL ที่เขียนเอง เช่น CHECK/GENERATED เขียนแบบ PostgreSQL) — ขั้นตอนใน `express/prisma/postgres/README.md`
- SQL ใน Express เป็น MySQL 8.4: placeholder `?` (db.ts escape ให้ — array = รายการสำหรับ `IN (?)`, object = JSON),
  session ใช้ `ANSI_QUOTES` → ชื่อคอลัมน์ใช้ `"..."` และ**ต้องครอบคำสงวน** เช่น `"key"`, `"group"`, `"before"`, `"after"` (หลัง `alias.` ไม่ต้อง), ข้อความใช้ `'...'` เท่านั้น,
  ค้นหาข้อความใช้ `LIKE` + `likeEscape()` (collation ไม่สนตัวพิมพ์อยู่แล้ว), JSON ใช้ `JSON_EXTRACT`/`->>'$.x'`/`JSON_CONTAINS`/`JSON_TABLE`,
  upsert ใช้ `INSERT ... AS new ON DUPLICATE KEY UPDATE col = new.col`, ค่าว่างเทียบกันใช้ `<=>`, lock ตามชื่อใน transaction ใช้ `lockNamed()`,
  นิพจน์ boolean ใน SELECT (เช่น `EXISTS(...)`, `x IS NULL`) คืน 1/0 ไม่ใช่ true/false (คอลัมน์ BOOLEAN คืน true/false — บน PostgreSQL คืน true/false ทั้งคู่ จึงใช้แบบ truthy ห้าม `=== 1`), ตรวจรูปแบบ uuid ด้วย `isUuid()` ก่อน query คอลัมน์ uuid
  SQL ต้องรันได้บน PostgreSQL ด้วย: ห้าม `UPDATE … JOIN` / `DELETE a FROM a JOIN` / `UPDATE … ORDER BY LIMIT` / `SET alias.col` / `IF()` / `SUM(เงื่อนไข)` — ใช้ subquery / `CASE WHEN` แทน (รายการเต็มใน `express/prisma/postgres/README.md`); เทสต์บน PostgreSQL: `DB_CLIENT=postgres DB_PORT=5434 npm test`
- **ประสิทธิภาพ (รองรับข้อมูล/ผู้ใช้ที่โตขึ้น)** — migration `20261114090000_performance_indexes`
  - ห้ามครอบคอลัมน์ด้วยฟังก์ชันใน WHERE (`YEAR(col)`, `DATE_FORMAT(col)`, `DATE(CONVERT_TZ(col…))`, `CAST(id AS CHAR)`, `LOWER(email)`) — แปลงค่าฝั่งพารามิเตอร์เป็นช่วงแทน (เช่น `yearRange()` ใน routes/calendar.ts, ขอบวันเวลาไทย → UTC ด้วย `CONVERT_TZ(CAST(? AS DATETIME), tz, '+00:00')`); collation `utf8mb4_0900_as_ci` ไม่สนตัวพิมพ์อยู่แล้ว เทียบ `email = ?` ตรงๆ
  - "ของฉันในฐานะผู้รับงาน หรือผู้ร่วมดำเนินการ" ใช้ `UNION` ของสองส่วน (assignee_id / it_ticket_helpers.user_id) แทน `OR EXISTS` (ดู menu-badges `/it/tickets`, dashboard)
  - แจ้งเตือน: `notifications.subject_ref` = คอลัมน์ GENERATED STORED จาก data (ticket_id / leave_id / vehicle_booking_id / loan_id / vpn_id / zoom_booking_id / repair_order_id — ห้ามเขียนค่าเอง) + index (subject_ref, read_at) — ค้น/ปิดแจ้งเตือนของเรื่องใดให้ใส่ `subject_ref = ?` คู่กับเงื่อนไข JSON เสมอ (`markNoticesRead`); payload แจ้งเตือนใหม่ต้องมีรหัสเรื่องได้ฟิลด์เดียว (ถ้าเพิ่มชนิดใหม่ = เพิ่มฟิลด์ใน migration ใหม่ของคอลัมน์นี้); `notifyUsers` insert หลายผู้รับในคำสั่งเดียว
  - `/sync/version` (หน้าเว็บถามทุก 10 วินาทีต่อแท็บ) = ตัวนับ `sync_versions` ที่ API เพิ่มหลังบันทึกตารางใน `SYNC_TABLES` (`onCommittedWrite` ใน db.ts — ใน transaction แจ้งหลัง commit) + ลายนิ้วมือแบบนับแถวที่คำนวณใหม่ไม่เกินทุก 5 นาที (จับการแก้นอก API) + จำนวนแจ้งเตือนของผู้ใช้ — **ห้ามกลับไปนับทุกตารางทุกครั้ง**; ตารางใหม่ที่หน้าจอต้องอัปเดตทันที = เพิ่มใน `SYNC_TABLES`; หน้าเว็บหน่วงการโหลดใหม่แบบสุ่ม ≤ 2 วินาที (`REFRESH_JITTER_MS` ใน live-refresh.tsx)
  - ค่าที่อ่านซ้ำใน request เดียว (app_settings / สวิตช์วันหมดอายุสิทธิ์) ใช้ `cached()` จาก `lib/request-cache.ts` (อ่านครั้งเดียวต่อ request, `putSetting` ล้างให้) — ไม่มี cache ข้าม request; `personal_access_tokens.last_used_at` บันทึกไม่เกินนาทีละครั้ง
  - ขนาด connection pool = `DB_POOL_SIZE` (ตั้งต้น 10)
- ค่า env อยู่ใน `express/.env`
- **ล้างใบแจ้งงานทั้งหมดเพื่อทดสอบใหม่** = `npm run tickets:reset` (ใน `express/` — ไม่ใส่ `-- --yes` = ดูอย่างเดียว; container `node dist/cli/reset-tickets.js --yes`, NODE_ENV=production ต้องเพิ่ม `--allow-production`) — `src/cli/reset-tickets.ts`: ใบแจ้งงานทุกใบ (+ cascade) / รายการส่งซ่อม / ZOOM ที่มีใบงาน / คำขอ VPN ที่ยังไม่มอบ / แจ้งเตือนของเรื่องเหล่านั้น, คืนสถานะสินทรัพย์ที่ค้าง in_repair, คง audit_logs (+ audit `tickets.reset`); สำรองแถวเป็น JSON + ย้ายโฟลเดอร์ไฟล์ไป `{FILES_ROOT}/_backups/reset-tickets-{เวลา}/` ก่อนลบทุกครั้ง — เทสต์ `tests/reset-tickets.test.ts`
- ห้ามเปลี่ยนรูปแบบ token (Sanctum), bcrypt `$2y$`, การเข้ารหัส `APP_KEY` และ path ไฟล์ที่เก็บใน DB — ข้อมูลเดิมใช้รูปแบบนี้อยู่
- เทสต์ Express ใช้ฐาน `it_system_test` เท่านั้น (บังคับใน `vitest.config.ts` + `tests/setup.ts`) — ห้ามชี้เทสต์ไปที่ `it_system`
- งานแต่ละประเภทมี agent เฉพาะทางใน `.claude/agents/` — ใช้เมื่องานใหญ่หรือต้องการความเชี่ยวชาญเฉพาะ

## UI / Frontend (บังคับ)
- **ทุกอย่างที่กดด้วยเมาส์ได้ ต้องมี `cursor-pointer`** — ปุ่ม, ลิงก์, แท็บ, swatch, ตัวเลือก dropdown, label ของ checkbox/radio, แถวที่คลิกได้
  - ใช้ `btn.*` จาก `components/ui.ts` (มี `cursor-pointer` อยู่แล้ว) หรือใส่ class `cursor-pointer` เอง
  - สถานะ disabled ใช้ `disabled:cursor-not-allowed`
  - `globals.css` มีกฎ base เป็นตาข่ายรองรับ แต่ **ต้องใส่ class ในคอมโพเนนต์ด้วยเสมอ**
- Tooltip ใช้ `<Tooltip>` จาก `components/tooltip.tsx` เท่านั้น — **ห้ามใช้ attribute `title`** (สไตล์ไม่สวยและไม่ตรงธีม)
- สีใช้ token เท่านั้น ห้าม hard-code ชื่อสี Tailwind ในหน้าเว็บ:
  - สีธีม: `accent-*` · สีพื้น/ตัวอักษร: `canvas / surface / subtle / line / ink / muted / faint`
  - โทนสี ปกติ / พาสเทล = ค่าการแสดงผลของผู้ใช้ (`Prefs.tone`, cookie `eam_tone`, `data-tone` ที่ `<html>`, ตัวเลือก `ToneSwitch` ใน `components/shell/prefs-controls.tsx`) — Tailwind `accent-*` อ้าง `--ui-accent-*` ซึ่ง = `--accent-*` ของธีม หรือผสมขาวด้วย `color-mix` เมื่อพาสเทล (`globals.css`) — ห้ามอ้าง `--accent-*` ตรงๆ ในคลาสที่ต้องการให้ตามโทน
  - สีสถานะ: `success / info / warning / danger / idle` (เปลี่ยนตามธีมอัตโนมัติ ไม่ให้ซ้ำกับสีธีม)
  - ยกเว้น: error ใต้ช่องกรอกใช้ `inputError` + `text-red-500` (มาตรฐานฟอร์ม)
  - พื้นหลังมืดโปร่งหลัง popup / เมนูมือถือ = `bg-overlay` (token `--overlay` ใน globals.css เปลี่ยนตามโหมด) — ห้ามใช้ `bg-slate-900/40` / `bg-black/40`
- รองรับโหมดมืดทุกหน้า (`dark:` variant) และ responsive (ตารางบนจอใหญ่ / การ์ดบนมือถือ)
- ข้อความทุกจุดผ่าน i18n: `src/i18n/th.ts` (ต้นแบบ) + `en.ts` — ห้าม hard-code ข้อความในคอมโพเนนต์
- ทุกหน้าที่โหลดข้อมูลต้องมี `loading.tsx` หรือ `<Suspense>` + skeleton; ปุ่มที่ส่งข้อมูลต้องแสดง spinner
- **แจ้งผลการทำรายการ = toast กลางจอบน หายเองใน 3 วินาที** (`components/toast.tsx`, `ToastProvider` ที่ root layout — ขนาดเท่ากันทุกอัน, แถบซ้าย + พื้นจางตามสถานะ): ผลจาก URL หลัง redirect ใช้ `<FlashToast param="saved" message=… />` (แสดงแล้วเอา param ออกจาก URL), ผลใน state ใช้ `<ResultToast result={result} />` (object ใหม่ = แสดงใหม่), เรียกเองใช้ `useToast()` — **ห้ามทำแถบ `alert.success` แจ้งผลใหม่**; ที่คงเป็นแถบในหน้า: ข้อความผิดพลาดของฟอร์ม (`alert.error`), คำเตือน/คำอธิบายสถานะที่ต้องอ่าน (`alert.warning` / `alert.info`), ผลนำเข้า Excel และผลทดสอบการเชื่อมต่อที่มีรายละเอียด
- ฟอร์ม: error ใต้ช่องสีแดง + ล้าง error ของช่องทันทีเมื่อผู้ใช้แก้
- PWA: `public/sw.js` (เปลี่ยน sw.js/offline.html ต้องเพิ่ม `VERSION`), แถบ "ติดตั้ง (Install)" ล่างจอ = `components/install-prompt.tsx` (เฉพาะ iPhone/iPad/Android ที่ยังไม่ติดตั้ง — Android ใช้ `beforeinstallprompt` / iOS แสดงวิธี "เพิ่มไปยังหน้าจอโฮม", ไว้ทีหลัง = ซ่อน 7 วันใน localStorage; ติดตั้งแล้วไม่แสดงอีก = เปิดแบบ standalone / appinstalled / getInstalledRelatedApps (`related_applications` ใน manifest) / ปุ่ม "ติดตั้งแล้ว" → `it-pwa-installed`)
- เรียก API ผ่าน `apiFetch` (server-side) เท่านั้น — token อยู่ใน httpOnly cookie ห้ามส่งไป browser
- Next.js 16 มี breaking changes — อ่าน `frontend/node_modules/next/dist/docs/` ก่อนใช้ API ที่ไม่แน่ใจ (เช่น `proxy.ts` แทน middleware)
