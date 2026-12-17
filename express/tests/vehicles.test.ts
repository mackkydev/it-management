import { describe, expect, it } from "vitest";
import { exec, first, insert, scalar, select } from "../src/db.js";
import { nowDb } from "../src/lib/time.js";
import { as, day, makeUser, realImage } from "./helpers.js";

/** ตัวเลือกประเภทการใช้งาน / รายการเพิ่มเติม (ข้อมูล Drop Down) */
async function seedOptions() {
  const now = nowDb();
  for (const [list, name] of [["vehicle_purpose", "ใช้งานวันเดียว"], ["vehicle_purpose", "ออกต่างจังหวัดหลายวัน"], ["vehicle_extra", "น้ำมันเต็มถัง"], ["vehicle_extra", "Easy Pass"]]) {
    await insert("dropdown_options", { list, name, is_active: true, sort_order: 0, created_at: now, updated_at: now });
  }
}

async function makeVehicle(name = "รถตู้ 1", mileage: number | null = 10000): Promise<number> {
  const now = nowDb();
  return insert("vehicles", { name, seats: 10, mileage, is_active: true, sort_order: 0, created_at: now, updated_at: now });
}

const booking = (extra: Record<string, unknown> = {}) => ({
  vehicle_id: null,
  details: "ไปพบลูกค้าที่ชลบุรี",
  passengers: 3,
  purpose: "ใช้งานวันเดียว",
  extras: ["น้ำมันเต็มถัง"],
  start_on: day(1),
  start_time: "08:00",
  end_on: day(1),
  end_time: "17:00",
  ...extra,
});

type Api = Awaited<ReturnType<typeof as>>;
/** ฟอร์มจองไม่รับรถแล้ว — ผู้จองส่งคำขอ (ไม่ระบุรถ) แล้วผู้จัดคิวเลือกรถให้ (ยังรออนุมัติ) */
async function bookOn(requester: Api, dispatcher: Api, vehicleId: number, extra: Record<string, unknown> = {}) {
  const created = await requester.post("/api/v1/vehicle-bookings").send(booking(extra));
  expect(created.status).toBe(201);
  return dispatcher.put(`/api/v1/vehicle-bookings/${created.body.data.id}/vehicle`).send({ vehicle_id: vehicleId });
}

