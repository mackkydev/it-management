import { describe, expect, it } from "vitest";
import { exec, scalar, select } from "../src/db.js";
import { ONBOARDING_ACTIVITY } from "../src/services/onboarding-workflow.js";
import { as, makeUser } from "./helpers.js";

/** สิทธิ์พนักงานใหม่ (FM-HRM-03): ข้อมูลพนักงาน + ช่องติ๊กสิทธิ์ + ตารางอุปกรณ์ (แถวที่เพิ่มเอง) + เลขที่รันต่อปี */
describe("new employee access requests (FM-HRM-03)", () => {
  const body = {
    employee_name: "น.ส. สุภัสสรา พานิชย์",
    employee_name_en: "Miss Supatsara Panich",
    position: "เจ้าหน้าที่พัสดุและสโตร์",
    department: "พัสดุและสโตร์",
    phone: "087-9400702",
    work_start_date: "2026-10-28",
    access: { checks: { user_network: true, intranet: true, internet: true, copier: true, phone: true, lan: true, file_server: true }, other: "", programs: ["ERP", "", ""] },
    items: [
      { name: "Notebook", asset_no: "NB-001", quantity: 1, cost: 25000, usage: "position", note: "add" },
      { name: "เมาส์", quantity: 1, usage: "shared", note: "existing" },
    ],
    dept_signed_on: "2026-10-28",
  };

  it("IT staff create, edit, search and delete; doc numbers run per year; everyone may request", async () => {
    const admin = await as(await makeUser({ role: "admin" }), "th");
    const viewer = await as(await makeUser(), "th");
    const auditor = await as(await makeUser({ role: "auditor" }), "th");

    // พนักงานทุกคนแจ้งขอได้ (เห็นเฉพาะใบของตัวเอง) — ผู้ตรวจสอบอ่านอย่างเดียว
    const own = await viewer.get("/api/v1/onboarding");
    expect(own.status).toBe(200);
    expect(own.body.data).toEqual([]);
    expect((await auditor.post("/api/v1/onboarding").send(body)).status).toBe(403);

    // ชื่อบังคับ, ส่วนกลาง/ประจำตำแหน่งต้องเป็นค่าที่กำหนด (ข้อ 3 ไม่บังคับกรอก)
    expect((await admin.post("/api/v1/onboarding").send({ ...body, employee_name: "" })).status).toBe(422);
    const badItem = await admin.post("/api/v1/onboarding").send({ ...body, items: [{ name: "", usage: "x" }] });
    expect(badItem.status).toBe(422);
    expect(Object.keys(badItem.body.errors)).toEqual(["items.0.usage"]);

    const before = Number(await scalar("SELECT COUNT(*) FROM onboarding_requests"));
    const created = await admin.post("/api/v1/onboarding").send(body);
    expect(created.status).toBe(201);
    const a = created.body.data;
    const year = new Date().getUTCFullYear();
    expect(a.doc_no).toMatch(new RegExp(`^FM-HRM-03-${year}-\\d{5}$`));
    expect(a).toMatchObject({
      employee_name: body.employee_name,
      employee_name_en: "Miss Supatsara Panich",
      work_start_date: "2026-10-28",
      dept_signed_on: "2026-10-28",
      hr_signed_on: null,
      access: { checks: { user_network: true, file_server: true }, other: null, programs: ["IT-System", "ERP", null] },
      items: [
        { name: "Notebook", asset_no: "NB-001", quantity: 1, cost: 25000, usage: "position", note: "add" },
        { name: "เมาส์", asset_no: null, cost: null, usage: "shared", note: "existing" },
      ],
    });
    expect(Number(await scalar("SELECT COUNT(*) FROM onboarding_requests"))).toBe(before + 1);

    // แถวอุปกรณ์ที่ว่างทุกช่องไม่เก็บ, แถวที่ไม่มีชื่อรายการแต่มีรหัสเก็บได้
    const second = await admin.post("/api/v1/onboarding").send({ employee_name: "นาย ทดสอบ ระบบ", items: [{ name: "" }, { asset_no: "A-1" }] });
    expect(second.status).toBe(201);
    expect(Number(second.body.data.doc_no.slice(-5))).toBe(Number(a.doc_no.slice(-5)) + 1);
    expect(second.body.data).toMatchObject({ employee_name_en: null, items: [{ name: null, asset_no: "A-1" }] });
    expect(second.body.data.items).toHaveLength(1);

    // ค้นหา: ทุกคำต้องพบ (ชื่อ / รายการสินทรัพย์)
    const found = await admin.get(`/api/v1/onboarding?search=${encodeURIComponent("Supatsara Notebook")}`);
    expect(found.body.data.map((x: { id: number }) => x.id)).toEqual([a.id]);

    // แก้ไข: เลขที่เดิมคงไว้, แถวอุปกรณ์แทนที่ทั้งชุด
    const upd = await admin.put(`/api/v1/onboarding/${a.id}`).send({ ...body, items: [{ name: "จอ", quantity: 2 }], hr_signed_on: "2026-10-29" });
    expect(upd.status).toBe(200);
    expect(upd.body.data).toMatchObject({ doc_no: a.doc_no, hr_signed_on: "2026-10-29", items: [{ name: "จอ", quantity: 2 }] });

    // ผู้มีสิทธิ์ดูอย่างเดียวแก้ไม่ได้
    const hr = await makeUser();
    await exec("INSERT INTO user_permissions (user_id, permission_id, effect, created_at) SELECT ?, id, 'allow', NOW() FROM permissions WHERE \"key\" = 'onboarding.view'", [hr.id]);
    const hrApi = await as(hr, "th");
    expect((await hrApi.get(`/api/v1/onboarding/${a.id}`)).status).toBe(200);
    expect((await hrApi.get(`/api/v1/onboarding/${a.id}`)).body.meta.can_manage).toBe(false);
    expect((await hrApi.put(`/api/v1/onboarding/${a.id}`).send(body)).status).toBe(403);

    expect((await admin.delete(`/api/v1/onboarding/${a.id}`)).status).toBe(204);
    expect((await admin.get(`/api/v1/onboarding/${a.id}`)).status).toBe(404);
    // ลบแล้วเลขที่ไม่นำกลับมาใช้
    const third = await admin.post("/api/v1/onboarding").send({ employee_name: "นาง ใหม่ อีกคน" });
    expect(Number(third.body.data.doc_no.slice(-5))).toBe(Number(second.body.data.doc_no.slice(-5)) + 1);
    expect(Number(await scalar("SELECT COUNT(*) FROM audit_logs WHERE action = 'onboarding.deleted' AND subject_id = ?", [a.id]))).toBe(1);
  });

  it("workflow: requester → HR sends to IT → IT accepts, records accounts, done → HR acknowledges = KPI for IT + requester notified", async () => {
    const requester = await makeUser({ role: "manager" });
    const reqApi = await as(requester, "th");
    const other = await as(await makeUser({ role: "manager" }), "th");
    const hrUser = await makeUser({ role: "admin" });
    const hr = await as(hrUser, "th");
    const itUser = await makeUser();
    await exec("INSERT INTO user_permissions (user_id, permission_id, effect, created_at) SELECT ?, id, 'allow', NOW() FROM permissions WHERE \"key\" = 'onboarding.it'", [itUser.id]);
    const it = await as(itUser, "th");
    const notices = async (userId: number) =>
      (await select<{ data: string }>("SELECT data FROM notifications WHERE notifiable_id = ? AND type = ?", [userId, ONBOARDING_ACTIVITY])).map(
        (n) => JSON.parse(n.data) as { event: string; onboarding_id: number },
      );

    // 1. ผู้แจ้งบันทึก = รอฝ่ายบุคคล + แจ้งฝ่ายบุคคล; โปรแกรมช่องแรก = IT-System เสมอ
    const created = await reqApi.post("/api/v1/onboarding").send({ ...body, access: { ...body.access, programs: ["ERP", "it-system", "SAP"] } });
    expect(created.status).toBe(201);
    const r = created.body.data;
    expect(r).toMatchObject({ status: "submitted", ticket: null, can_edit: true, can_send: false, can_accept: false });
    expect(r.access.programs).toEqual(["IT-System", "ERP", "SAP"]);
    expect((await notices(hrUser.id)).some((n) => n.event === "submitted" && n.onboarding_id === r.id)).toBe(true);
    expect((await other.get(`/api/v1/onboarding/${r.id}`)).status).toBe(404);
    expect((await reqApi.post(`/api/v1/onboarding/${r.id}/send`)).status).toBe(403);
    // ฝ่าย IT ยังไม่เห็นใบที่ยังไม่ส่ง
    expect((await it.get(`/api/v1/onboarding/${r.id}`)).status).toBe(404);
    expect((await hr.get("/api/v1/onboarding")).body.meta.counts.submitted).toBeGreaterThanOrEqual(1);

    // 2. ฝ่ายบุคคลส่งฝ่าย IT (ไม่เปิดใบแจ้งงาน) → แจ้งฝ่าย IT + ผู้แจ้ง
    const tickets = Number(await scalar("SELECT COUNT(*) FROM it_tickets"));
    const sent = await hr.post(`/api/v1/onboarding/${r.id}/send`);
    expect(sent.status).toBe(200);
    expect(sent.body.data).toMatchObject({ status: "sent_to_it", ticket: null });
    expect(Number(await scalar("SELECT COUNT(*) FROM it_tickets"))).toBe(tickets);
    expect((await notices(itUser.id)).some((n) => n.event === "sent_it" && n.onboarding_id === r.id)).toBe(true);
    expect((await notices(requester.id)).some((n) => n.event === "sent")).toBe(true);
    expect((await reqApi.put(`/api/v1/onboarding/${r.id}`).send(body)).status).toBe(403);
    const itList = await it.get("/api/v1/onboarding");
    expect(itList.body.data.map((x: { id: number }) => x.id)).toContain(r.id);
    expect(itList.body.meta.counts.sent_to_it).toBeGreaterThanOrEqual(1);
    expect((await it.get("/api/v1/menu-badges")).body.data["/onboarding"]).toBeGreaterThanOrEqual(1);

    // 3. ฝ่าย IT รับงาน + บันทึกข้อมูลบัญชี (แถวแรก IT-System บังคับ, รหัสเปิดดู ≥ 4 ตัว)
    const accepted = await it.post(`/api/v1/onboarding/${r.id}/accept`);
    expect(accepted.status).toBe(200);
    expect(accepted.body.data).toMatchObject({ status: "in_progress", assignee: { id: itUser.id }, can_record: true, can_it_done: false });
    expect((await it.post(`/api/v1/onboarding/${r.id}/accept`)).status).toBe(422);
    const rows = [
      { system: "IT-System", username: "supatsara.pa", password: "Start1234" },
      { system: "File Server", host: "192.168.0.248", username: "supatsara.pa", password: "P@ssw0rd.pa", note: "Change password next log on" },
    ];
    const noFirst = await it.put(`/api/v1/onboarding/${r.id}/credentials`).send({ rows: rows.slice(1), view_password: "1234" });
    expect(Object.keys(noFirst.body.errors)).toEqual(["rows.0.system"]);
    const shortView = await it.put(`/api/v1/onboarding/${r.id}/credentials`).send({ rows, view_password: "123" });
    expect(Object.keys(shortView.body.errors)).toEqual(["view_password"]);
    const saved = await it.put(`/api/v1/onboarding/${r.id}/credentials`).send({ rows, view_password: "4321" });
    expect(saved.status).toBe(200);
    expect(saved.body.data).toMatchObject({ credentials_count: 2, can_it_done: true });
    // เก็บแบบเข้ารหัส ไม่มีรหัสผ่านตรงๆ ในฐานข้อมูล
    expect(String(await scalar("SELECT credentials FROM onboarding_requests WHERE id = ?", [r.id]))).not.toContain("P@ssw0rd");
    // บันทึกซ้ำโดยไม่ส่งรหัสเปิดดู = คงรหัสเดิม
    expect((await it.put(`/api/v1/onboarding/${r.id}/credentials`).send({ rows })).status).toBe(200);

    // 4. ฝ่าย IT แจ้งเสร็จ → แจ้งฝ่ายบุคคล
    const done = await it.post(`/api/v1/onboarding/${r.id}/it-done`);
    expect(done.body.data).toMatchObject({ status: "it_done", can_acknowledge: false });
    expect((await notices(hrUser.id)).some((n) => n.event === "it_done" && n.onboarding_id === r.id)).toBe(true);
    expect((await hr.get(`/api/v1/onboarding/${r.id}`)).body.data.can_acknowledge).toBe(true);
    expect((await reqApi.post(`/api/v1/onboarding/${r.id}/acknowledge`)).status).toBe(403);

    // 5. ฝ่ายบุคคลรับงาน = เสร็จสิ้น + แถว KPI ของผู้รับงาน + แจ้งผู้แจ้ง
    const ack = await hr.post(`/api/v1/onboarding/${r.id}/acknowledge`);
    expect(ack.status).toBe(200);
    expect(ack.body.data).toMatchObject({ status: "completed", kpi_recorded: true, can_edit: false });
    const kpi = await select<{ user_id: number; service_type: string; details: string; complexity: string | number }>(
      "SELECT k.user_id, k.service_type, k.details, k.complexity FROM kpi_entries k JOIN onboarding_requests o ON o.kpi_entry_id = k.id WHERE o.id = ?",
      [r.id],
    );
    expect(kpi).toHaveLength(1);
    expect(Number(kpi[0].user_id)).toBe(itUser.id);
    expect(kpi[0].service_type).toBe("User Account Service");
    expect(kpi[0].details).toContain(r.doc_no);
    expect(Number(kpi[0].complexity)).toBe(1);
    expect((await notices(requester.id)).some((n) => n.event === "completed" && n.onboarding_id === r.id)).toBe(true);
    expect((await hr.post(`/api/v1/onboarding/${r.id}/acknowledge`)).status).toBe(422);

    // ผู้แจ้งเปิดดูข้อมูลบัญชีด้วยรหัสเปิดดู
    const reveal = await reqApi.post(`/api/v1/onboarding/${r.id}/credentials/reveal`).send({ password: "4321" });
    expect(reveal.status).toBe(200);
    expect(reveal.body.data.rows[1]).toMatchObject({ system: "File Server", host: "192.168.0.248", password: "P@ssw0rd.pa" });
    expect(reveal.body.data.it_staff).toMatchObject({ name: itUser.name });
    expect((await other.post(`/api/v1/onboarding/${r.id}/credentials/reveal`).send({ password: "4321" })).status).toBe(404);
    expect(Number(await scalar("SELECT COUNT(*) FROM audit_logs WHERE action = 'onboarding.credentials_revealed' AND subject_id = ?", [r.id]))).toBe(1);
  });

  it("view password locks after 5 wrong tries; IT-System user is created from the IT-System row", async () => {
    const admin = await as(await makeUser({ role: "admin" }), "th");
    const r = (await admin.post("/api/v1/onboarding").send(body)).body.data;
    await admin.post(`/api/v1/onboarding/${r.id}/send`);
    expect((await admin.post(`/api/v1/onboarding/${r.id}/accept`)).status).toBe(200);
    const username = `newbie.${Date.now()}`;
    await admin.put(`/api/v1/onboarding/${r.id}/credentials`).send({ rows: [{ system: "it-system", username, password: "Start1234" }], view_password: "abcd" });

    for (let i = 0; i < 5; i++) expect((await admin.post(`/api/v1/onboarding/${r.id}/credentials/reveal`).send({ password: "zzzz" })).status).toBe(422);
    expect((await admin.post(`/api/v1/onboarding/${r.id}/credentials/reveal`).send({ password: "abcd" })).status).toBe(429);
    // ตั้งรหัสเปิดดูใหม่ = ปลดล็อก
    await admin.put(`/api/v1/onboarding/${r.id}/credentials`).send({ rows: [{ system: "IT-System", username, password: "Start1234" }], view_password: "wxyz" });
    expect((await admin.post(`/api/v1/onboarding/${r.id}/credentials/reveal`).send({ password: "wxyz" })).status).toBe(200);

    const made = await admin.post(`/api/v1/onboarding/${r.id}/create-user`).send({ email: `${username}@example.com` });
    expect(made.status).toBe(201);
    expect(made.body.data.created_user).toMatchObject({ name: body.employee_name });
    const u = (await select<{ username: string; job_title: string; password_change_forced: unknown }>("SELECT username, job_title, password_change_forced FROM users WHERE id = ?", [made.body.data.created_user.id]))[0];
    expect(u).toMatchObject({ username, job_title: body.position });
    expect(Boolean(u.password_change_forced)).toBe(true);
    expect((await admin.post(`/api/v1/onboarding/${r.id}/create-user`).send({ email: `x${username}@example.com` })).status).toBe(422);
  });
});
