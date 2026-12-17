"use server";

import { revalidatePath } from "next/cache";
import { getI18n } from "@/i18n/server";
import { toActionResult, type ActionResult } from "@/lib/action-result";
import { ApiError, apiFetch } from "@/lib/api";
import type { MessageOptions } from "@/lib/types";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface NewMessage {
  subject: string;
  body: string;
  user_ids: number[];
  departments: string[];
  divisions: string[];
  branch_ids: number[];
  groups: string[];
}

/** ส่งข้อความใหม่ (messages.send / ส่งแบบกลุ่ม = messages.broadcast — API ตรวจซ้ำ) */
export async function sendMessage(payload: NewMessage): Promise<ActionResult<"subject" | "body" | "recipients"> & { id?: string; count?: number }> {
  const { t } = await getI18n();
  try {
    const res = await apiFetch<{ data: { id: string; recipient_count: number } }>("/messages", { method: "POST", body: JSON.stringify(payload) });
    revalidatePath("/messages");
    return { ok: true, id: res.data.id, count: res.data.recipient_count, message: t("messages.sent", { count: res.data.recipient_count }) };
  } catch (e) {
    return toActionResult(e);
  }
}

/** ตอบกลับผู้ส่งของข้อความ id */
export async function replyMessage(id: string, body: string): Promise<ActionResult<"body">> {
  const { t } = await getI18n();
  if (!UUID_RE.test(id)) return { message: t("common.saveFailed") };
  try {
    await apiFetch(`/messages/${id}/reply`, { method: "POST", body: JSON.stringify({ body }) });
    revalidatePath("/messages");
    return { ok: true, message: t("messages.replied") };
  } catch (e) {
    return toActionResult(e);
  }
}

/** เอาเรื่องออกจากกล่องข้อความของฉัน */
export async function deleteMessage(id: string): Promise<ActionResult> {
  const { t } = await getI18n();
  if (!UUID_RE.test(id)) return { message: t("common.saveFailed") };
  try {
    await apiFetch(`/messages/${id}`, { method: "DELETE" });
  } catch (e) {
    return toActionResult(e);
  }
  revalidatePath("/messages");
  return { ok: true, message: t("messages.deleted") };
}

export async function searchMessagePeople(q: string): Promise<{ id: number; name: string; email: string | null; department: string | null }[]> {
  const query = new URLSearchParams({ q: String(q).slice(0, 100) });
  try {
    return (await apiFetch<{ data: { id: number; name: string; email: string | null; department: string | null }[] }>(`/messages/people?${query}`)).data;
  } catch (e) {
    if (e instanceof ApiError) return [];
    throw e;
  }
}

export async function loadMessageOptions(): Promise<MessageOptions | null> {
  try {
    return (await apiFetch<{ data: MessageOptions }>("/messages/options")).data;
  } catch (e) {
    if (e instanceof ApiError) return null;
    throw e;
  }
}