describe("vehicles", () => {
  it("vehicle managers add vehicles with photos; the plate number is unique", async () => {
    const admin = await as(await makeUser({ role: "admin" }), "th");
    const viewer = await as(await makeUser());
    const body = { name: "รถตู้ VIP", plate_no: "1กข 1234", seats: 12, parking: "ลานจอด B1", mileage: 52000 };
    expect((await viewer.post("/api/v1/vehicles").send(body)).status).toBe(403);
    const created = await admin.post("/api/v1/vehicles").send(body);
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ name: "รถตู้ VIP", plate_no: "1กข 1234", seats: 12, parking: "ลานจอด B1", mileage: 52000, images: [] });
    expect((await admin.post("/api/v1/vehicles").send({ ...body, name: "อีกคัน" })).status).toBe(422);
    const id = created.body.data.id;
    const up = await admin.post(`/api/v1/vehicles/${id}/images`).attach("images[0]", await realImage(800, 600, "jpg"), "car.jpg");
    expect(up.body.data.images).toEqual([{ id: expect.any(Number), is_primary: true }]);
    const img = up.body.data.images[0].id;
    expect((await viewer.get(`/api/v1/vehicles/${id}/images/${img}`)).headers["content-type"]).toContain("image/webp");
    expect((await admin.delete(`/api/v1/vehicles/${id}/images/${img}`)).body.data.images).toEqual([]);
    expect((await admin.delete(`/api/v1/vehicles/${id}`)).status).toBe(204);
  });

  it("unassigned bookings go to dispatchers; assigning picks up the latest mileage; overlaps are rejected; mileage updates the vehicle", async () => {
    await seedOptions();
    const van = await makeVehicle("รถตู้ 1", 10000);
    const pickup = await makeVehicle("กระบะ 1", 5000);
    const aliceUser = await makeUser({ name: "Alice", department: "ขาย" });
    const alice = await as(aliceUser, "th");
    const bob = await as(await makeUser({ name: "Bob" }), "th");
    const dispatcherUser = await makeUser({ role: "admin", name: "Dispatcher" });
    const dispatcher = await as(dispatcherUser, "th");

    // จองแบบไม่ระบุรถ → แจ้งผู้จัดคิวรถ + ตัวเลขเมนู
    const created = await alice.post("/api/v1/vehicle-bookings").send(booking());
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ vehicle: null, user: { id: aliceUser.id }, department: "ขาย", extras: ["น้ำมันเต็มถัง"], start_mileage: null, can_assign: false });
    const uuid = created.body.data.id;
    const notice = await first<{ data: string }>("SELECT data FROM notifications WHERE notifiable_id = ? AND type = 'vehicle.requested'", [dispatcherUser.id]);
    expect(JSON.parse(notice!.data)).toMatchObject({ kind: "vehicle", event: "requested", vehicle_booking_id: uuid, actor: "Alice" });
    expect((await dispatcher.get("/api/v1/menu-badges")).body.data["/vehicles/dispatch"]).toBe(1);
    expect((await bob.get("/api/v1/menu-badges")).body.data["/vehicles/dispatch"]).toBeUndefined();
    expect((await bob.get("/api/v1/vehicle-bookings/dispatch")).status).toBe(403);
    expect((await dispatcher.get("/api/v1/vehicle-bookings/dispatch")).body.data.map((b: { id: string }) => b.id)).toEqual([uuid]);

    // ผู้จัดคิวเลือกรถ (ยังรออนุมัติ — ยังไม่แจ้งผู้จอง) → อนุมัติ → เลขไมล์เริ่มต้น = เลขไมล์ล่าสุดของคัน, แจ้งผู้จอง, แจ้งเตือนรออนุมัติหมดหน้าที่
    expect((await bob.put(`/api/v1/vehicle-bookings/${uuid}/vehicle`).send({ vehicle_id: van })).status).toBe(403);
    const assigned = await dispatcher.put(`/api/v1/vehicle-bookings/${uuid}/vehicle`).send({ vehicle_id: van });
    expect(assigned.body.data).toMatchObject({ status: "pending", vehicle: { id: van, name: "รถตู้ 1" }, start_mileage: 10000, assigned_by: "Dispatcher", can_approve: true });
    expect(await scalar("SELECT COUNT(*) FROM notifications WHERE notifiable_id = ?", [aliceUser.id])).toBe(0);
    expect((await bob.post(`/api/v1/vehicle-bookings/${uuid}/approve`).send({})).status).toBe(403);
    const approved = await dispatcher.post(`/api/v1/vehicle-bookings/${uuid}/approve`).send({});
    expect(approved.body.data).toMatchObject({ status: "confirmed", approved_by: "Dispatcher", can_approve: false });
    expect(await scalar("SELECT type FROM notifications WHERE notifiable_id = ? ORDER BY created_at DESC LIMIT 1", [aliceUser.id])).toBe("vehicle.approved");
    expect(Number(await scalar("SELECT read_at IS NOT NULL FROM notifications WHERE notifiable_id = ? AND type = 'vehicle.requested'", [dispatcherUser.id]))).toBe(1);
    expect((await dispatcher.get("/api/v1/menu-badges")).body.data["/vehicles/dispatch"]).toBe(0);

    // รถคันเดียวกัน ช่วงหลายวันที่ซ้อน = 422 บอกผู้จอง / ต่อกันพอดี และคันอื่น = ได้
    const multi = { start_on: day(0), start_time: "23:00", end_on: day(1), end_time: "09:00", purpose: "ออกต่างจังหวัดหลายวัน" };
    const clash = await bookOn(bob, dispatcher, van, multi);
    expect(clash.status).toBe(422);
    expect(clash.body.errors.vehicle_id[0]).toContain("Alice");
    expect((await bookOn(bob, dispatcher, van, { start_on: day(1), start_time: "17:00", end_on: day(2), end_time: "12:00" })).status).toBe(200);
    expect((await bookOn(bob, dispatcher, pickup, multi)).status).toBe(200);
    // ฟอร์มจองส่งรถมา = ไม่มีผล (ไม่ระบุรถเสมอ)
    expect((await bob.post("/api/v1/vehicle-bookings").send(booking({ vehicle_id: van, start_on: day(5), end_on: day(5) }))).body.data.vehicle).toBeNull();
    // ตรวจข้อมูล
    expect((await bob.post("/api/v1/vehicle-bookings").send(booking({ end_time: "08:00" }))).status).toBe(422);
    expect((await bob.post("/api/v1/vehicle-bookings").send(booking({ start_on: day(-2), end_on: day(-1) }))).status).toBe(422);
    expect((await bob.post("/api/v1/vehicle-bookings").send(booking({ purpose: "เที่ยว" }))).status).toBe(422);
    expect((await bob.post("/api/v1/vehicle-bookings").send(booking({ extras: ["คนขับ"] }))).status).toBe(422);
    expect((await bob.put(`/api/v1/vehicle-bookings/${uuid}`).send(booking())).status).toBe(403);

    // เจ้าของบันทึกเลขไมล์สิ้นสุด → เลขไมล์ล่าสุดของคันขยับ, จองคันนี้ครั้งต่อไปได้เลขไมล์ใหม่เป็นค่าเริ่มต้น
    expect((await alice.put(`/api/v1/vehicle-bookings/${uuid}/mileage`).send({ start_mileage: 10000, end_mileage: 9000 })).status).toBe(422);
    expect((await alice.put(`/api/v1/vehicle-bookings/${uuid}/mileage`).send({ start_mileage: 10000, end_mileage: 10250 })).body.data.end_mileage).toBe(10250);
    expect(await scalar("SELECT mileage FROM vehicles WHERE id = ?", [van])).toBe(10250);
    const next = await bookOn(bob, dispatcher, van, { start_on: day(3), end_on: day(3) });
    expect(next.body.data.start_mileage).toBe(10250);
    const history = (await dispatcher.get(`/api/v1/vehicles/${van}/mileage`)).body.data;
    expect(history.find((h: { booking_id: string }) => h.booking_id === uuid)).toMatchObject({ start_mileage: 10000, end_mileage: 10250, distance: 250, user_name: "Alice" });

    // ปฏิทิน: การจองหลายวันขึ้นทุกวันในช่วง
    const range = (await bob.get(`/api/v1/vehicle-bookings?from=${day(0)}&to=${day(0)}`)).body.data;
    // คำขอหลายวันของ Bob 2 รายการ (จัดรถตู้ไม่สำเร็จ = ยังรอจัดรถ / ได้กระบะ) — รออนุมัติ เจ้าของเห็นของตัวเอง
    expect(range).toHaveLength(2);
    // ผู้จัดคิวแก้การจองของคนอื่นได้ → แจ้งเจ้าของ
    expect((await dispatcher.put(`/api/v1/vehicle-bookings/${uuid}`).send(booking({ vehicle_id: van, passengers: 5 }))).body.data.passengers).toBe(5);
    // ยกเลิก → ช่วงเวลาว่าง / ลบ → หายจากรายการ
    expect((await alice.post(`/api/v1/vehicle-bookings/${uuid}/cancel`)).body.data.status).toBe("cancelled");
    expect((await alice.get("/api/v1/vehicle-bookings/mine?status=cancelled")).body.data.map((b: { id: string }) => b.id)).toEqual([uuid]);
    expect((await alice.delete(`/api/v1/vehicle-bookings/${uuid}`)).status).toBe(204);
    expect((await alice.get(`/api/v1/vehicle-bookings/${uuid}`)).status).toBe(404);
    expect((await dispatcher.delete(`/api/v1/vehicles/${van}`)).status).toBe(422);
    const actions = (await select<{ action: string }>("SELECT action FROM audit_logs WHERE action LIKE 'vehicle_booking.%'")).map((a) => a.action);
    expect(actions).toEqual(expect.arrayContaining(["vehicle_booking.created", "vehicle_booking.assigned", "vehicle_booking.returned", "vehicle_booking.updated", "vehicle_booking.cancelled", "vehicle_booking.deleted"]));
  });

  it("finished trips stay as history but mileage can still be recorded; options are managed with vehicle.manage", async () => {
    await seedOptions();
    const van = await makeVehicle("รถตู้ 2", 300);
    const user = await makeUser();
    const api = await as(user);
    const admin = await as(await makeUser({ role: "admin" }));
    const viewer = await as(await makeUser());
    const now = nowDb();
    const id = await insert("vehicle_bookings", {
      uuid: "21111111-2222-4333-8444-555555555555", vehicle_id: van, user_id: user.id, details: "เมื่อวาน", passengers: 2, purpose: "ใช้งานวันเดียว",
      start_on: day(-2), start_time: "08:00", end_on: day(-1), end_time: "18:00", start_mileage: 300, status: "confirmed", created_at: now, updated_at: now,
    });
    await insert("vehicle_booking_extras", { booking_id: id, name: "Easy Pass" });
    const past = (await api.get("/api/v1/vehicle-bookings/mine?status=past")).body.data;
    expect(past[0]).toMatchObject({ is_over: true, can_edit: false, can_cancel: false, can_delete: false, can_mileage: true });
    expect((await api.put(`/api/v1/vehicle-bookings/${past[0].id}`).send(booking({ vehicle_id: van }))).status).toBe(422);
    expect((await api.put(`/api/v1/vehicle-bookings/${past[0].id}/mileage`).send({ start_mileage: 300, end_mileage: 420 })).status).toBe(200);
    expect(await scalar("SELECT mileage FROM vehicles WHERE id = ?", [van])).toBe(420);

    expect((await viewer.post("/api/v1/dropdown-options/vehicle_extra").send({ name: "คนขับ" })).status).toBe(403);
    const easy = (await admin.get("/api/v1/dropdown-options/vehicle_extra?include_inactive=1")).body.data.find((o: { name: string }) => o.name === "Easy Pass");
    expect(easy.usage_count).toBe(1);
    expect((await admin.put(`/api/v1/dropdown-options/vehicle_extra/${easy.id}`).send({ name: "Easy Pass / M-Flow" })).status).toBe(200);
    expect(await scalar("SELECT name FROM vehicle_booking_extras WHERE booking_id = ?", [id])).toBe("Easy Pass / M-Flow");
  });

  it("vehicle type and fuel come from drop-down options; renaming an option updates the vehicles", async () => {
    const now = nowDb();
    for (const [list, name] of [["vehicle_type", "รถตู้"], ["vehicle_type", "รถเก๋ง"], ["vehicle_fuel", "ไฟฟ้า"], ["vehicle_fuel", "น้ำมัน"]]) {
      await insert("dropdown_options", { list, name, is_active: true, sort_order: 0, created_at: now, updated_at: now });
    }
    const admin = await as(await makeUser({ role: "admin" }), "th");
    const body = { name: "รถตู้ EV", seats: 10, vehicle_type: "รถตู้", fuel_type: "ไฟฟ้า" };
    expect((await admin.post("/api/v1/vehicles").send({ ...body, vehicle_type: "รถถัง" })).status).toBe(422);
    const created = await admin.post("/api/v1/vehicles").send(body);
    expect(created.body.data).toMatchObject({ vehicle_type: "รถตู้", fuel_type: "ไฟฟ้า" });
    const id = created.body.data.id;

    // ปิดใช้งานตัวเลือกแล้ว รถคันเดิมยังบันทึกค่าเดิมได้ แต่รถใหม่เลือกไม่ได้
    const ev = (await admin.get("/api/v1/dropdown-options/vehicle_fuel?include_inactive=1")).body.data.find((o: { name: string }) => o.name === "ไฟฟ้า");
    expect(ev.usage_count).toBe(1);
    await admin.put(`/api/v1/dropdown-options/vehicle_fuel/${ev.id}`).send({ name: "ไฟฟ้า", is_active: false });
    expect((await admin.put(`/api/v1/vehicles/${id}`).send(body)).status).toBe(200);
    expect((await admin.post("/api/v1/vehicles").send({ ...body, name: "คันใหม่" })).status).toBe(422);
    expect((await admin.put(`/api/v1/dropdown-options/vehicle_fuel/${ev.id}`).send({ name: "ไฟฟ้า (EV)", is_active: true })).status).toBe(200);
    expect(await scalar("SELECT fuel_type FROM vehicles WHERE id = ?", [id])).toBe("ไฟฟ้า (EV)");
  });
});

