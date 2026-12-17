import { describe, expect, it } from "vitest";
import { exec, insert } from "../src/db.js";
import { nowDb } from "../src/lib/time.js";
import { as, makeUser } from "./helpers.js";

/** ตัวเลขบนเมนู = งานที่รอผู้ใช้คนนั้นทำ */

let seq = 0;
const ticket = (attrs: Record<string, unknown>) =>
  insert("it_tickets", {
    uuid: crypto.randomUUID(), ticket_no: `FM-ITR-01-2026-${String(++seq).padStart(5, "0")}`, type: "repair", status: "approved",
    details: "-", requested_at: nowDb(), created_at: nowDb(), updated_at: nowDb(), ...attrs,
  });

describe("menu badges", () => {
  it("counts only the work waiting for each user", async () => {
    const requester = await makeUser({ name: "ผู้แจ้ง" });
    const approver = await makeUser({ role: "manager" });
    const staff = await makeUser({ is_it_staff: true });
    const otherStaff = await makeUser({ is_it_staff: true });
    const head = await makeUser({ is_it_staff: true, is_it_head: true });
    const r = requester.id;

    await ticket({ requester_id: r, status: "pending_requester", assignee_id: staff.id }); // รอผู้แจ้งรับงาน
    await ticket({ requester_id: r, status: "pending_supervisor", approver_id: approver.id }); // รอหัวหน้าอนุมัติ
    await ticket({ requester_id: r, status: "approved" }); // รอรับงาน (ยังไม่มีผู้รับ)
    await ticket({ requester_id: r, status: "approved", assignee_id: otherStaff.id }); // ผู้แจ้งเลือกเจ้าหน้าที่คนอื่น
    const mine = await ticket({ requester_id: r, status: "in_progress", assignee_id: staff.id }); // งานของ staff
    await ticket({ requester_id: r, status: "pending_it_head", assignee_id: staff.id }); // รอหัวหน้า IT อนุมัติผล
    await ticket({ requester_id: r, status: "completed", assignee_id: staff.id }); // เสร็จแล้ว แต่ยังไม่กรอก KPI
    await insert("kpi_entries", { ticket_id: mine, user_id: staff.id, work_date: "2026-01-01", details: "", complexity: 2, created_at: nowDb() });

    const badges = async (u: typeof staff) => (await (await as(u)).get("/api/v1/menu-badges")).body.data;
    expect(await badges(requester)).toEqual({ "/tickets": 1, "/tickets/approvals": 0, "/leave/approvals": 0, "/loans/mine": 0, "/loans/vpn/request": 0, "/zoom/mine": 0, "/messages": 0, "/vehicles/mine": 0, "/vehicles/mine?status=past": 0 });
    expect((await badges(approver))["/tickets/approvals"]).toBe(1);
    // คิวงานของฉัน = ใบที่ฉันเป็นผู้รับงาน / คิวงาน IT = ใบรอรับที่ไม่มีผู้รับ + ใบที่เลือกคนอื่นไว้แต่ยังไม่รับ (ผู้ที่รับงานแทนได้) + รออนุมัติผล (หัวหน้า IT)
    // staff: งานของฉันกำลังทำ 1 / คิวงาน IT: ไม่มีผู้รับ 1 + เลือก otherStaff ไว้ 1 / KPI: เฉพาะที่ผู้จัดการ IT อนุมัติผลแล้ว (pending_requester, completed) และยังไม่กรอก = 2
    expect(await badges(staff)).toMatchObject({ "/it/tickets": 1, "/it/queue": 2, "/kpi": 2 });
    // ผู้ถูกเลือก: ใบนั้นนับที่คิวงานของฉันอย่างเดียว ไม่นับซ้ำที่คิวงาน IT
    expect(await badges(otherStaff)).toMatchObject({ "/it/tickets": 1, "/it/queue": 1 });
    // หัวหน้า IT (manage_all): ไม่มีใบของตัวเอง — คิวงาน IT: ไม่มีผู้รับ 1 + เลือกคนอื่นไว้ 1 + รออนุมัติผล 1
    expect(await badges(head)).toMatchObject({ "/it/tickets": 0, "/it/queue": 3 });
    // ไม่มีสิทธิ์รับงานแทน → ไม่นับใบที่เลือกคนอื่นไว้
    await exec("INSERT INTO user_permissions (user_id, permission_id, effect, created_at) SELECT ?, id, 'deny', NOW() FROM permissions WHERE \"key\" = 'it_tickets.take_over'", [staff.id]);
    expect((await badges(staff))["/it/queue"]).toBe(1);
  });
});
