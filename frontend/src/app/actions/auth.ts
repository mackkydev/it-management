"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getI18n } from "@/i18n/server";
import { ApiError, apiFetch, TOKEN_COOKIE } from "@/lib/api";
import type { User } from "@/lib/types";
import { consentVersions, POLICY_CONSENT_COOKIE } from "@/lib/policy-consent";
import { WELCOME_COOKIE } from "@/lib/welcome";

export interface LoginState {
  error?: string;
  email?: string;
  /** login ผ่านระบบต้นทาง (API User) */
  username?: string;
  connectionId?: string;
  /** รหัสผ่านถูกแล้ว — ต้องยืนยันขั้นที่ 2: verify = กรอกรหัสจากแอป, setup = ผู้ดูแลระบบที่ถูกบังคับต้องตั้ง 2FA ก่อน */
  twoFactor?: "verify" | "setup";
  /** รหัสผ่านถูกแล้ว แต่ต้องตั้งรหัสผ่านใหม่ก่อนใช้งาน (first = เข้าครั้งแรก / ผู้ดูแลรีเซ็ต, expired = หมดอายุตามรอบ) — แสดงช่องรหัสผ่านใหม่ในหน้า login */
  changePassword?: "first" | "expired";
  fieldErrors?: { new_password?: string; password_confirmation?: string };
  /** ตั้งรหัสผ่านใหม่จาก session เดิม (เปิดหน้า login ?change=1) — ต้องกรอกรหัสผ่านปัจจุบันเอง */
  resumed?: boolean;
}

/** ใบผ่านชั่วคราวระหว่าง login ขั้นที่ 1 → 2 (5 นาที) — เก็บใน httpOnly cookie ไม่ส่งให้ JavaScript ฝั่งเบราว์เซอร์ */
const CHALLENGE_COOKIE = "eam_2fa";

type LoginResult = { token: string; expires_at: string; user: User; recovery_codes?: string[]; password_expired?: boolean; password_change_required?: boolean };
type LoginResponse = LoginResult | { two_factor: "verify" | "setup"; challenge: string };

/** IP วง LAN ส่วนตัว (RFC1918) — ไม่นับ 127.0.0.0/8 เพราะเช็คแยกไว้แล้วว่าเป็น localhost */
const PRIVATE_LAN_HOST = /^(10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})$/;

/** cookie ต้องเป็น Secure เสมอ ยกเว้นเปิดผ่าน localhost หรือ IP วง LAN (ทดสอบข้ามเครื่องก่อนขึ้นระบบจริง — HTTP ล้วน จึงตั้ง Secure ไม่ได้) */
async function secureCookie(): Promise<boolean> {
  const host = ((await headers()).get("host") ?? "").replace(/:\d+$/, "").replace(/^\[|\]$/g, "").toLowerCase();
  if (host === "localhost" || host === "127.0.0.1" || host === "::1" || host.endsWith(".localhost")) return false;
  return !PRIVATE_LAN_HOST.test(host);
}

/** cookie ของ session: httpOnly + SameSite=Lax และ Secure (ยกเว้น localhost) */
async function startSession(result: LoginResult) {
  const secure = await secureCookie();
  const jar = await cookies();
  jar.set(TOKEN_COOKIE, result.token, { httpOnly: true, secure, sameSite: "lax", path: "/", expires: new Date(result.expires_at) });
  // ให้หน้าแรกหลัง login แสดงสรุปการแจ้งเตือนที่ยังไม่อ่าน / งานรออนุมัติ (ครั้งเดียว)
  jar.set(WELCOME_COOKIE, "1", { sameSite: "lax", path: "/", maxAge: 600, secure });
}

/**
 * นโยบายแสดงที่หน้า login: ติ๊กยอมรับก่อนรู้ว่าเป็นผู้ใช้คนไหน — จำฉบับที่ติ๊กไว้ใน cookie สั้นๆ
 * หลังเข้าสู่ระบบครบทุกขั้น (2FA / ตั้งรหัสผ่านใหม่) หน้า /policy-accept จึงบันทึกการยอมรับให้ — ไม่ติ๊ก = ล้างค่าเดิม (คนถัดไปใช้แทนกันไม่ได้)
 */