describe("vehicle booking approval", () => {
  it("bookings wait for a dispatcher: hidden from others' calendar until approved; reject needs a reason; owner edits re-queue", async () => {
    await seedOptions();
    const van = await makeVehicle("รถตู้ 1", 10000);
    const pickup = await makeVehicle("กระบะ 1", 5000);
    const aliceUser = await makeUser({ name: "Alice" });
    const alice = await as(aliceUser, "th");
    const bob = await as(await makeUser({ name: "Bob" }), "th");
    const dispatcher = await as(await makeUser({ role: "admin", name: "Dispatcher" }), "th");
    const calendar = (who: typeof alice, extra = "") => who.get(`/api/v1/vehicle-bookings?from=${day(1)}&to=${day(1)}${extra}`).then((r) => r.body.data.map((b: { id: string }) => b.id));

    const created = (await bookOn(alice, dispatcher, van)).body.data;
    expect(created).toMatchObject({ status: "pending", vehicle: { id: van }, can_mileage: false });
    // ปฏิทิน: เจ้าของเห็น (รออนุมัติ), คนอื่นไม่เห็น, ผู้จัดคิวเห็นเมื่อขอ include_pending
    expect(await calendar(alice)).toEqual([created.id]);
    expect(await calendar(bob)).toEqual([]);
    expect(await calendar(dispatcher, "&include_pending=1")).toEqual([created.id]);
    // รออนุมัติจองช่วงเวลาของรถไว้แล้ว
    const waiting = await bob.post("/api/v1/vehicle-bookings").send(booking());
    expect((await dispatcher.put(`/api/v1/vehicle-bookings/${waiting.body.data.id}/vehicle`).send({ vehicle_id: van })).status).toBe(422);
    expect((await bob.delete(`/api/v1/vehicle-bookings/${waiting.body.data.id}`)).status).toBe(204);

    // เปลี่ยนรถพร้อมอนุมัติ
    const approved = (await dispatcher.post(`/api/v1/vehicle-bookings/${created.id}/approve`).send({ vehicle_id: pickup })).body.data;
    expect(approved).toMatchObject({ status: "confirmed", vehicle: { id: pickup }, start_mileage: 5000 });
    expect(await calendar(bob)).toEqual([created.id]);
    expect((await dispatcher.post(`/api/v1/vehicle-bookings/${created.id}/approve`).send({})).status).toBe(422);

    // เจ้าของเปลี่ยนเวลาของการจองที่อนุมัติแล้ว → กลับเป็นรออนุมัติ + แจ้งผู้จัดคิวอีกครั้ง
    const edited = await alice.put(`/api/v1/vehicle-bookings/${created.id}`).send(booking({ vehicle_id: pickup, end_time: "15:00" }));
    expect(edited.body.data).toMatchObject({ status: "pending", approved_by: null });
    expect(await calendar(bob)).toEqual([]);

    // ไม่อนุมัติ: ต้องมีเหตุผล → ผู้จองได้แจ้งเตือน, ไปอยู่แท็บยกเลิกของผู้จอง, ช่วงเวลาว่างให้คนอื่น
    expect((await dispatcher.post(`/api/v1/vehicle-bookings/${created.id}/reject`).send({ reason: " " })).status).toBe(422);
    const rejected = (await dispatcher.post(`/api/v1/vehicle-bookings/${created.id}/reject`).send({ reason: "รถเข้าศูนย์" })).body.data;
    expect(rejected).toMatchObject({ status: "rejected", reject_reason: "รถเข้าศูนย์", rejected_by: "Dispatcher", can_edit: false });
    expect(await scalar("SELECT COUNT(*) FROM notifications WHERE notifiable_id = ? AND type = 'vehicle.rejected'", [aliceUser.id])).toBe(1);
    expect((await alice.get("/api/v1/vehicle-bookings/mine?status=cancelled")).body.data.map((b: { id: string }) => b.id)).toEqual([created.id]);
    expect((await bookOn(bob, dispatcher, pickup)).status).toBe(200);

    // ไม่มีรถ = อนุมัติไม่ได้
    const noCar = (await alice.post("/api/v1/vehicle-bookings").send(booking({ start_time: "18:00", end_time: "19:00" }))).body.data;
    expect((await dispatcher.post(`/api/v1/vehicle-bookings/${noCar.id}/approve`).send({})).status).toBe(422);
  });

  it("the booking form never takes a vehicle — even a dispatcher's own booking is unassigned and waits for approval", async () => {
    await seedOptions();
    const van = await makeVehicle("รถตู้ 1", 10000);
    const dispatcherUser = await makeUser({ role: "admin" });
    const own = (await (await as(dispatcherUser)).post("/api/v1/vehicle-bookings").send(booking({ vehicle_id: van }))).body.data;
    expect(own).toMatchObject({ status: "pending", vehicle: null, start_mileage: null });
  });
});

