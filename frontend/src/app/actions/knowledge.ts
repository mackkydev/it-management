"use server";

import { revalidatePath } from "next/cache";
import { getI18n } from "@/i18n/server";
import { toActionResult, type ActionResult } from "@/lib/action-result";
import { apiFetch } from "@/lib/api";

const validId = (id: unknown): id is number => Number.isInteger(id) && (id as number) > 0;

/** เพิ่ม / แก้ไขเรื่องในคลังความรู้ (multipart: title, group_name, symptom, sections[i][title|body], files[], remove_file_ids[]) — knowledge.manage (API ตรวจซ้ำ) */
export async function saveKnowledge(id: number | null, form: FormData): Promise<ActionResult & { id?: number }> {
  const { t } = await getI18n();
  if (id !== null && !validId(id)) return { message: t("common.saveFailed") };
  try {
    const res = await apiFetch<{ data: { id: number } }>(id === null ? "/knowledge" : `/knowledge/${id}`, { method: id === null ? "POST" : "PUT", body: form });
    revalidatePath("/knowledge");
    return { ok: true, id: res.data.id, message: t("knowledge.saved") };
  } catch (e) {
    return toActionResult(e);
  }
}

export async function deleteKnowledge(id: number): Promise<ActionResult> {
  const { t } = await getI18n();
  if (!validId(id)) return { message: t("common.saveFailed") };
  try {
    await apiFetch(`/knowledge/${id}`, { method: "DELETE" });
  } catch (e) {
    return toActionResult(e);
  }
  revalidatePath("/knowledge");
  return { ok: true, message: t("knowledge.deleted") };
}
