import { describe, expect, it } from "vitest";
import { scalar } from "../src/db.js";
import { as, fakePdf, makeUser } from "./helpers.js";

/** คลังความรู้: เรื่อง + ขั้นตอนการแก้ไข (sections) + กลุ่มปัญหา (dropdown knowledge_group) + ไฟล์แนบ */
describe("knowledge base", () => {
  it("admins add articles with steps and files; viewers without permission are blocked; search + group filter", async () => {
    const admin = await as(await makeUser({ role: "admin" }), "th");
    const viewer = await as(await makeUser(), "th");

    expect((await viewer.get("/api/v1/knowledge")).status).toBe(403);
    expect((await viewer.post("/api/v1/knowledge").send({ title: "x", sections: [{ title: "a", body: "b" }] })).status).toBe(403);

    // ต้องมีขั้นตอนอย่างน้อย 1 ขั้น
    expect((await admin.post("/api/v1/knowledge").send({ title: "ไม่มีขั้นตอน", sections: [] })).status).toBe(422);

    // กลุ่มของปัญหา = ข้อมูล Drop Down
    expect((await admin.post("/api/v1/dropdown-options/knowledge_group").send({ name: "เครือข่าย" })).status).toBe(201);

    const created = await admin
      .post("/api/v1/knowledge")
      .field("title", "ต่อ Wi-Fi ไม่ได้")
      .field("group_name", "เครือข่าย")
      .field("symptom", "เครื่องขึ้น No internet")
      .field("sections[0][title]", "ตรวจสาย LAN / Wi-Fi")
      .field("sections[0][body]", "ปิด-เปิด Wi-Fi")
      .field("sections[1][title]", "Reset network")
      .field("sections[1][body]", "netsh winsock reset")
      .attach("files[]", fakePdf(5), "คู่มือ.pdf");
    expect(created.status).toBe(201);
    const a = created.body.data;
    expect(a).toMatchObject({ title: "ต่อ Wi-Fi ไม่ได้", group_name: "เครือข่าย", sections: [{ title: "ตรวจสาย LAN / Wi-Fi" }, { title: "Reset network" }] });
    expect(a.files).toHaveLength(1);

    await admin.post("/api/v1/knowledge").send({ title: "Printer ไม่พิมพ์", sections: [{ title: "Restart spooler", body: "services.msc" }] });

    const all = await admin.get("/api/v1/knowledge");
    expect(all.body.data).toHaveLength(2);
    expect(all.body.meta.groups).toEqual(expect.arrayContaining([{ name: "เครือข่าย", count: 1 }, { name: null, count: 1 }]));
    expect((await admin.get("/api/v1/knowledge?search=winsock")).body.data.map((x: { id: number }) => x.id)).toEqual([a.id]);
    expect((await admin.get(`/api/v1/knowledge?group=${encodeURIComponent("เครือข่าย")}`)).body.data).toHaveLength(1);
    expect((await admin.get("/api/v1/knowledge?group=-")).body.data[0].title).toBe("Printer ไม่พิมพ์");

    const file = await admin.get(`/api/v1/knowledge/${a.id}/files/${a.files[0].id}`);
    expect(file.status).toBe(200);
    expect(file.headers["content-type"]).toContain("application/pdf");

    // เปลี่ยนชื่อกลุ่ม → เรื่องเดิมเปลี่ยนตาม
    const groupId = Number(await scalar("SELECT id FROM dropdown_options WHERE list = 'knowledge_group'"));
    await admin.put(`/api/v1/dropdown-options/knowledge_group/${groupId}`).send({ name: "Network" });
    expect((await admin.get(`/api/v1/knowledge/${a.id}`)).body.data.group_name).toBe("Network");

    // แก้ไข + เอาไฟล์ออก
    const upd = await admin.put(`/api/v1/knowledge/${a.id}`).send({ title: "ต่อ Wi-Fi ไม่ได้ (Windows)", group_name: "Network", sections: [{ title: "ขั้นเดียว", body: "x" }], remove_file_ids: [a.files[0].id] });
    expect(upd.status).toBe(200);
    expect(upd.body.data.files).toHaveLength(0);
    expect(upd.body.data.sections).toHaveLength(1);

    expect((await admin.delete(`/api/v1/knowledge/${a.id}`)).status).toBe(204);
    expect((await admin.get(`/api/v1/knowledge/${a.id}`)).status).toBe(404);
    expect(Number(await scalar("SELECT COUNT(*) FROM audit_logs WHERE action LIKE 'knowledge.%'"))).toBe(4);
  });
});
