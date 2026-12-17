import { first, insert, transaction, update } from "../db.js";
import { localToday, nowDb } from "../lib/time.js";
import { can, type UserRow } from "../models/user.js";
import { notifyUsers } from "./notifications.js";
import { usersWithPermissions } from "./permissions.js";

/**
 * ลำดับงานใบคำขอสิทธิ์พนักงานใหม่ (FM-HRM-03) — ทำในหน้าใบคำขอทั้งหมด ไม่เปิดใบแจ้งงาน
 *   1. ผู้แจ้งบันทึก (submitted) → แจ้งฝ่ายบุคคล (onboarding.manage)
 *   2. ฝ่ายบุคคลตรวจ / แก้ แล้วส่งฝ่าย IT (sent_to_it) → แจ้งฝ่าย IT (onboarding.it) + ผู้แจ้ง
 *   3. ฝ่าย IT รับงาน (in_progress, assignee) + บันทึกแถวข้อมูลบัญชี (แถวแรก IT-System บังคับ) + รหัสเปิดดู
 *   4. ฝ่าย IT แจ้งเสร็จ (it_done) → แจ้งฝ่ายบุคคล
 *   5. ฝ่ายบุคคลรับงาน (completed) → แถว KPI ของผู้รับงาน (User Account Service) + แจ้งผู้แจ้ง (เปิดดูข้อมูลบัญชีด้วยรหัสเปิดดู)
 * ใบเดิมที่ผูกใบแจ้งงาน (ticket_id) ยังปิดตามใบงานได้ (onboardingTicketClosed)
 * แจ้งเตือน kind `onboarding` (onboarding_id = id ของใบคำขอ) — ไม่อยู่ใน notifications.subject_ref จึงไม่ปิดแจ้งเตือนเดิมอัตโนมัติ (อ่านเมื่อกดเปิด)
 */
export const ONBOARDING_ACTIVITY = "App\\Notifications\\OnboardingActivity";
export type OnboardingEvent = "submitted" | "sent" | "sent_it" | "it_done" | "completed";

export const ONBOARDING_STATUSES = ["submitted", "sent_to_it", "in_progress", "it_done", "completed"] as const;
export type OnboardingStatus = (typeof ONBOARDING_STATUSES)[number];

/** Service Type ของแถว KPI ที่เกิดเมื่อฝ่ายบุคคลรับงาน (ตาราง SERVICE_TYPES ใน services/kpi.ts) */
export const ONBOARDING_SERVICE_TYPE = "User Account Service";

/** Complexity ของแถว KPI ที่บันทึกให้อัตโนมัติ (ค่าใน COMPLEXITY_VALUES ของ services/kpi.ts — Mark 1) — ผู้รับงานไม่ต้องเลือก/กดบันทึกเอง แก้ในชีต KPI ได้ภายหลัง */
export const ONBOARDING_COMPLEXITY = 1;

interface NoticeRow {
  id: number;
  doc_no: string;
  employee_name: string;
  created_by: number | null;
}

/** ผู้รับแจ้งเตือนตามขั้น: submitted / it_done → ฝ่ายบุคคล, sent_it → ฝ่าย IT, sent / completed → ผู้แจ้ง (ไม่แจ้งผู้ทำเอง) */
async function recipients(row: NoticeRow, event: OnboardingEvent): Promise<number[]> {
  if (event === "submitted" || event === "it_done") return (await usersWithPermissions(["onboarding.manage"])).map((u) => Number(u.id));
  if (event === "sent_it") return (await usersWithPermissions(["onboarding.it"])).map((u) => Number(u.id));
  return row.created_by ? [Number(row.created_by)] : [];
}

export async function notifyOnboarding(row: NoticeRow, event: OnboardingEvent, actor: { id: number; name: string } | null): Promise<void> {
  const ids = (await recipients(row, event)).filter((id) => id !== actor?.id);
  await notifyUsers(ids, ONBOARDING_ACTIVITY, {
    kind: "onboarding",
    event,
    onboarding_id: Number(row.id),
    doc_no: row.doc_no,
    employee: row.employee_name,
    actor: actor?.name ?? null,
  });
}

