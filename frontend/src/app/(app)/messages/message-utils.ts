import type { TFunction } from "@/i18n/types";
import type { MessageAudience } from "@/lib/types";

/** สรุปผู้รับที่ผู้ส่งเลือก เช่น "สมชาย, สมหญิง, แผนก บัญชี" — ยาวเกิน 3 รายการ = "… และอีก n" */
export function audienceText(a: MessageAudience | null, t: TFunction, locale: string, count: number | null = null): string {
  if (!a) return count !== null ? t("messages.people", { count }) : "";
  const parts = [
    ...a.users.map((u) => u.name),
    ...a.departments.map((d) => `${t("messages.kind.department")} ${d}`),
    ...a.divisions.map((d) => `${t("messages.kind.division")} ${d}`),
    ...a.branches.map((b) => `${t("messages.kind.branch")} ${b.name}`),
    ...a.groups.map((g) => `${t("messages.kind.group")} ${locale === "en" ? g.name_en : g.name_th}`),
  ];
  const head = parts.slice(0, 3).join(", ");
  return parts.length > 3 ? t("messages.andMore", { list: head, count: parts.length - 3 }) : head;
}
