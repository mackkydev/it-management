import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BookIcon } from "@/components/icons";
import { PageHeader } from "@/components/page-header";
import { getI18n } from "@/i18n/server";
import { apiFetch } from "@/lib/api";
import { getAccess, getCurrentUser, has } from "@/lib/auth";
import { KnowledgeForm } from "../../knowledge-form";
import { loadArticle } from "../../load";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("knowledge.editTitle") };
}

export default async function EditKnowledgePage({ params }: PageProps<"/knowledge/[id]/edit">) {
  const [user, { t }, can, { id }] = await Promise.all([getCurrentUser(), getI18n(), getAccess(), params]);
  if (!has(user, "knowledge.manage") || !can("btn:knowledge:create")) redirect(`/knowledge/${/^\d+$/.test(id) ? id : ""}`);
  const [{ article }, groups] = await Promise.all([loadArticle(id), apiFetch<{ data: { name: string }[] }>("/dropdown-options/knowledge_group")]);
  return (
    <div className="space-y-5">
      <PageHeader icon={BookIcon} title={t("knowledge.editTitle")} subtitle={article.title} />
      <KnowledgeForm article={article} groups={groups.data.map((g) => g.name)} />
    </div>
  );
}
