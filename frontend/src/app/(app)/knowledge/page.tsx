import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AppSelect } from "@/components/app-select";
import { BookIcon, ListIcon, PaperclipIcon, PlusIcon, SearchIcon } from "@/components/icons";
import { PageHeader } from "@/components/page-header";
import { SubmitButton } from "@/components/pending";
import { FlashToast } from "@/components/toast";
import { btn, card, input } from "@/components/ui";
import { getI18n } from "@/i18n/server";
import { apiFetch } from "@/lib/api";
import { getAccess, getCurrentUser, has } from "@/lib/auth";
import type { KnowledgeArticle } from "@/lib/types";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("knowledge.title") };
}

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

/** งานฝ่าย IT → คลังความรู้: ค้นหา (ทุกคำต้องพบ) + กรองตามกลุ่มของปัญหา — แต่ละเรื่องเปิดดูขั้นตอนการแก้ไขที่ /knowledge/{id} */
export default async function KnowledgePage({ searchParams }: PageProps<"/knowledge">) {
  const [user, { t, fmt }, can] = await Promise.all([getCurrentUser(), getI18n(), getAccess()]);
  if (!has(user, "knowledge.view") && !has(user, "knowledge.manage")) redirect("/dashboard");
  const params = await searchParams;
  const search = one(params.search).trim();
  const group = one(params.group);
  const qs = new URLSearchParams();
  if (search) qs.set("search", search);
  if (group) qs.set("group", group);
  const res = await apiFetch<{ data: KnowledgeArticle[]; meta: { groups: { name: string | null; count: number }[]; can_manage: boolean } }>(`/knowledge${qs.size ? `?${qs}` : ""}`);
  const canEdit = res.meta.can_manage && can("btn:knowledge:create");
  const total = res.meta.groups.reduce((n, g) => n + g.count, 0);

  return (
    <div className="space-y-5">
      <FlashToast param="deleted" message={t("knowledge.deleted")} />
      <PageHeader
        icon={BookIcon}
        title={t("knowledge.title")}
        subtitle={t("knowledge.subtitle")}
        actions={
          canEdit && (
            <Link href="/knowledge/new" className={btn.primary}>
              <PlusIcon />
              {t("knowledge.add")}
            </Link>
          )
        }
      />

      <Form action="/knowledge" className={`grid grid-cols-1 gap-3 p-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto] ${card}`}>
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-accent-300" />
          <input name="search" defaultValue={search} placeholder={t("knowledge.searchPlaceholder")} maxLength={100} aria-label={t("common.search")} className={`${input} pl-9`} />
        </div>
        <AppSelect name="group" defaultValue={group} className={input} aria-label={t("knowledge.field.group")}>
          <option value="">{`${t("knowledge.allGroups")} (${fmt.number(total)})`}</option>
          {res.meta.groups.map((g) => (
            <option key={g.name ?? "-"} value={g.name ?? "-"}>
              {`${g.name ?? t("knowledge.noGroup")} (${fmt.number(g.count)})`}
            </option>
          ))}
        </AppSelect>
        <SubmitButton icon={<SearchIcon />} pendingText={t("common.searching")} className={`${btn.primary} whitespace-nowrap`}>
          {t("common.search")}
        </SubmitButton>
      </Form>

      {res.data.length === 0 ? (
        <div className={`p-10 text-center text-muted ${card}`}>{search || group ? t("knowledge.emptySearch") : t("knowledge.empty")}</div>
      ) : (
        <>
          <p className="text-sm text-muted">{t("knowledge.count", { count: fmt.number(res.data.length) })}</p>
          <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {res.data.map((a) => (
              <li key={a.id}>
                <Link href={`/knowledge/${a.id}`} className={`flex h-full cursor-pointer flex-col gap-2 p-4 transition-colors hover:ring-accent-300 ${card}`}>
                  <div className="flex flex-wrap items-start gap-2">
                    <h2 className="min-w-0 flex-1 font-medium text-ink">{a.title}</h2>
                    <span className="shrink-0 rounded-full bg-accent-100 px-2.5 py-0.5 text-xs font-medium text-accent-800 dark:bg-accent-400/15 dark:text-accent-300">{a.group_name ?? t("knowledge.noGroup")}</span>
                  </div>
                  {a.symptom && <p className="line-clamp-2 whitespace-pre-line text-sm text-muted">{a.symptom}</p>}
                  <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-muted">
                    <span className="inline-flex items-center gap-1">
                      <ListIcon width={12} height={12} />
                      {t("knowledge.steps", { count: fmt.number(a.sections.length) })}
                    </span>
                    {a.files.length > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <PaperclipIcon width={12} height={12} />
                        {t("knowledge.files", { count: fmt.number(a.files.length) })}
                      </span>
                    )}
                    {a.updated_at && <span>{t("knowledge.updatedAt", { date: fmt.dateTime(a.updated_at) })}</span>}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
