import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BookIcon } from "@/components/icons";
import { PageHeader } from "@/components/page-header";
import { getI18n } from "@/i18n/server";
import { apiFetch } from "@/lib/api";
import { getAccess, getCurrentUser, has } from "@/lib/auth";
import { KnowledgeForm } from "../knowledge-form";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("knowledge.newTitle") };
}

export default async function NewKnowledgePage() {
  const [user, { t }, can] = await Promise.all([getCurrentUser(), getI18n(), getAccess()]);
  if (!has(user, "knowledge.manage") || !can("btn:knowledge:create")) redirect("/knowledge");
  const groups = await apiFetch<{ data: { name: string }[] }>("/dropdown-options/knowledge_group");
  return (
    <div className="space-y-5">
      <PageHeader icon={BookIcon} title={t("knowledge.newTitle")} />
      <KnowledgeForm article={null} groups={groups.data.map((g) => g.name)} />
    </div>
  );
}
