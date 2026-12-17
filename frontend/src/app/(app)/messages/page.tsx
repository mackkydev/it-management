import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { MailIcon, SearchIcon } from "@/components/icons";
import { PageHeader } from "@/components/page-header";
import { Pagination } from "@/components/pagination";
import { SubmitButton } from "@/components/pending";
import { FlashToast } from "@/components/toast";
import { btn, card, input } from "@/components/ui";
import { getI18n } from "@/i18n/server";
import { apiFetch } from "@/lib/api";
import { getAccess, getCurrentUser, has } from "@/lib/auth";
import type { MessageThreadSummary } from "@/lib/types";
import { ComposeButton } from "./compose-button";
import { audienceText } from "./message-utils";
import { ReadMark } from "./read-mark";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("messages.title") };
}

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
const BOXES = ["inbox", "sent"] as const;
const TAB_CLS = (active: boolean) =>
  `inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium transition-colors ${active ? "bg-surface text-ink shadow-sm ring-1 ring-line" : "text-muted hover:text-ink"}`;

interface ListResponse {
  data: MessageThreadSummary[];
  meta: { current_page: number; last_page: number; total: number; from: number | null; to: number | null; unread: number; can_send: boolean };
}

/** ข้อความ: กล่องข้อความเข้า / ส่งแล้ว (1 แถวต่อเรื่อง) + ปุ่มเขียนข้อความ — เปิดเรื่องที่ /messages/{id} */
export default async function MessagesPage({ searchParams }: PageProps<"/messages">) {
  const [user, { t, fmt, locale }, can] = await Promise.all([getCurrentUser(), getI18n(), getAccess()]);
  const params = await searchParams;
  const box = BOXES.find((b) => b === params.box) ?? "inbox";
  const search = one(params.search).trim();
  const page = Math.max(1, Number(one(params.page)) || 1);
  const qs = new URLSearchParams({ box, page: String(page) });
  if (search) qs.set("search", search);
  const res = await apiFetch<ListResponse>(`/messages?${qs}`);
  const canSend = res.meta.can_send && can("btn:messages:compose");
  const toId = Number(one(params.to));
  const pageHref = (p: number) => `/messages?${new URLSearchParams({ box, ...(search ? { search } : {}), page: String(p) })}`;

  return (
    <div className="space-y-5">
      <FlashToast param="deleted" message={t("messages.deleted")} />
      <PageHeader
        icon={MailIcon}
        title={t("messages.title")}
        subtitle={t("messages.subtitle")}
        actions={
          canSend && (
            <ComposeButton
              canBroadcast={has(user, "messages.broadcast")}
              initialTo={Number.isInteger(toId) && toId > 0 ? { id: toId, name: one(params.name) || `#${toId}` } : null}
              autoOpen={Number.isInteger(toId) && toId > 0}
            />
          )
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl bg-subtle p-1">
          {BOXES.map((b) => (
            <Link key={b} href={`/messages?box=${b}`} aria-current={b === box ? "page" : undefined} className={TAB_CLS(b === box)}>
              {t(`messages.box.${b}`)}
              {b === "inbox" && res.meta.unread > 0 && (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-danger-500 px-1.5 text-2xs font-semibold text-white">{res.meta.unread > 99 ? "99+" : res.meta.unread}</span>
              )}
            </Link>
          ))}
        </nav>
        <Form action="/messages" className="flex w-full gap-2 sm:w-auto">
          <input type="hidden" name="box" value={box} />
          <div className="relative min-w-0 flex-1 sm:w-72">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-accent-300" />
            <input name="search" defaultValue={search} maxLength={100} placeholder={t("messages.searchPlaceholder")} aria-label={t("common.search")} className={`${input} pl-9`} />
          </div>
          <SubmitButton icon={<SearchIcon />} pendingText={t("common.searching")} className={`${btn.secondary} whitespace-nowrap`}>
            {t("common.search")}
          </SubmitButton>
        </Form>
      </div>

      {res.data.length === 0 ? (
        <div className={`p-10 text-center text-muted ${card}`}>{search ? t("messages.emptySearch") : t(`messages.empty.${box}`)}</div>
      ) : (
        <ul className={`divide-y divide-line overflow-hidden ${card}`}>
          {res.data.map((m) => {
            const unread = m.unread > 0;
            const who = box === "inbox" ? (m.last.sender?.name ?? t("messages.unknownSender")) : audienceText(m.audience, t, locale, m.recipient_count);
            return (
              <li key={m.id}>
                <Link
                  href={`/messages/${m.id}`}
                  className={`flex cursor-pointer gap-3 px-4 py-3 transition-colors hover:bg-subtle ${unread ? "bg-accent-50/60 dark:bg-accent-400/5" : ""}`}
                >
                  <span className={`mt-2 h-2 w-2 shrink-0 rounded-full ${unread ? "bg-danger-500" : "bg-transparent"}`} aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                      <span className={`min-w-0 flex-1 truncate text-sm ${unread ? "font-semibold text-ink" : "text-ink"}`}>
                        {box === "sent" && <span className="text-muted">{t("messages.toPrefix")} </span>}
                        {who}
                      </span>
                      {m.last.created_at && <span className="shrink-0 text-xs text-muted">{fmt.dateTime(m.last.created_at)}</span>}
                    </div>
                    <div className={`truncate text-sm ${unread ? "font-medium text-ink" : "text-ink"}`}>
                      {m.subject}
                      {unread && m.unread > 1 && <span className="ml-2 text-xs font-normal text-danger-600 dark:text-danger-300">{t("messages.newCount", { count: m.unread })}</span>}
                    </div>
                    <div className="truncate text-xs text-muted">{m.last.preview}</div>
                    {box === "sent" && m.recipient_count !== null && (
                      <div className="mt-0.5 flex items-center gap-1 text-xs text-faint">
                        {t("messages.readStat", { read: fmt.number(m.read_count ?? 0), total: fmt.number(m.recipient_count) })}
                        <ReadMark read={m.read_count ?? 0} total={m.recipient_count} label={t((m.read_count ?? 0) >= m.recipient_count ? "messages.readAll" : "messages.readSome")} />
                      </div>
                    )}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <Pagination meta={res.meta} href={pageHref} />
    </div>
  );
}