describe("vehicle and mileage after approval", () => {
  it("the requester cannot swap the vehicle once approved; mileage comes from the vehicle and is recorded once", async () => {
    await seedOptions();
    const van = await makeVehicle("รถตู้ 1", 10000);
    const pickup = await makeVehicle("กระบะ 1", 5000);
    const alice = await as(await makeUser({ name: "Alice" }), "th");
    const dispatcher = await as(await makeUser({ role: "admin", name: "Dispatcher" }), "th");

    // เลขไมล์จากฟอร์มจองไม่มีผล — เริ่มต้น = เลขไมล์ล่าสุดของคัน
    const requested = (await alice.post("/api/v1/vehicle-bookings").send(booking({ vehicle_id: van, start_mileage: 1, end_mileage: 2 }))).body.data;
    expect(requested).toMatchObject({ vehicle: null, start_mileage: null, end_mileage: null });
    const created = (await dispatcher.put(`/api/v1/vehicle-bookings/${requested.id}/vehicle`).send({ vehicle_id: van })).body.data;
    expect(created).toMatchObject({ start_mileage: 10000, end_mileage: null, vehicle: { mileage: 10000 } });
    await dispatcher.post(`/api/v1/vehicle-bookings/${created.id}/approve`).send({});

    // อนุมัติแล้ว: ผู้จองเปลี่ยนรถไม่ได้ / ผู้จัดคิวเปลี่ยนได้
    const mine = (await alice.get(`/api/v1/vehicle-bookings/${created.id}`)).body.data;
    expect(mine.can_change_vehicle).toBe(false);
    // ฟอร์มแก้ไขส่งรถอื่นมา = ไม่มีผล (รถเดิมคงไว้)
    const swap = await alice.put(`/api/v1/vehicle-bookings/${created.id}`).send(booking({ vehicle_id: pickup }));
    expect(swap.status).toBe(200);
    expect(swap.body.data.vehicle.id).toBe(van);
    expect((await dispatcher.get(`/api/v1/vehicle-bookings/${created.id}`)).body.data.can_change_vehicle).toBe(true);

    // เลขไมล์: ถึงเวลาใช้รถแล้ว → mileage_due; บันทึกเลขไมล์สิ้นสุด (เริ่มต้น = ล่าสุดของคัน ณ ตอนบันทึก) ได้ครั้งเดียว
    await exec("UPDATE vehicle_bookings SET start_on = ?, end_on = ? WHERE uuid = ?", [day(-1), day(-1), created.id]);
    await exec("UPDATE vehicles SET mileage = 10500 WHERE id = ?", [van]);
    expect((await alice.get(`/api/v1/vehicle-bookings/${created.id}`)).body.data).toMatchObject({ mileage_due: true, can_mileage: true });
    expect((await alice.put(`/api/v1/vehicle-bookings/${created.id}/mileage`).send({})).status).toBe(422);
    expect((await alice.put(`/api/v1/vehicle-bookings/${created.id}/mileage`).send({ end_mileage: 10400 })).status).toBe(422);
    const saved = (await alice.put(`/api/v1/vehicle-bookings/${created.id}/mileage`).send({ start_mileage: 1, end_mileage: 10620 })).body.data;
    expect(saved).toMatchObject({ start_mileage: 10500, end_mileage: 10620, mileage_due: false, can_mileage: false });
    expect(Number(await scalar("SELECT mileage FROM vehicles WHERE id = ?", [van]))).toBe(10620);
    expect((await alice.put(`/api/v1/vehicle-bookings/${created.id}/mileage`).send({ end_mileage: 10700 })).status).toBe(422);
    // ผู้จัดคิวแก้ได้
    expect((await dispatcher.put(`/api/v1/vehicle-bookings/${created.id}/mileage`).send({ start_mileage: 10500, end_mileage: 10650 })).body.data).toMatchObject({ end_mileage: 10650 });
  });
});

