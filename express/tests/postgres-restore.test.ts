import { describe, expect, it } from "vitest";
import { exec, isPostgres, scalar, transaction } from "../src/db.js";

/**
 * pg_restore ตั้ง search_path ว่าง แล้วคำนวณคอลัมน์ GENERATED ใหม่ตอนใส่ข้อมูล
 * ฟังก์ชันที่คอลัมน์เหล่านั้นเรียกจึงต้องทำงานได้เองโดยไม่พึ่ง search_path ของ session
 * (ไม่งั้นไฟล์สำรองกู้ไม่ได้: type "citext" does not exist)
 */
describe.runIf(isPostgres)("PostgreSQL dump restore", () => {
  it("computes notifications.subject_ref with an empty search_path", async () => {
    const ref = await transaction(async () => {
      await exec("SET LOCAL search_path = ''");
      return scalar<string>("SELECT public.eam_subject_ref(?) AS ref", [JSON.stringify({ ticket_id: "abc" })]);
    });
    expect(ref).toBe("abc");
  });
});