async function rememberPolicyConsent(formData: FormData) {
  const version = String(formData.get("policy_version") ?? "");
  const jar = await cookies();
  if (consentVersions(version).length) jar.set(POLICY_CONSENT_COOKIE, version, { httpOnly: true, secure: await secureCookie(), sameSite: "strict", path: "/", maxAge: 900 });
  else if (!formData.get("change_password")) jar.delete(POLICY_CONSENT_COOKIE);
}

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const { t } = await getI18n();
  // อีเมลหรือชื่อผู้ใช้ (ช่องเดียว)
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return { error: t("auth.required"), email };
  }
  await rememberPolicyConsent(formData);
  // ขั้นที่ 2: ตั้งรหัสผ่านใหม่ (session จากขั้นแรกเริ่มแล้ว) → บันทึกแล้วเข้าใช้งาน
  const stage = String(formData.get("change_password") ?? "");
  if (stage === "first" || stage === "expired") return saveNewPassword(stage, email, password, formData);

  let result: LoginResponse;
  try {
    result = await apiFetch("/auth/login", {
      method: "POST",
      body: JSON.stringify({ login: email, password, device_name: "web" }),
    });
  } catch (e) {
    if (e instanceof ApiError) {
      if (e.status === 429) return { error: t("auth.throttled"), email };
      return { error: e.body.errors?.email?.[0] ?? t("auth.failed"), email }; // ข้อความจาก API แปลตามภาษาแล้ว
    }
    return { error: t("auth.unreachable"), email };
  }

  if ("two_factor" in result) {
    const jar = await cookies();
    jar.set(CHALLENGE_COOKIE, result.challenge, { httpOnly: true, secure: await secureCookie(), sameSite: "strict", path: "/login", maxAge: 300 });
    return { twoFactor: result.two_factor, email };
  }
  await startSession(result);
  // ต้องตั้งรหัสผ่านใหม่ก่อนใช้งาน — แสดงช่องรหัสผ่านใหม่ + ยืนยัน ในหน้า login เลย (API ยังไม่ให้ใช้งานอื่นจนกว่าจะเปลี่ยน)
  if (result.password_expired) return { changePassword: result.password_change_required ? "first" : "expired", email };
  redirect("/"); // หน้าแรก = ภาพรวม (Dashboard)
}

/** บันทึกรหัสผ่านใหม่จากหน้า login (รหัสผ่านปัจจุบัน = ที่เพิ่งใช้เข้าสู่ระบบ) แล้วเข้าใช้งาน */
async function saveNewPassword(stage: "first" | "expired", email: string, current: string, formData: FormData): Promise<LoginState> {
  const { t } = await getI18n();
  const next = String(formData.get("new_password") ?? "");
  const confirmation = String(formData.get("password_confirmation") ?? "");
  const keep = { changePassword: stage, email, resumed: formData.get("resumed") === "1" } as const;
  if (!next) return { ...keep, fieldErrors: { new_password: t("auth.newPasswordRequired") } };
  if (next !== confirmation) return { ...keep, fieldErrors: { password_confirmation: t("auth.passwordMismatch") } };
  try {
    await apiFetch("/auth/password", { method: "PUT", body: JSON.stringify({ current_password: current, password: next, password_confirmation: confirmation }) });
  } catch (e) {
    if (e instanceof ApiError) {
      if (e.status === 429) return { ...keep, error: t("auth.throttled") };
      const errors = e.body.errors ?? {};
      if (errors.password?.[0]) return { ...keep, fieldErrors: { new_password: errors.password[0] } };
      return { ...keep, error: errors.current_password?.[0] ?? e.body.message ?? t("auth.failed") };
    }
    return { ...keep, error: t("auth.unreachable") };
  }
  redirect("/");
}

/** secret + QR ของแอปยืนยันตัวตน (ผู้ดูแลระบบที่ถูกบังคับ 2FA ตั้งระหว่าง login) */
export async function startLoginTwoFactorSetup(): Promise<{ secret?: string; qr_svg?: string; error?: string }> {
  const { t } = await getI18n();
  const challenge = (await cookies()).get(CHALLENGE_COOKIE)?.value;
  if (!challenge) return { error: t("auth.twoFactor.expired") };
  try {
    const res = await apiFetch<{ data: { secret: string; qr_svg: string } }>("/auth/login/2fa/setup", { method: "POST", body: JSON.stringify({ challenge }) });
    return { secret: res.data.secret, qr_svg: res.data.qr_svg };
  } catch (e) {
    if (e instanceof ApiError) return { error: e.body.errors?.code?.[0] ?? t("auth.twoFactor.expired") };
    return { error: t("auth.unreachable") };
  }
}

export interface TwoFactorState {
  error?: string;
  /** ตั้ง 2FA ระหว่าง login สำเร็จ — แสดง recovery codes ครั้งเดียว (session เริ่มแล้ว) */
  recoveryCodes?: string[];
}