/**
 * ขั้น 5: ฝ่ายบุคคลรับงาน → completed + แถว KPI ของผู้รับงาน (ครั้งเดียว — kpi_entry_id) + แจ้งผู้แจ้ง
 * แถว KPI = แถวกรอกเอง (entry_type work) วันที่ฝ่าย IT แจ้งเสร็จ (เวลาไทย) + Complexity ตั้งให้อัตโนมัติ (ONBOARDING_COMPLEXITY) — บันทึกเสร็จทันที ไม่รอผู้รับงาน
 */
export async function completeOnboarding(
  row: NoticeRow & { assignee_id: number | null; it_done_at: string | null; branch_name: string | null; requester_name: string | null },
  actor: { id: number; name: string },
): Promise<void> {
  await transaction(async () => {
    const now = nowDb();
    let kpiId: number | null = null;
    if (row.assignee_id) {
      const doneOn = row.it_done_at ? localToday(undefined, new Date(`${row.it_done_at.replace(" ", "T")}Z`)) : localToday();
      kpiId = await insert("kpi_entries", {
        user_id: row.assignee_id,
        entry_type: "work",
        work_date: doneOn,
        completed_date: doneOn,
        details: `สิทธิ์พนักงานใหม่ ${row.employee_name} (${row.doc_no})`,
        requester_name: row.requester_name,
        branch_name: row.branch_name,
        service_type: ONBOARDING_SERVICE_TYPE,
        solution: `สร้างบัญชีผู้ใช้และสิทธิ์การเข้าถึงระบบตามใบคำขอ ${row.doc_no}`,
        complexity: ONBOARDING_COMPLEXITY,
        created_at: now,
        updated_at: now,
      });
    }
    await update("onboarding_requests", { status: "completed", completed_at: now, kpi_entry_id: kpiId, updated_at: now }, "id = ? AND status = 'it_done'", [row.id]);
  });
  await notifyOnboarding(row, "completed", actor);
}

/** ใบเดิมที่ผูกใบแจ้งงาน: ใบงานปิดแล้ว (ฝ่ายบุคคลกดรับงาน / ปิดอัตโนมัติ) → ใบคำขอเสร็จสิ้น + แจ้งผู้แจ้ง */
export async function onboardingTicketClosed(ticketId: number, actor: { id: number; name: string } | null): Promise<void> {
  const row = await first<NoticeRow>(
    "SELECT id, doc_no, employee_name, created_by FROM onboarding_requests WHERE ticket_id = ? AND status = 'sent_to_it' AND deleted_at IS NULL",
    [ticketId],
  );
  if (!row) return;
  const now = nowDb();
  await update("onboarding_requests", { status: "completed", completed_at: now, updated_at: now }, "id = ? AND status = 'sent_to_it'", [row.id]);
  await notifyOnboarding(row, "completed", actor);
}

/**
 * งานที่รอฉัน — ตัวเลขเมนู /onboarding และแท็บ
 *   ฝ่ายบุคคล: submitted (รอตรวจ/ส่ง) + it_done (รอรับงาน)
 *   ฝ่าย IT: sent_to_it ที่ยังไม่มีผู้รับ + in_progress ที่ฉันรับไว้
 */
export async function onboardingCounts(u: UserRow): Promise<{ submitted: number; it_done: number; sent_to_it: number; in_progress: number }> {
  const n = async (sql: string, params: unknown[] = []) =>
    Number((await first<{ n: number }>(`SELECT COUNT(*) AS n FROM onboarding_requests o WHERE o.deleted_at IS NULL AND ${sql}`, params))?.n ?? 0);
  const hr = can(u, "onboarding.manage");
  const it = can(u, "onboarding.it");
  return {
    submitted: hr ? await n("o.status = 'submitted'") : 0,
    it_done: hr ? await n("o.status = 'it_done'") : 0,
    sent_to_it: it ? await n("o.status = 'sent_to_it' AND o.assignee_id IS NULL AND o.ticket_id IS NULL") : 0,
    in_progress: it ? await n("o.status = 'in_progress' AND o.assignee_id = ?", [u.id]) : 0,
  };
}
