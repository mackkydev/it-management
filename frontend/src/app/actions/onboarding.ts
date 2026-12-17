"use server";

import { revalidatePath } from "next/cache";
import { getI18n } from "@/i18n/server";
import { toActionResult, type ActionResult } from "@/lib/action-result";
import { ApiError, apiFetch } from "@/lib/api";
import type { OnboardingCredential, OnboardingItem, OnboardingRequest, OnboardingReveal } from "@/lib/types";

const validId = (id: unknown): id is number => Number.isInteger(id) && (id as number) > 0;

/** ข้อมูลที่ฟอร์มส่ง — ตรงกับช่องของแบบฟอร์ม FM-HRM-03 */
export type OnboardingInput = Pick<OnboardingRequest, "employee_name" | "employee_name_en" | "position" | "department" | "phone" | "work_start_date" | "access" | "it_signed_on" | "dept_signed_on" | "hr_signed_on" | "receiver_signed_on"> & {
  branch_id: number | null;
  items: OnboardingItem[];
};

/** เพิ่ม / แก้ไขใบคำขอสิทธิ์พนักงานใหม่ — onboarding.manage (API ตรวจซ้ำ) */
export async function saveOnboarding(id: number | null, input: OnboardingInput): Promise<ActionResult & { id?: number }> {
  const { t } = await getI18n();
  if (id !== null && !validId(id)) return { message: t("common.saveFailed") };
  try {
    const res = await apiFetch<{ data: { id: number } }>(id === null ? "/onboarding" : `/onboarding/${id}`, { method: id === null ? "POST" : "PUT", body: JSON.stringify(input) });
    revalidatePath("/onboarding");
    return { ok: true, id: res.data.id, message: t("onboarding.saved") };
  } catch (e) {
    return toActionResult(e);
  }
}

export type OnboardingStep = "send" | "accept" | "it-done" | "acknowledge";
const STEP_DONE = { send: "onboarding.flow.sent", accept: "onboarding.flow.accepted", "it-done": "onboarding.flow.itDoneSent", acknowledge: "onboarding.flow.acknowledged" } as const;

/** ขั้นของลำดับงาน: ฝ่ายบุคคลส่งฝ่าย IT / ฝ่าย IT รับงาน / ฝ่าย IT แจ้งเสร็จ / ฝ่ายบุคคลรับงาน (API ตรวจสิทธิ์ + ขั้น) */
export async function onboardingStep(id: number, step: OnboardingStep): Promise<ActionResult> {
  const { t } = await getI18n();
  if (!validId(id) || !(step in STEP_DONE)) return { message: t("common.saveFailed") };
  try {
    await apiFetch(`/onboarding/${id}/${step}`, { method: "POST" });
  } catch (e) {
    return toActionResult(e);
  }
  revalidatePath("/onboarding");
  return { ok: true, message: t(STEP_DONE[step]) };
}

/** ฝ่าย IT บันทึกแถวข้อมูลบัญชี (แถวแรก IT-System) + รหัสเปิดดู (เว้นว่าง = คงเดิม) */
export async function saveOnboardingCredentials(id: number, rows: OnboardingCredential[], viewPassword: string): Promise<ActionResult> {
  const { t } = await getI18n();
  if (!validId(id)) return { message: t("common.saveFailed") };
  try {
    await apiFetch(`/onboarding/${id}/credentials`, { method: "PUT", body: JSON.stringify({ rows, ...(viewPassword ? { view_password: viewPassword } : {}) }) });
  } catch (e) {
    return toActionResult(e);
  }
  revalidatePath(`/onboarding/${id}`);
  return { ok: true, message: t("onboarding.creds.saved") };
}

/** เปิดดูข้อมูลบัญชีด้วยรหัสเปิดดู — ผิดครบ 5 ครั้ง API ล็อก 15 นาที (429 + ข้อความเวลา) */
export async function revealOnboardingCredentials(id: number, password: string): Promise<ActionResult & { data?: OnboardingReveal }> {
  const { t } = await getI18n();
  if (!validId(id)) return { message: t("common.saveFailed") };
  try {
    const res = await apiFetch<{ data: OnboardingReveal }>(`/onboarding/${id}/credentials/reveal`, { method: "POST", body: JSON.stringify({ password }) });
    return { ok: true, data: res.data };
  } catch (e) {
    if (e instanceof ApiError && e.status === 429 && e.body.message) return { message: e.body.message };
    return toActionResult(e);
  }
}

/** สร้างผู้ใช้ IT-System จากแถว IT-System ของใบคำขอ (users.create — API ตรวจ) */
export async function createOnboardingUser(id: number, email: string): Promise<ActionResult> {
  const { t } = await getI18n();
  if (!validId(id)) return { message: t("common.saveFailed") };
  try {
    await apiFetch(`/onboarding/${id}/create-user`, { method: "POST", body: JSON.stringify({ email }) });
  } catch (e) {
    return toActionResult(e);
  }
  revalidatePath(`/onboarding/${id}`);
  return { ok: true, message: t("onboarding.createUser.created") };
}

export async function deleteOnboarding(id: number): Promise<ActionResult> {
  const { t } = await getI18n();
  if (!validId(id)) return { message: t("common.saveFailed") };
  try {
    await apiFetch(`/onboarding/${id}`, { method: "DELETE" });
  } catch (e) {
    return toActionResult(e);
  }
  revalidatePath("/onboarding");
  return { ok: true, message: t("onboarding.deleted") };
}
