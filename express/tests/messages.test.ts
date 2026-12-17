import { describe, expect, it } from "vitest";
import { scalar } from "../src/db.js";
import { as, makeBranch, makeUser } from "./helpers.js";

/** ข้อความถึงผู้ใช้ (routes/messages.ts): ส่งหลายคน / ทั้งแผนก, กล่องเข้า-ส่งแล้ว, อ่าน, ตอบกลับ, ลบ, แจ้งเตือนกระดิ่ง + ตัวเลขเมนู */
describe("user messages", () => {
  const unreadBell = (userId: number) =>
    scalar<number>("SELECT COUNT(*) FROM notifications WHERE notifiable_id = ? AND read_at IS NULL AND type = 'App\\\\Notifications\\\\UserMessage'", [userId]).then(Number);

  it("sends to several users, notifies the bell, counts unread and marks read when opened", async () => {
    const senderRow = await makeUser({ name: "ผู้ส่ง" });
    const aRow = await makeUser({ name: "ผู้รับ ก" });
    const bRow = await makeUser({ name: "ผู้รับ ข" });
    const sender = await as(senderRow, "th");
    const a = await as(aRow, "th");
    const b = await as(bRow, "th");

    // ต้องมีผู้รับ
    expect((await sender.post("/api/v1/messages").send({ subject: "x", body: "y", user_ids: [] })).status).toBe(422);
    // ผู้ใช้ทั่วไปส่งทั้งแผนกไม่ได้ (messages.broadcast)
    expect((await sender.post("/api/v1/messages").send({ subject: "x", body: "y", departments: ["IT"] })).status).toBe(403);

    const sent = await sender.post("/api/v1/messages").send({ subject: "ประชุมพรุ่งนี้", body: "9 โมงห้องใหญ่", user_ids: [aRow.id, bRow.id, senderRow.id] });
    expect(sent.status).toBe(201);
    expect(sent.body.data.recipient_count).toBe(2); // ไม่นับตัวเอง
    const id = sent.body.data.id;

    expect(await unreadBell(Number(aRow.id))).toBe(1);
    expect((await a.get("/api/v1/menu-badges")).body.data["/messages"]).toBe(1);

    const inbox = await a.get("/api/v1/messages");
    expect(inbox.body.data).toHaveLength(1);
    expect(inbox.body.data[0]).toMatchObject({ id, subject: "ประชุมพรุ่งนี้", unread: 1, sender: { name: "ผู้ส่ง" } });
    expect(inbox.body.meta.unread).toBe(1);

    // ผู้ส่งเห็นในกล่องส่งแล้ว + อ่านแล้ว 0/2
    const outbox = await sender.get("/api/v1/messages?box=sent");
    expect(outbox.body.data[0]).toMatchObject({ id, recipient_count: 2, read_count: 0 });

    // เปิดอ่าน = อ่านแล้ว + กระดิ่งอ่านแล้ว
    const thread = await a.get(`/api/v1/messages/${id}`);
    expect(thread.status).toBe(200);
    expect(thread.body.data.messages[0]).toMatchObject({ body: "9 โมงห้องใหญ่", mine: false, can_reply: true });
    expect(await unreadBell(Number(aRow.id))).toBe(0);
    expect((await a.get("/api/v1/menu-badges")).body.data["/messages"]).toBe(0);
    expect((await sender.get("/api/v1/messages?box=sent")).body.data[0].read_count).toBe(1);

    // ผู้ส่งเห็นรายชื่อผู้รับ + สถานะอ่าน
    const mine = await sender.get(`/api/v1/messages/${id}`);
    expect(mine.body.data.messages[0].recipients).toHaveLength(2);

    // คนนอกเรื่องเปิดไม่ได้
    const outsider = await as(await makeUser());
    expect((await outsider.get(`/api/v1/messages/${id}`)).status).toBe(404);

    // ตอบกลับ → ถึงผู้ส่งคนเดียว (ผู้รับ ข ไม่เห็น)
    expect((await a.post(`/api/v1/messages/${id}/reply`).send({ body: "รับทราบ" })).status).toBe(201);
    expect(await unreadBell(Number(senderRow.id))).toBe(1);
    const senderInbox = await sender.get("/api/v1/messages");
    expect(senderInbox.body.data[0]).toMatchObject({ id, unread: 1, last: { body: "รับทราบ" } });
    const bThread = await b.get(`/api/v1/messages/${id}`);
    expect(bThread.body.data.messages).toHaveLength(1);
    // ตอบข้อความของตัวเองไม่ได้
    expect((await sender.post(`/api/v1/messages/${id}/reply`).send({ body: "x" })).status).toBe(422);

    // ลบออกจากกล่องของฉัน — คนอื่นยังเห็น
    expect((await b.delete(`/api/v1/messages/${id}`)).status).toBe(204);
    expect((await b.get("/api/v1/messages")).body.data).toHaveLength(0);
    expect((await a.get("/api/v1/messages")).body.data).toHaveLength(1);
  });

  it("admins broadcast to a branch / department; options list groups", async () => {
    const branch = await makeBranch();
    const admin = await as(await makeUser({ role: "admin" }), "th");
    const x = await makeUser({ branch_id: branch, department: "บัญชี" } as never);
    const y = await makeUser({ branch_id: branch } as never);
    await makeUser({ branch_id: branch, is_active: false } as never);

    const options = await admin.get("/api/v1/messages/options");
    expect(options.status).toBe(200);
    expect(options.body.data.branches).toEqual(expect.arrayContaining([expect.objectContaining({ id: branch, count: 2 })]));

    const sent = await admin.post("/api/v1/messages").send({ subject: "แจ้งสาขา", body: "ไฟดับ", branch_ids: [branch], departments: ["บัญชี"] });
    expect(sent.status).toBe(201);
    expect(sent.body.data.recipient_count).toBe(2);
    expect(await unreadBell(Number(x.id))).toBe(1);
    expect(await unreadBell(Number(y.id))).toBe(1);
  });
});
