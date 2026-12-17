"use server";

import { revalidatePath } from "next/cache";
import { getI18n } from "@/i18n/server";
import { toActionResult, type ActionResult } from "@/lib/action-result";
import { ApiError, apiFetch } from "@/lib/api";
import { branchQuery, selectedBranch } from "@/lib/booking-scope";
import type { Vehicle, VehicleBooking, VehicleDriver } from "@/lib/types";

const UUID_RE = /^[0-9a-f-]{36}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const validId = (id: number) => Number.isInteger(id) && id > 0;
const num = (v: string) => (v.trim() === "" ? null : Number(v));

const refresh = () => {
  for (const p of ["/vehicles", "/vehicles/mine", "/vehicles/dispatch", "/vehicles/manage"]) revalidatePath(p);
};

/* ---------------------------------------------------------------- การจอง */

/** การจองที่ยืนยันแล้วที่คาบเกี่ยวช่วงวัน (เปลี่ยนเดือน / ตรวจรถว่างในฟอร์ม) — ช่วงไม่เกิน 62 วัน; overdue = รวมที่เลยกำหนดคืนรถ (ปฏิทินเดือน) */
export async function loadVehicleBookings(from: string, to: string, overdue = false): Promise<VehicleBooking[]> {
  if (!DATE_RE.test(from) || !DATE_RE.test(to)) return [];
  try {
    const branch = await selectedBranch("vehicle");
    return (await apiFetch<{ data: VehicleBooking[] }>(`/vehicle-bookings?${new URLSearchParams({ from, to, ...branchQuery(branch), ...(overdue ? { include_overdue: "1" } : {}) })}`)).data;
  } catch (e) {
    if (e instanceof ApiError) return [];
    throw e;
  }
}

export interface VehicleBookingValues {
  vehicle_id: string;
  details: string;
  passengers: string;
  purpose: string;
  extras: string[];
  note: string;
  /** ขอคนขับรถ (เลือกเพิ่มเติม — แสดงเป็นตัวแรก) */
  needs_driver: boolean;
  start_on: string;
  start_time: string;
  end_on: string;
  end_time: string;
  start_mileage: string;
  end_mileage: string;
}

/** จองใหม่ (id = null) / แก้ไขการจอง */
export async function saveVehicleBooking(id: string | null, v: VehicleBookingValues): Promise<ActionResult<keyof VehicleBookingValues> & { id?: string; status?: VehicleBooking["status"] }> {
  const { t } = await getI18n();
  if (id !== null && !UUID_RE.test(id)) return { message: t("common.saveFailed") };
  try {
    // จองใหม่: สาขาที่ขอใช้ = สาขาที่เลือกดูอยู่ (ไม่เลือก = สาขาของผู้จอง) — แก้ไข = คงสาขาเดิม
    const branch = id ? null : await selectedBranch("vehicle");
    const res = await apiFetch<{ data: VehicleBooking }>(id ? `/vehicle-bookings/${id}` : "/vehicle-bookings", {
      method: id ? "PUT" : "POST",
      body: JSON.stringify({
        vehicle_id: Number(v.vehicle_id) || null,
        ...(branch ? { branch_id: branch } : {}),
        details: v.details.trim(),
        passengers: Number(v.passengers) || null,
        purpose: v.purpose,
        extras: v.extras,
        note: v.note.trim() || null,
        needs_driver: v.needs_driver,
        start_on: v.start_on,
        start_time: v.start_time,
        end_on: v.end_on,
        end_time: v.end_time,
        start_mileage: num(v.start_mileage),
        end_mileage: num(v.end_mileage),
      }),
    });
    refresh();
    return { ok: true, id: res.data.id, status: res.data.status };
  } catch (e) {
    return toActionResult(e);
  }
}

type BookingResult = ActionResult<"vehicle_id" | "driver_id" | "start_mileage" | "end_mileage" | "status" | "reason"> & { booking?: VehicleBooking };

/** ผู้จัดคิวรถเลือก / เปลี่ยน / เอารถออก (vehicleId = null) — swap = ยืนยันสลับรถกับการจองที่ใช้รถคันนั้นอยู่ */
export async function assignVehicle(id: string, vehicleId: number | null, swap = false): Promise<BookingResult> {
  const { t } = await getI18n();
  if (!UUID_RE.test(id) || (vehicleId !== null && !validId(vehicleId))) return { message: t("common.saveFailed") };
  try {
    const res = await apiFetch<{ data: VehicleBooking }>(`/vehicle-bookings/${id}/vehicle`, { method: "PUT", body: JSON.stringify({ vehicle_id: vehicleId, ...(swap ? { swap: true } : {}) }) });
    refresh();
    return { ok: true, booking: res.data, message: t("vehicle.dispatch.assigned") };
  } catch (e) {
    return toActionResult(e);
  }
}

