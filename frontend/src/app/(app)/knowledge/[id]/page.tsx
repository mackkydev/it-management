import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BookIcon, ChevronLeftIcon, PencilIcon } from "@/components/icons";
import { PageHeader } from "@/components/page-header";
import { PolicyFiles, PolicySectionAccordion } from "@/components/policy-content";
import { FlashToast } from "@/components/toast";
import { btn, card } from "@/components/ui";
import { getI18n } from "@/i18n/server";
import { getAccess, getCurrentUser, has } from "@/lib/auth";
import { loadArticle } from "../load";
import { DeleteKnowledgeButton } from "./delete-button";

export async function generateMetadata({ params }: PageProps<"/knowledge/[id]">): Promise<Metadata> {
  const [{ t }, { id }] = await Promise.all([getI18n(), params]);
  try {
    return { title: (await loadArticle(id)).article.title };
  } catch {
    return { title: t("knowledge.title") };
  }
}

/** เรื่องในคลังความรู้: อาการ → วิธีการแก้ปัญหา (ขั้นตอนแบบหัวข้อนโยบาย เปิดทุกขั้น) → ไฟล์ที่เกี่ยวข้อง */
export default async function KnowledgeDetailPage({ params }: PageProps<"/knowledge/[id]">) {
  const [user, { t, fmt }, can, { id }] = await Promise.all([getCurrentUser(), getI18n(), getAccess(), params]);
  if (!has(user, "knowledge.view") && !has(user, "knowledge.manage")) redirect("/dashboard");
  const { article: a, canManage } = await loadArticle(id);
  const canEdit = canManage && can("btn:knowledge:create");

  return (
    <div className="space-y-5">
      <FlashToast param="saved" message={t("knowledge.saved")} />
      <Link href="/knowledge" className="inline-flex cursor-pointer items-center gap-1 text-sm text-muted hover:text-ink">
        <ChevronLeftIcon width={16} height={16} />
        {t("knowledge.back")}
      </Link>
      <PageHeader
        icon={BookIcon}
        title={a.title}
        subtitle={a.updated_at ? (a.updated_by ? t("knowledge.updatedBy", { date: fmt.dateTime(a.updated_at), name: a.updated_by }) : t("knowledge.updatedAt", { date: fmt.dateTime(a.updated_at) })) : undefined}
        actions={
          canEdit && (
            <div className="flex flex-wrap gap-2">
              <Link href={`/knowledge/${a.id}/edit`} className={btn.secondary}>
                <PencilIcon />
                {t("common.edit")}
              </Link>
              <DeleteKnowledgeButton id={a.id} title={a.title} />
            </div>
          )
        }
      />

      <section className={`space-y-3 p-4 sm:p-5 ${card}`}>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted">{t("knowledge.field.group")}:</span>
          <span className="rounded-full bg-accent-100 px-2.5 py-0.5 text-xs font-medium text-accent-800 dark:bg-accent-400/15 dark:text-accent-300">{a.group_name ?? t("knowledge.noGroup")}</span>
        </div>
        {a.symptom && (
          <div>
            <h2 className="mb-1 text-sm font-semibold">{t("knowledge.field.symptom")}</h2>
            <p className="whitespace-pre-line text-sm leading-relaxed">{a.symptom}</p>
          </div>
        )}
      </section>

      <section className={`space-y-3 p-4 sm:p-5 ${card}`}>
        <h2 className="font-semibold">{t("knowledge.solution")}</h2>
        <PolicySectionAccordion sections={a.sections} idPrefix={`kb-${a.id}`} openAll />
      </section>

      {a.files.length > 0 && (
        <section className={`space-y-3 p-4 sm:p-5 ${card}`}>
          <h2 className="font-semibold">{t("knowledge.attachments")}</h2>
          <PolicyFiles files={a.files} />
        </section>
      )}
    </div>
  );
}
