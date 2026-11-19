import "server-only";

import { notFound } from "next/navigation";
import { ApiError, apiFetch } from "@/lib/api";
import type { KnowledgeArticle } from "@/lib/types";

/** เรื่องในคลังความรู้ตาม id ใน URL — ไม่พบ / ไม่มีสิทธิ์ = 404 */
export async function loadArticle(id: string): Promise<{ article: KnowledgeArticle; canManage: boolean }> {
  if (!/^\d+$/.test(id)) notFound();
  try {
    const res = await apiFetch<{ data: KnowledgeArticle; meta: { can_manage: boolean } }>(`/knowledge/${id}`);
    return { article: res.data, canManage: res.meta.can_manage };
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 403)) notFound();
    throw e;
  }
}