/** ผู้จัดคิวรถอนุมัติ (เลือก/เปลี่ยนรถพร้อมกันได้ — vehicleId = null = ใช้รถเดิม; swap = ยืนยันสลับรถ; driverId = คนขับ เมื่อผู้จองขอคนขับ) */
export async function approveVehicleBooking(id: string, vehicleId: number | null, swap = false, driverId: number | null = null): Promise<BookingResult> {
  const { t } = await getI18n();
  if (!UUID_RE.test(id) || (vehicleId !== null && !validId(vehicleId)) || (driverId !== null && !validId(driverId))) return { message: t("common.saveFailed") };
  try {
    const res = await apiFetch<{ data: VehicleBooking }>(`/vehicle-bookings/${id}/approve`, {
      method: "POST",
      body: JSON.stringify({ ...(vehicleId ? { vehicle_id: vehicleId } : {}), ...(driverId ? { driver_id: driverId } : {}), ...(swap ? { swap: true } : {}) }),
    });
    refresh();
    return { ok: true, booking: res.data, message: t("vehicle.approval.approvedDone") };
  } catch (e) {
    return toActionResult(e);
  }
}

/** ผู้จัดคิวรถไม่อนุมัติ (ต้องมีเหตุผล) */
export async function rejectVehicleBooking(id: string, reason: string): Promise<ActionResult<"reason" | "status">> {
  const { t } = await getI18n();
  if (!UUID_RE.test(id)) return { message: t("common.saveFailed") };
  if (!reason.trim()) return { errors: { reason: t("vehicle.approval.reasonRequired") }, message: t("common.checkInput") };
  try {
    await apiFetch(`/vehicle-bookings/${id}/reject`, { method: "POST", body: JSON.stringify({ reason: reason.trim() }) });
    refresh();
    return { ok: true, message: t("vehicle.approval.rejectedDone") };
  } catch (e) {
    return toActionResult(e);
  }
}

/** คืนรถ — เลขไมล์สิ้นสุด (บังคับ, ไม่น้อยกว่าเลขไมล์เริ่มต้น) */
export async function returnVehicle(id: string, end: string): Promise<BookingResult> {
  const { t } = await getI18n();
  if (!UUID_RE.test(id)) return { message: t("common.saveFailed") };
  try {
    const res = await apiFetch<{ data: VehicleBooking }>(`/vehicle-bookings/${id}/return`, { method: "POST", body: JSON.stringify({ end_mileage: num(end) }) });
    refresh();
    return { ok: true, booking: res.data, message: t("vehicle.mileage.returnedDone") };
  } catch (e) {
    return toActionResult(e);
  }
}

/** บันทึกเลขไมล์เริ่มต้น / สิ้นสุด (ระหว่าง / หลังใช้งาน) */
export async function saveMileage(id: string, start: string, end: string): Promise<BookingResult> {
  const { t } = await getI18n();
  if (!UUID_RE.test(id)) return { message: t("common.saveFailed") };
  try {
    const res = await apiFetch<{ data: VehicleBooking }>(`/vehicle-bookings/${id}/mileage`, { method: "PUT", body: JSON.stringify({ start_mileage: num(start), end_mileage: num(end) }) });
    refresh();
    return { ok: true, booking: res.data, message: t("vehicle.mileage.saved") };
  } catch (e) {
    return toActionResult(e);
  }
}

/** ยกเลิกการจอง — ผู้จัดคิวยกเลิกการจองของคนอื่นต้องมีเหตุผล (แจ้งผู้จองพร้อมเหตุผล) */
export async function cancelVehicleBooking(id: string, reason = ""): Promise<ActionResult<"reason" | "status">> {
  const { t } = await getI18n();
  if (!UUID_RE.test(id)) return { message: t("common.saveFailed") };
  try {
    await apiFetch(`/vehicle-bookings/${id}/cancel`, { method: "POST", body: JSON.stringify(reason.trim() ? { reason: reason.trim() } : {}) });
  } catch (e) {
    return toActionResult(e);
  }
  refresh();
  return { ok: true };
}

export async function deleteVehicleBooking(id: string): Promise<ActionResult> {
  const { t } = await getI18n();
  if (!UUID_RE.test(id)) return { message: t("common.saveFailed") };
  try {
    await apiFetch(`/vehicle-bookings/${id}`, { method: "DELETE" });
  } catch (e) {
    return toActionResult(e);
  }
  refresh();
  return { ok: true };
}

/* ---------------------------------------------------------------- รถ */

export interface VehicleValues {
  name: string;
  plate_no: string;
  branch_id: string;
  seats: string;
  parking: string;
  description: string;
  mileage: string;
  vehicle_type: string;
  fuel_type: string;
  is_active: boolean;
  sort_order: string;
}

