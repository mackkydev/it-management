import "server-only";

import { notFound } from "next/navigation";
import { ApiError, apiFetch } from "@/lib/api";
import type { OnboardingRequest } from "@/lib/types";

/** ใบคำขอสิทธิ์พนักงานใหม่ตาม id ใน URL — ไม่พบ / ไม่มีสิทธิ์ = 404 */
export async function loadOnboarding(id: string): Promise<{ request: OnboardingRequest; canManage: boolean }> {
  if (!/^\d+$/.test(id)) notFound();
  try {
    const res = await apiFetch<{ data: OnboardingRequest; meta: { can_manage: boolean } }>(`/onboarding/${id}`);
    return { request: res.data, canManage: res.meta.can_manage };
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 403)) notFound();
    throw e;
  }
}

/** สาขาที่ใช้งานอยู่สำหรับช่อง สนญ/สาขา — ใบเดิมที่สาขาถูกปิดแล้วยังแสดงสาขาเดิม */
export async function branchOptions(current: OnboardingRequest["branch"] = null): Promise<{ id: number; name: string }[]> {
  const res = await apiFetch<{ data: { id: number; name: string }[] }>("/branches");
  const list = res.data.map((b) => ({ id: b.id, name: b.name }));
  return current && !list.some((b) => b.id === current.id) ? [...list, current] : list;
}

/**
 * ตัวเลือกช่อง แผนก / ฝ่าย จากข้อมูลหลัก (`GET /departments`, `/divisions` — ที่เปิดใช้งาน) — เก็บเป็นชื่อ (ข้อความ) ตามเดิม
 * แผนกก่อน (ป้ายต่อท้ายด้วยฝ่ายที่สังกัด) แล้วจึงฝ่าย; ค่าเดิมที่ไม่อยู่ในรายการ (พิมพ์เองก่อนหน้า / ถูกปิดแล้ว) ยังแสดงอยู่
 */
export async function orgUnitOptions(current: string | null = null): Promise<{ value: string; label: string }[]> {
  const [deps, divs] = await Promise.all([
    apiFetch<{ data: { name: string; division?: { name: string } | null }[] }>("/departments").then((r) => r.data).catch(() => []),
    apiFetch<{ data: { name: string }[] }>("/divisions").then((r) => r.data).catch(() => []),
  ]);
  const seen = new Set<string>();
  const list: { value: string; label: string }[] = [];
  const add = (value: string, label: string) => {
    const k = value.trim().toLowerCase();
    if (!k || seen.has(k)) return;
    seen.add(k);
    list.push({ value, label });
  };
  for (const d of deps) add(d.name, d.division?.name ? `${d.name} · ${d.division.name}` : d.name);
  for (const d of divs) add(d.name, d.name);
  if (current?.trim()) add(current, current);
  return list;
}