describe("vehicle swap", () => {
  it("a dispatcher gives vehicle A to booking 2 (vehicle B) and booking 1 on A switches to B — confirmed first, owner notified", async () => {
    await seedOptions();
    const a = await makeVehicle("รถ A", 10000);
    const b = await makeVehicle("รถ B", 20000);
    const aliceUser = await makeUser({ name: "Alice" });
    const alice = await as(aliceUser, "th");
    const bob = await as(await makeUser({ name: "Bob" }), "th");
    const dispatcher = await as(await makeUser({ role: "admin", name: "Dispatcher" }), "th");
    const when = { start_on: day(2), end_on: day(2) };
    const one = (await bookOn(alice, dispatcher, a, when)).body.data.id;
    const two = (await bookOn(bob, dispatcher, b, { ...when, start_time: "09:00", end_time: "12:00" })).body.data.id;
    expect((await dispatcher.post(`/api/v1/vehicle-bookings/${one}/approve`).send({})).status).toBe(200);

    // อนุมัติรายการ 2 พร้อมเลือกรถ A → ถามยืนยันการสลับก่อน
    const ask = await dispatcher.post(`/api/v1/vehicle-bookings/${two}/approve`).send({ vehicle_id: a });
    expect(ask.status).toBe(409);
    expect(ask.body).toMatchObject({ code: "swap_available", swap: { id: one, owner: "Alice", vehicle: "รถ A", to_vehicle: "รถ B" } });
    const done = await dispatcher.post(`/api/v1/vehicle-bookings/${two}/approve`).send({ vehicle_id: a, swap: true });
    expect(done.status).toBe(200);
    expect(done.body.data).toMatchObject({ status: "confirmed", vehicle: { id: a } });
    const moved = (await alice.get(`/api/v1/vehicle-bookings/${one}`)).body.data;
    expect(moved).toMatchObject({ status: "confirmed", vehicle: { id: b }, start_mileage: 20000 });
    expect(Number(await scalar("SELECT COUNT(*) FROM audit_logs WHERE action = 'vehicle_booking.swapped'"))).toBe(1);
    expect(Number(await scalar("SELECT COUNT(*) FROM notifications WHERE notifiable_id = ? AND data->>'$.event' = 'assigned'", [aliceUser.id]))).toBe(1);

    // เปลี่ยนรถของรายการที่อนุมัติแล้วกลับ (PUT /vehicle) ก็สลับได้เช่นกัน
    expect((await dispatcher.put(`/api/v1/vehicle-bookings/${one}/vehicle`).send({ vehicle_id: a })).status).toBe(409);
    expect((await dispatcher.put(`/api/v1/vehicle-bookings/${one}/vehicle`).send({ vehicle_id: a, swap: true })).status).toBe(200);
    expect((await bob.get(`/api/v1/vehicle-bookings/${two}`)).body.data.vehicle.id).toBe(b);
  });

  it("no swap when the booking has no vehicle yet or the other booking cannot use the freed vehicle", async () => {
    await seedOptions();
    const a = await makeVehicle("รถ A");
    const b = await makeVehicle("รถ B");
    const alice = await as(await makeUser({ name: "Alice" }), "th");
    const bob = await as(await makeUser({ name: "Bob" }), "th");
    const carol = await as(await makeUser({ name: "Carol" }), "th");
    const dispatcher = await as(await makeUser({ role: "admin" }), "th");
    const when = { start_on: day(2), end_on: day(2) };
    await bookOn(alice, dispatcher, a, when);
    const none = (await bob.post("/api/v1/vehicle-bookings").send(booking(when))).body.data.id;
    // ยังไม่มีรถเดิมให้แลก = รถไม่ว่าง (422)
    expect((await dispatcher.put(`/api/v1/vehicle-bookings/${none}/vehicle`).send({ vehicle_id: a })).status).toBe(422);
    // รถ B ของ Carol ติด Bob อีกรายการช่วงเดียวกัน → Alice ใช้รถ B ไม่ได้ = ไม่สลับ
    const carolB = (await bookOn(carol, dispatcher, b, { ...when, start_time: "08:00", end_time: "09:00" })).body.data.id;
    await bob.post("/api/v1/vehicle-bookings").send(booking({ ...when, vehicle_id: null }));
    expect((await dispatcher.put(`/api/v1/vehicle-bookings/${carolB}/vehicle`).send({ vehicle_id: a })).status).toBe(409);
  });
});