export async function saveVehicle(id: number | null, v: VehicleValues): Promise<ActionResult<keyof VehicleValues> & { vehicle?: Vehicle }> {
  const { t } = await getI18n();
  if (id !== null && !validId(id)) return { message: t("common.saveFailed") };
  try {
    const res = await apiFetch<{ data: Vehicle }>(id ? `/vehicles/${id}` : "/vehicles", {
      method: id ? "PUT" : "POST",
      body: JSON.stringify({
        name: v.name.trim(),
        plate_no: v.plate_no.trim() || null,
        // สาขาเปลี่ยนได้ตอนเพิ่มเท่านั้น — รถที่มีอยู่แล้วใช้ "ย้ายสาขา" (transferVehicle)
        ...(id ? {} : { branch_id: Number(v.branch_id) || null }),
        vehicle_type: v.vehicle_type || null,
        fuel_type: v.fuel_type || null,
        seats: Number(v.seats) || null,
        parking: v.parking.trim() || null,
        description: v.description.trim() || null,
        mileage: num(v.mileage),
        is_active: v.is_active,
        sort_order: Number(v.sort_order) || 0,
      }),
    });
    refresh();
    return { ok: true, vehicle: res.data };
  } catch (e) {
    return toActionResult(e);
  }
}

export async function deleteVehicle(id: number): Promise<ActionResult> {
  const { t } = await getI18n();
  if (!validId(id)) return { message: t("common.saveFailed") };
  try {
    await apiFetch(`/vehicles/${id}`, { method: "DELETE" });
  } catch (e) {
    return toActionResult(e);
  }
  refresh();
  return { ok: true };
}

export async function uploadVehicleImages(id: number, form: FormData): Promise<ActionResult & { vehicle?: Vehicle }> {
  const { t } = await getI18n();
  if (!validId(id)) return { message: t("common.saveFailed") };
  const body = new FormData();
  form.getAll("images").forEach((f, i) => {
    if (f instanceof File && f.size > 0) body.set(`images[${i}]`, f, f.name);
  });
  try {
    const res = await apiFetch<{ data: Vehicle }>(`/vehicles/${id}/images`, { method: "POST", body });
    refresh();
    return { ok: true, vehicle: res.data };
  } catch (e) {
    return toActionResult(e);
  }
}

export async function updateVehicleImage(id: number, imageId: number, action: "primary" | "delete"): Promise<ActionResult & { vehicle?: Vehicle }> {
  const { t } = await getI18n();
  if (!validId(id) || !validId(imageId)) return { message: t("common.saveFailed") };
  try {
    const res = await apiFetch<{ data: Vehicle }>(`/vehicles/${id}/images/${imageId}`, { method: action === "primary" ? "PUT" : "DELETE" });
    refresh();
    return { ok: true, vehicle: res.data };
  } catch (e) {
    return toActionResult(e);
  }
}

/** ย้ายรถไปสาขาอื่น (branchId = null → ใช้ร่วมกันทุกสาขา) — เก็บประวัติการย้าย */
export async function transferVehicle(id: number, branchId: number | null, note: string): Promise<ActionResult<"branch_id" | "note"> & { vehicle?: Vehicle }> {
  const { t } = await getI18n();
  if (!validId(id) || (branchId !== null && !validId(branchId))) return { message: t("common.saveFailed") };
  try {
    const res = await apiFetch<{ data: Vehicle }>(`/vehicles/${id}/transfer`, { method: "POST", body: JSON.stringify({ branch_id: branchId, note: note.trim() || null }) });
    refresh();
    revalidatePath(`/vehicles/manage/${id}/edit`);
    return { ok: true, vehicle: res.data, message: t("vehicle.transfer.done") };
  } catch (e) {
    return toActionResult(e);
  }
}

/* ---------------------------------------------------------------- คนขับรถ */

export interface DriverValues {
  name: string;
  nickname: string;
  branch_id: string;
  is_active: boolean;
}

/** เพิ่ม (id = null) / แก้ไขคนขับรถ */
export async function saveDriver(id: number | null, v: DriverValues): Promise<ActionResult<keyof DriverValues> & { driver?: VehicleDriver }> {
  const { t } = await getI18n();
  if (id !== null && !validId(id)) return { message: t("common.saveFailed") };
  try {
    const res = await apiFetch<{ data: VehicleDriver }>(id ? `/vehicle-drivers/${id}` : "/vehicle-drivers", {
      method: id ? "PUT" : "POST",
      body: JSON.stringify({ name: v.name.trim(), nickname: v.nickname.trim() || null, branch_id: v.branch_id ? Number(v.branch_id) : null, is_active: v.is_active }),
    });
    revalidatePath("/vehicles/drivers");
    return { ok: true, driver: res.data };
  } catch (e) {
    return toActionResult(e);
  }
}

export async function deleteDriver(id: number): Promise<ActionResult<"name">> {
  const { t } = await getI18n();
  if (!validId(id)) return { message: t("common.saveFailed") };
  try {
    await apiFetch(`/vehicle-drivers/${id}`, { method: "DELETE" });
    revalidatePath("/vehicles/drivers");
    return { ok: true };
  } catch (e) {
    return toActionResult(e);
  }
}
