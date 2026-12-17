import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeftIcon, MailIcon } from "@/components/icons";
import { PageHeader } from "@/components/page-header";
import { btn, card } from "@/components/ui";
import { getI18n } from "@/i18n/server";
import { ApiError, apiFetch } from "@/lib/api";
import { isReadOnly } from "@/lib/permissions";
import { getCurrentUser } from "@/lib/auth";
import type { MessageThread } from "@/lib/types";
import { audienceText } from "../message-utils";
import { ReadMark } from "../read-mark";
import { DeleteThreadButton, ReplyBox } from "./thread-actions";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("messages.title") };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** อ่านเรื่อง: ข้อความเรียงตามเวลา (ของฉันชิดขวา) + ผู้รับ/สถานะอ่านของข้อความที่ฉันส่ง + ตอบกลับ — เปิดหน้านี้ = อ่านแล้ว (ซองจดหมายบนชื่อหายเมื่ออ่านครบ) */
export default async function MessageThreadPage({ params }: PageProps<"/messages/[id]">) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const [user, { t, fmt, locale }] = await Promise.all([getCurrentUser(), getI18n()]);
  let thread: MessageThread;
  try {
    thread = (await apiFetch<{ data: MessageThread }>(`/messages/${id}`)).data;
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  }
  // ตอบกลับข้อความล่าสุดที่ส่งถึงฉัน (ผู้ตรวจสอบอ่านอย่างเดียว)
  const replyTo = isReadOnly(user) ? null : [...thread.messages].reverse().find((m) => m.can_reply) ?? null;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader
        icon={MailIcon}
        title={thread.subject ?? t("messages.noSubject")}
        subtitle={thread.audience ? `${t("messages.toPrefix")} ${audienceText(thread.audience, t, locale)}` : undefined}
        actions={
          <div className="flex gap-2">
            <Link href="/messages" className={btn.secondary}>
              <ChevronLeftIcon />
              {t("messages.back")}
            </Link>
            {!isReadOnly(user) && <DeleteThreadButton id={thread.id} />}
          </div>
        }
      />

      <ol className="space-y-3">
        {thread.messages.map((m) => {
          const readN = m.recipients?.filter((r) => r.read_at).length ?? 0;
          const totalN = m.recipient_count ?? m.recipients?.length ?? 0;
          return (
          <li key={m.id} className={`flex ${m.mine ? "justify-end" : "justify-start"}`}>
            <article
              className={`w-full max-w-[85%] p-4 ${card} ${m.mine ? "bg-accent-50 ring-accent-200 dark:bg-accent-400/10 dark:ring-accent-400/25" : ""}`}
            >
              <header className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <span className="text-sm font-medium text-ink">{m.mine ? t("messages.me") : (m.sender?.name ?? t("messages.unknownSender"))}</span>
                {m.created_at && <time className="text-xs text-muted">{fmt.dateTime(m.created_at)}</time>}
              </header>
              <p className="whitespace-pre-line break-words text-sm text-ink">{m.body}</p>
              {m.recipients && (
                <details className="mt-3 text-xs text-muted">
                  <summary className="cursor-pointer select-none">
                    <span className="inline-flex items-center gap-1.5 align-middle">
                      {t("messages.readStat", { read: fmt.number(readN), total: fmt.number(totalN) })}
                      <ReadMark read={readN} total={totalN} label={t(readN >= totalN ? "messages.readAll" : "messages.readSome")} />
                    </span>
                  </summary>
                  <ul className="mt-2 grid grid-cols-1 gap-1 sm:grid-cols-2">
                    {m.recipients.map((r) => (
                      <li key={r.id} className="flex items-center gap-2">
                        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${r.read_at ? "bg-success-500" : "bg-idle-400"}`} aria-hidden="true" />
                        <span className="truncate text-ink">{r.name}</span>
                        <span className="ml-auto shrink-0">{r.read_at ? fmt.dateTime(r.read_at) : t("messages.notRead")}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </article>
          </li>
          );
        })}
      </ol>

      {replyTo && <ReplyBox id={replyTo.id} to={replyTo.sender?.name ?? ""} />}
    </div>
  );
}