/** login ขั้นที่ 2: รหัส 6 หลักจากแอป หรือ recovery code */
export async function verifyLoginTwoFactor(_prev: TwoFactorState, formData: FormData): Promise<TwoFactorState> {
  const { t } = await getI18n();
  const jar = await cookies();
  const challenge = jar.get(CHALLENGE_COOKIE)?.value;
  if (!challenge) return { error: t("auth.twoFactor.expired") };
  const code = String(formData.get("code") ?? "").replace(/\s/g, "");
  const recovery = String(formData.get("recovery_code") ?? "").trim();
  if (!code && !recovery) return { error: t("auth.twoFactor.codeRequired") };
  let result: LoginResult;
  try {
    result = await apiFetch("/auth/login/2fa", {
      method: "POST",
      body: JSON.stringify({ challenge, device_name: "web", ...(recovery ? { recovery_code: recovery } : { code }) }),
    });
  } catch (e) {
    if (e instanceof ApiError) {
      if (e.status === 429) return { error: t("auth.throttled") };
      return { error: e.body.errors?.code?.[0] ?? t("auth.twoFactor.invalid") };
    }
    return { error: t("auth.unreachable") };
  }
  jar.delete({ name: CHALLENGE_COOKIE, path: "/login" });
  await startSession(result);
  if (result.recovery_codes?.length) return { recoveryCodes: result.recovery_codes };
  redirect(result.password_expired ? "/login?change=1" : "/");
}

export type ConnectionStatus = "online" | "offline" | "unknown";

/** สถานะการเชื่อมต่อต้นทาง (หน้า login, ไม่ต้อง login) — API cache ผลไว้ 1 นาที; API ล่ม = offline, ไม่มี health check = unknown */
/** ป้ายสถานะบนหน้า login: ระบบ (API + ฐานข้อมูล) พร้อมใช้งาน = online / ต่อ API หรือฐานข้อมูลไม่ได้ = offline */
export async function getSystemStatus(): Promise<"online" | "offline"> {
  try {
    const res = await apiFetch<{ data: { database: string } }>("/system-status");
    return res.data.database === "ok" ? "online" : "offline";
  } catch {
    return "offline";
  }
}

export async function getConnectionStatus(id: number): Promise<ConnectionStatus> {
  if (!Number.isInteger(id) || id <= 0) return "unknown";
  try {
    return (await apiFetch<{ data: { status: ConnectionStatus } }>(`/auth/connections/${id}/status`)).data.status;
  } catch (e) {
    return e instanceof ApiError && e.status === 404 ? "unknown" : "offline";
  }
}

/** login ผ่านระบบต้นทาง — รหัสผ่านส่งต่อให้ API (ที่ส่งต่อไปต้นทาง) เท่านั้น ไม่เก็บที่ใด */
export async function loginWithConnection(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const { t } = await getI18n();
  const connectionId = String(formData.get("connection_id") ?? "");
  const username = String(formData.get("username") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!/^\d+$/.test(connectionId) || !username || !password) {
    return { error: t("auth.requiredUsername"), username, connectionId };
  }
  await rememberPolicyConsent(formData);

  let result: LoginResult;
  try {
    result = await apiFetch("/auth/api-login", {
      method: "POST",
      body: JSON.stringify({ connection_id: Number(connectionId), username, password, device_name: "web" }),
    });
  } catch (e) {
    if (e instanceof ApiError) {
      if (e.status === 429) return { error: t("auth.throttled"), username, connectionId };
      return { error: e.body.errors?.username?.[0] ?? t("auth.failed"), username, connectionId };
    }
    return { error: t("auth.unreachable"), username, connectionId };
  }

  await startSession(result);
  redirect("/");
}

export async function logout() {
  try {
    await apiFetch("/auth/logout", { method: "POST" }); // เพิกถอน token ที่ API (API User: แจ้ง logout ที่ต้นทางด้วย)
  } catch {
    // token อาจหมดอายุไปแล้ว — ลบ cookie ต่อได้เลย
  }
  const jar = await cookies();
  jar.delete(TOKEN_COOKIE);
  jar.delete(WELCOME_COOKIE);
  redirect("/login");
}

/** ยืนยันรหัสผ่านซ้ำก่อนเปิดดูรหัสผ่าน / License key — ผ่านแล้วเปิดดูต่อได้ตามเวลาที่ตั้งไว้ */
export async function confirmIdentity(value: string, method: "password" | "pin"): Promise<{ ok?: boolean; message?: string }> {
  try {
    await apiFetch("/auth/reauth", { method: "POST", body: JSON.stringify({ [method]: value.slice(0, 255) }) });
    return { ok: true };
  } catch (e) {
    if (e instanceof ApiError) return { message: e.body.errors?.[method]?.[0] ?? e.message };
    throw e;
  }
}