describe("vehicle return and overdue", () => {
  it("an approved booking past its end time without a return is overdue: red bar data, badges, daily notices; returning needs the end mileage", async () => {
    await seedOptions();
    const { notifyOverdueVehicles } = await import("../src/routes/vehicles.js");
    const van = await makeVehicle("รถตู้ 1", 10000);
    const aliceUser = await makeUser({ name: "Alice" });
    const alice = await as(aliceUser, "th");
    const bob = await as(await makeUser({ name: "Bob" }), "th");
    const dispatcherUser = await makeUser({ role: "admin", name: "Dispatcher" });
    const dispatcher = await as(dispatcherUser, "th");

    const requested = (await alice.post("/api/v1/vehicle-bookings").send(booking())).body.data;
    await dispatcher.post(`/api/v1/vehicle-bookings/${requested.id}/approve`).send({ vehicle_id: van });
    // ยังไม่ถึงเวลาสิ้นสุด = ไม่เลยกำหนด
    expect((await alice.get(`/api/v1/vehicle-bookings/${requested.id}`)).body.data).toMatchObject({ is_overdue: false, can_return: true, returned_at: null });
    expect(await notifyOverdueVehicles()).toBe(0);

    // ใช้รถเมื่อ 3 วันก่อน ยังไม่คืน → เลยกำหนด
    await exec("UPDATE vehicle_bookings SET start_on = ?, end_on = ? WHERE uuid = ?", [day(-3), day(-3), requested.id]);
    expect((await alice.get(`/api/v1/vehicle-bookings/${requested.id}`)).body.data).toMatchObject({ is_overdue: true, can_return: true, mileage_due: true });
    // ปฏิทินเดือนนี้ (ช่วงหลังวันสิ้นสุด) ยังแสดงรายการเลยกำหนด ให้ลากแถบถึงวันนี้
    const cal = (await bob.get(`/api/v1/vehicle-bookings?from=${day(0)}&to=${day(1)}&include_overdue=1`)).body.data;
    // ไม่ขอ include_overdue (ไทม์ไลน์รายวัน / ตรวจรถว่าง) = ตามช่วงวันที่ปกติ
    expect((await bob.get(`/api/v1/vehicle-bookings?from=${day(0)}&to=${day(1)}`)).body.data.some((b: { id: string }) => b.id === requested.id)).toBe(false);
    expect(cal.find((b: { id: string }) => b.id === requested.id)).toMatchObject({ is_overdue: true, user: { name: "Alice" } });
    // ตัวเลขเมนู + แท็บ
    const mineBadges = (await alice.get("/api/v1/menu-badges")).body.data;
    expect(mineBadges).toMatchObject({ "/vehicles/mine": 1, "/vehicles/mine?status=past": 1 });
    expect((await bob.get("/api/v1/menu-badges")).body.data["/vehicles/mine"]).toBe(0);
    expect((await dispatcher.get("/api/v1/menu-badges")).body.data).toMatchObject({ "/vehicles/dispatch": 1, "/vehicles/dispatch?status=overdue": 1, "/vehicles/dispatch?status=pending": 0 });
    expect((await dispatcher.get("/api/v1/vehicle-bookings/dispatch?status=overdue")).body.data.map((b: { id: string }) => b.id)).toEqual([requested.id]);
    expect((await bob.get("/api/v1/vehicle-bookings/dispatch?status=overdue")).status).toBe(403);

    // แจ้งเตือนวันละครั้ง — ผู้จอง + ผู้จัดคิว
    expect(await notifyOverdueVehicles()).toBe(1);
    expect(await notifyOverdueVehicles()).toBe(0);
    const notices = await select<{ notifiable_id: number; data: string }>("SELECT notifiable_id, data FROM notifications WHERE type = 'vehicle.overdue'");
    expect(notices.map((n) => Number(n.notifiable_id)).sort((a, z) => a - z)).toEqual([aliceUser.id, dispatcherUser.id].sort((a, z) => a - z));
    expect(JSON.parse(notices[0].data)).toMatchObject({ kind: "vehicle", event: "overdue", vehicle_booking_id: requested.id, owner: "Alice" });
    // วันใหม่ = แจ้งใหม่ (แจ้งเตือนเดิมอ่านแล้ว)
    await exec("UPDATE vehicle_bookings SET overdue_notified_on = ? WHERE uuid = ?", [day(-1), requested.id]);
    expect(await notifyOverdueVehicles()).toBe(1);
    expect(Number(await scalar("SELECT COUNT(*) FROM notifications WHERE type = 'vehicle.overdue' AND read_at IS NULL"))).toBe(2);

    // คืนรถ: เลขไมล์สิ้นสุดบังคับ และต้อง ≥ เลขไมล์เริ่มต้น / คนอื่นคืนไม่ได้
    expect((await bob.post(`/api/v1/vehicle-bookings/${requested.id}/return`).send({ end_mileage: 10100 })).status).toBe(403);
    const noMileage = await alice.post(`/api/v1/vehicle-bookings/${requested.id}/return`).send({});
    expect(noMileage.status).toBe(422);
    expect(noMileage.body.errors.end_mileage).toBeTruthy();
    expect((await alice.post(`/api/v1/vehicle-bookings/${requested.id}/return`).send({ end_mileage: 9000 })).status).toBe(422);
    const returned = (await alice.post(`/api/v1/vehicle-bookings/${requested.id}/return`).send({ end_mileage: 10180 })).body.data;
    expect(returned).toMatchObject({ start_mileage: 10000, end_mileage: 10180, is_overdue: false, can_return: false, mileage_due: false, returned_by: "Alice" });
    expect(returned.returned_at).toBeTruthy();
    expect(Number(await scalar("SELECT mileage FROM vehicles WHERE id = ?", [van]))).toBe(10180);
    expect(Number(await scalar("SELECT COUNT(*) FROM notifications WHERE type = 'vehicle.overdue' AND read_at IS NULL"))).toBe(0);
    expect(Number(await scalar("SELECT COUNT(*) FROM audit_logs WHERE action = 'vehicle_booking.returned'"))).toBe(1);
    // หายจากเลยกำหนด / ตัวเลข / ปฏิทินนอกช่วง
    expect((await alice.get("/api/v1/menu-badges")).body.data["/vehicles/mine"]).toBe(0);
    expect((await dispatcher.get("/api/v1/menu-badges")).body.data["/vehicles/dispatch"]).toBe(0);
    expect((await bob.get(`/api/v1/vehicle-bookings?from=${day(0)}&to=${day(1)}&include_overdue=1`)).body.data.some((b: { id: string }) => b.id === requested.id)).toBe(false);
    expect(await notifyOverdueVehicles()).toBe(0);
    // คืนซ้ำไม่ได้ (ผู้จัดคิวแก้เลขไมล์ได้ที่ PUT .../mileage)
    expect((await alice.post(`/api/v1/vehicle-bookings/${requested.id}/return`).send({ end_mileage: 10200 })).status).toBe(422);
    expect((await dispatcher.post(`/api/v1/vehicle-bookings/${requested.id}/return`).send({ end_mileage: 10200 })).status).toBe(422);
    expect((await dispatcher.put(`/api/v1/vehicle-bookings/${requested.id}/mileage`).send({ end_mileage: 10190 })).body.data).toMatchObject({ start_mileage: 10000, end_mileage: 10190 });
  });

  it("the requester's end-mileage record counts as the return; a dispatcher can return on the requester's behalf", async () => {
    await seedOptions();
    const van = await makeVehicle("รถตู้ 1", 10000);
    const alice = await as(await makeUser({ name: "Alice" }), "th");
    const dispatcher = await as(await makeUser({ role: "admin", name: "Dispatcher" }), "th");
    const make = async (offset: number) => {
      const b = (await alice.post("/api/v1/vehicle-bookings").send(booking({ start_on: day(offset + 5), end_on: day(offset + 5) }))).body.data;
      await dispatcher.post(`/api/v1/vehicle-bookings/${b.id}/approve`).send({ vehicle_id: van });
      await exec("UPDATE vehicle_bookings SET start_on = ?, end_on = ? WHERE uuid = ?", [day(offset), day(offset), b.id]);
      return b.id as string;
    };
    const a = await make(-2);
    const viaMileage = (await alice.put(`/api/v1/vehicle-bookings/${a}/mileage`).send({ end_mileage: 10050 })).body.data;
    expect(viaMileage).toMatchObject({ is_overdue: false, returned_by: "Alice" });
    expect(viaMileage.returned_at).toBeTruthy();

    const b = await make(-1);
    const byDispatcher = await dispatcher.post(`/api/v1/vehicle-bookings/${b}/return`).send({});
    expect(byDispatcher.status).toBe(422);
    expect((await dispatcher.post(`/api/v1/vehicle-bookings/${b}/return`).send({ end_mileage: 10100 })).body.data).toMatchObject({ start_mileage: 10050, end_mileage: 10100, returned_by: "Dispatcher", is_overdue: false });
  });
});
