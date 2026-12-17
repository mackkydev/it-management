import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PlusIcon, SearchIcon, UserIcon } from "@/components/icons";
import { PageHeader } from "@/components/page-header";
import { SubmitButton } from "@/components/pending";
import { FlashToast } from "@/components/toast";
import { btn, card, input, table } from "@/components/ui";
import { getI18n } from "@/i18n/server";
import { apiFetch } from "@/lib/api";
import { getAccess, getCurrentUser, has } from "@/lib/auth";
import { OnboardingStatusBadge } from "./status-badge";
import { ONBOARDING_ACCESS_KEYS, ONBOARDING_STATUSES, type OnboardingRequest, type OnboardingStatus } from "@/lib/types";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("onboarding.title") };
}

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
const TABS = ["all", ...ONBOARDING_STATUSES] as const;
const TAB_CLS = (active: boolean) =>
  `inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium transition-colors ${active ? "bg-surface text-ink shadow-sm ring-1 ring-line" : "text-muted hover:text-ink"}`;
/** จำนวนสิทธิ์ที่ติ๊ก (รวม อื่นๆ / โปรแกรมสำเร็จรูป) */
const accessCount = (r: OnboardingRequest) => ONBOARDING_ACCESS_KEYS.filter((k) => r.access.checks[k]).length + (r.access.other ? 1 : 0) + r.access.programs.filter(Boolean).length;

/**
 * สิทธิ์พนักงานใหม่ — รายการใบคำขอ (FM-HRM-03) แท็บตามขั้น: รอฝ่ายบุคคล / รอฝ่าย IT รับงาน / ฝ่าย IT ดำเนินการ / รอฝ่ายบุคคลรับงาน / เสร็จสิ้น
 * ผู้แจ้งเห็นเฉพาะใบของตัวเอง; ฝ่าย IT เห็นใบที่ส่งถึง IT แล้ว; ตัวเลขแดง = งานรอฉัน (onboardingCounts)
 */
