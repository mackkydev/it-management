import { describe, expect, it } from "vitest";
import { scalar } from "../src/db.js";
import { parseHolidays } from "../src/services/holiday-announcements.js";
import { as, makeUser } from "./helpers.js";

/** ประกาศวันหยุดบริษัท: อ่านวันหยุดจากข้อความประกาศ / อัปโหลดให้ผู้ใช้กดดู / สร้างวันหยุดหลายวันจากรายการที่ตรวจแล้ว */

/** PDF เปล่า 1 หน้า (ไม่มีข้อความ — เหมือน PDF สแกน) */
const EMPTY_PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
);

describe("holiday announcements", () => {
  it("parses Thai announcement lines: weekday + date (Buddhist / short year, Thai digits, ranges) + name; skips other years", () => {
    const text = [
      "ประกาศ เรื่อง วันหยุดประจำปี 2569",
      "1. วันพฤหัสบดีที่ 1 มกราคม 2569 วันขึ้นปีใหม่",
      "2. วันจันทร์ที่ 13 - 15 เมษายน 2569  วันสงกรานต์",
      "๓. วันศุกร์ที่ ๕ ธันวาคม ๒๕๖๙ วันพ่อแห่งชาติ",
      "วันจักรี | 6 เม.ย. 69",
      "ประกาศ ณ วันที่ 15 ธันวาคม 2568",
      "31 ธันวาคม 2568 วันสิ้นปี",
    ].join("\n");
    expect(parseHolidays(text, 2026)).toEqual([
      { date: "2026-01-01", name: "วันขึ้นปีใหม่" },
      { date: "2026-04-06", name: "วันจักรี" },
      { date: "2026-04-13", name: "วันสงกรานต์" },
      { date: "2026-04-14", name: "วันสงกรานต์" },
      { date: "2026-04-15", name: "วันสงกรานต์" },
      { date: "2026-12-05", name: "วันพ่อแห่งชาติ" },
    ]);
  });

  it("managers upload an announcement everyone can open; holidays are created in bulk from the checked list", async () => {
    const admin = await as(await makeUser({ role: "admin" }), "th");
    const viewer = await as(await makeUser(), "th");
    const calendarId = Number(await scalar("SELECT id FROM holiday_calendars ORDER BY id LIMIT 1"));

    expect((await viewer.post("/api/v1/holidays/announcements").field("year", "2026").field("calendar_id", String(calendarId)).attach("file", EMPTY_PDF, "a.pdf")).status).toBe(403);
    expect((await admin.post("/api/v1/holidays/announcements").field("year", "2026").field("calendar_id", String(calendarId)).attach("file", Buffer.from("hello"), "a.txt")).status).toBe(422);

    const up = await admin.post("/api/v1/holidays/announcements").field("year", "2026").field("calendar_id", String(calendarId)).attach("file", EMPTY_PDF, "ประกาศ.pdf");
    expect(up.status).toBe(201);
    expect(up.body.data).toMatchObject({ announcement: { name: "ประกาศ.pdf", mime: "application/pdf", year: 2026 }, items: [], text_found: false });
    const id = up.body.data.announcement.id;

    // ทุกคนเห็นรายการประกาศของชุด/ปี และเปิดไฟล์ได้
    const list = await viewer.get(`/api/v1/holidays?year=2026&calendar_id=${calendarId}`);
    expect(list.body.meta.announcements.map((a: { id: number }) => a.id)).toEqual([id]);
    const file = await viewer.get(`/api/v1/holidays/announcements/${id}`);
    expect(file.status).toBe(200);
    expect(file.headers["content-type"]).toContain("application/pdf");

    // สร้างวันหยุดจากรายการที่ตรวจแล้ว: ผิดแม้รายการเดียว = ไม่บันทึก / วันที่มีอยู่ = อัปเดตชื่อ
    expect((await admin.post("/api/v1/holidays/bulk").send({ calendar_id: calendarId, items: [{ date: "2026-01-01", name: "ปีใหม่" }, { date: "2026-13-01", name: "x" }] })).status).toBe(422);
    expect(Number(await scalar("SELECT COUNT(*) FROM company_holidays WHERE calendar_id = ?", [calendarId]))).toBe(0);
    await admin.post("/api/v1/holidays").send({ date: "2026-01-01", name: "เดิม", calendar_id: calendarId });
    const bulk = await admin.post("/api/v1/holidays/bulk").send({ calendar_id: calendarId, items: [{ date: "2026-01-01", name: "วันขึ้นปีใหม่" }, { date: "2026-04-13", name: "วันสงกรานต์" }] });
    expect(bulk.body.data).toEqual({ created: 1, updated: 1 });
    expect((await admin.get(`/api/v1/holidays?year=2026&calendar_id=${calendarId}`)).body.data.map((h: { date: string; name: string }) => [h.date, h.name])).toEqual([["2026-01-01", "วันขึ้นปีใหม่"], ["2026-04-13", "วันสงกรานต์"]]);

    expect((await viewer.delete(`/api/v1/holidays/announcements/${id}`)).status).toBe(403);
    expect((await admin.delete(`/api/v1/holidays/announcements/${id}`)).status).toBe(204);
    expect(Number(await scalar("SELECT COUNT(*) FROM holiday_announcements"))).toBe(0);
  });
});