export default async function OnboardingPage({ searchParams }: PageProps<"/onboarding">) {
  const [user, { t, fmt }, can] = await Promise.all([getCurrentUser(), getI18n(), getAccess()]);
  if (!["onboarding.create", "onboarding.view", "onboarding.manage", "onboarding.it"].some((k) => has(user, k))) redirect("/dashboard");
  const params = await searchParams;
  const search = one(params.search).trim();
  const tab = (TABS as readonly string[]).includes(one(params.status)) ? (one(params.status) as (typeof TABS)[number]) : "all";
  const qs = new URLSearchParams();
  if (search) qs.set("search", search);
  if (tab !== "all") qs.set("status", tab);
  const res = await apiFetch<{ data: OnboardingRequest[]; meta: { can_manage: boolean; can_create: boolean; counts: { submitted: number; it_done: number; sent_to_it: number; in_progress: number } } }>(`/onboarding${qs.size ? `?${qs}` : ""}`);
  const canEdit = res.meta.can_create && can("btn:onboarding:create");
  const tabCount: Partial<Record<(typeof TABS)[number], number>> = { ...res.meta.counts };
  const tabHref = (x: (typeof TABS)[number]) => {
    const q = new URLSearchParams();
    if (x !== "all") q.set("status", x);
    if (search) q.set("search", search);
    return `/onboarding${q.size ? `?${q}` : ""}`;
  };
  const badge = (n: number | undefined) =>
    Boolean(n) && <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-danger-500 px-1.5 text-2xs font-semibold text-white">{n! > 99 ? "99+" : n}</span>;
  const dash = "—";

  return (
    <div className="space-y-5">
      <FlashToast param="deleted" message={t("onboarding.deleted")} />
      <PageHeader
        icon={UserIcon}
        title={t("onboarding.title")}
        subtitle={t("onboarding.subtitle")}
        actions={
          canEdit && (
            <Link href="/onboarding/new" className={btn.primary}>
              <PlusIcon />
              {t("onboarding.add")}
            </Link>
          )
        }
      />

      <nav className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl bg-subtle p-1">
        {TABS.map((x) => (
          <Link key={x} href={tabHref(x)} aria-current={x === tab ? "page" : undefined} className={TAB_CLS(x === tab)}>
            {t(`onboarding.tabs.${x}`)}
            {badge(tabCount[x])}
          </Link>
        ))}
      </nav>

      <Form action="/onboarding" className={`grid grid-cols-1 gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto] ${card}`}>
        {tab !== "all" && <input type="hidden" name="status" value={tab} />}
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-accent-300" />
          <input name="search" defaultValue={search} placeholder={t("onboarding.searchPlaceholder")} maxLength={100} aria-label={t("common.search")} className={`${input} pl-9`} />
        </div>
        <SubmitButton icon={<SearchIcon />} pendingText={t("common.searching")} className={`${btn.primary} whitespace-nowrap`}>
          {t("common.search")}
        </SubmitButton>
      </Form>

      {res.data.length === 0 ? (
        <div className={`p-10 text-center text-muted ${card}`}>{search ? t("onboarding.emptySearch") : t("onboarding.empty")}</div>
      ) : (
        <>
          <p className="text-sm text-muted">{t("onboarding.count", { count: fmt.number(res.data.length) })}</p>
          {/* จอใหญ่ = ตาราง */}
          <div className={`hidden md:block ${table.wrap}`}>
            <table className={table.table}>
              <thead className={table.head}>
                <tr>
                  <th className={table.th}>{t("onboarding.col.docNo")}</th>
                  <th className={table.th}>{t("onboarding.col.employee")}</th>
                  <th className={table.th}>{t("onboarding.col.department")}</th>
                  <th className={table.th}>{t("onboarding.col.branch")}</th>
                  <th className={table.th}>{t("onboarding.col.startDate")}</th>
                  <th className={table.th}>{t("onboarding.col.summary")}</th>
                  <th className={table.th}>{t("onboarding.col.ticket")}</th>
                </tr>
              </thead>
              <tbody className={table.body}>
                {res.data.map((r) => (
                  <tr key={r.id} className={table.row}>
                    <td className={`${table.td} whitespace-nowrap`}>
                      <Link href={`/onboarding/${r.id}`} className="cursor-pointer font-medium text-accent-700 hover:underline dark:text-accent-300">
                        {r.doc_no}
                      </Link>
                    </td>
                    <td className={table.td}>
                      <div className="font-medium">{r.employee_name}</div>
                      {r.employee_name_en && <div className="text-xs text-muted">{r.employee_name_en}</div>}
                      {r.position && <div className="text-xs text-muted">{r.position}</div>}
                    </td>
                    <td className={table.td}>{r.department ?? dash}</td>
                    <td className={table.td}>{r.branch?.name ?? dash}</td>
                    <td className={`${table.td} whitespace-nowrap`}>{r.work_start_date ? fmt.date(r.work_start_date) : dash}</td>
                    <td className={`${table.td} text-xs text-muted`}>
                      <div>{t("onboarding.accessCount", { count: fmt.number(accessCount(r)) })}</div>
                      <div>{t("onboarding.itemCount", { count: fmt.number(r.items.length) })}</div>
                    </td>
                    <td className={table.td}>
                      <div className="flex flex-col items-start gap-1">
                        <OnboardingStatusBadge status={r.status as OnboardingStatus} t={t} />
                        {r.assignee && <span className="text-xs text-muted">{r.assignee.name}</span>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* มือถือ = การ์ด */}
          <ul className="space-y-3 md:hidden">
            {res.data.map((r) => (
              <li key={r.id}>
                <Link href={`/onboarding/${r.id}`} className={`block cursor-pointer space-y-1 p-4 transition-colors hover:ring-accent-300 ${card}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-accent-700 dark:text-accent-300">{r.doc_no}</span>
                    <OnboardingStatusBadge status={r.status} t={t} />
                  </div>
                  <div className="font-medium">{r.employee_name}</div>
                  {r.employee_name_en && <div className="text-xs text-muted">{r.employee_name_en}</div>}
                  <div className="text-sm text-muted">{[r.position, r.department, r.branch?.name].filter(Boolean).join(" · ") || dash}</div>
                  <div className="flex flex-wrap gap-x-4 text-xs text-muted">
                    {r.work_start_date && <span>{`${t("onboarding.col.startDate")}: ${fmt.date(r.work_start_date)}`}</span>}
                    <span>{t("onboarding.accessCount", { count: fmt.number(accessCount(r)) })}</span>
                    <span>{t("onboarding.itemCount", { count: fmt.number(r.items.length) })}</span>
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
