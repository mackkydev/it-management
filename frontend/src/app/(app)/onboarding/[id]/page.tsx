import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { CheckIcon, ChevronLeftIcon, ClipboardIcon, PencilIcon, UserIcon } from "@/components/icons";
import { PageHeader } from "@/components/page-header";
import { PrintModal } from "@/components/print-modal";
import { FlashToast } from "@/components/toast";
import { btn, card, table } from "@/components/ui";
import { getI18n } from "@/i18n/server";
import { getAccess, getCurrentUser, has } from "@/lib/auth";
import { ONBOARDING_ACCESS_KEYS } from "@/lib/types";
import { loadOnboarding } from "../load";
import { OnboardingPaper } from "../onboarding-paper";
import { DeleteOnboardingButton } from "./delete-button";
import { CredentialsPanel } from "./credentials-panel";
import { OnboardingTimeline } from "./onboarding-timeline";
import { OnboardingStepButton } from "./step-button";
import { OnboardingStatusBadge } from "../status-badge";

export async function generateMetadata({ params }: PageProps<"/onboarding/[id]">): Promise<Metadata> {
  const [{ t }, { id }] = await Promise.all([getI18n(), params]);
  try {
    return { title: (await loadOnboarding(id)).request.doc_no };
  } catch {
    return { title: t("onboarding.title") };
  }
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 text-sm">{children}</dd>
    </div>
  );
}

/** ใบคำขอสิทธิ์พนักงานใหม่: ข้อมูลตามข้อ 1–3 + วันที่ลงนาม + ปุ่มพิมพ์แบบฟอร์ม FM-HRM-03 */
export default async function OnboardingDetailPage({ params }: PageProps<"/onboarding/[id]">) {
  const [user, { t, fmt, locale }, can, { id }] = await Promise.all([getCurrentUser(), getI18n(), getAccess(), params]);
  if (!["onboarding.create", "onboarding.view", "onboarding.manage", "onboarding.it"].some((k) => has(user, k))) redirect("/dashboard");
  const { request: r } = await loadOnboarding(id);
  const canEdit = r.can_edit && can("btn:onboarding:create");
  const canDelete = r.can_delete && can("btn:onboarding:create");
  const dash = t("onboarding.items.unset");
  const waitText = {
    submitted: t("onboarding.flow.waitHr"),
    sent_to_it: r.ticket ? t("onboarding.flow.legacyTicket") : t("onboarding.flow.waitAccept"),
    in_progress: t("onboarding.flow.waitIt"),
    it_done: t("onboarding.flow.waitAck"),
    completed: t("onboarding.flow.done", { date: r.completed_at ? fmt.dateTime(r.completed_at) : dash }),
  }[r.status];
  const date = (v: string | null) => (v ? fmt.date(v) : dash);
  const access = [
    ...ONBOARDING_ACCESS_KEYS.filter((k) => r.access.checks[k]).map((k) => t(`onboarding.access.${k}`)),
    ...(r.access.other ? [`${t("onboarding.access.other")} ${r.access.other}`] : []),
    ...r.access.programs.filter((p): p is string => Boolean(p)).map((p) => `${t("onboarding.access.program")} ${p}`),
  ];

  return (
    <div className="space-y-5">
      <FlashToast param="saved" message={t("onboarding.saved")} />
      <Link href="/onboarding" className="inline-flex cursor-pointer items-center gap-1 text-sm text-muted hover:text-ink">
        <ChevronLeftIcon width={16} height={16} />
        {t("onboarding.back")}
      </Link>
      <PageHeader
        icon={UserIcon}
        title={`${r.doc_no} · ${r.employee_name}`}
        subtitle={r.updated_at ? (r.updated_by ? t("onboarding.updatedBy", { date: fmt.dateTime(r.updated_at), name: r.updated_by }) : t("onboarding.updatedAt", { date: fmt.dateTime(r.updated_at) })) : undefined}
        actions={
          <div className="flex flex-wrap gap-2">
            <PrintModal label={t("onboarding.print")} title={t("onboarding.docTitle")} fileName={r.doc_no}>
              <OnboardingPaper req={r} t={t} locale={locale} />
            </PrintModal>
            {canEdit && (
              <Link href={`/onboarding/${r.id}/edit`} className={`${btn.secondary} ${btn.sm}`}>
                <PencilIcon width={14} height={14} />
                {t("common.edit")}
              </Link>
            )}
            {canDelete && <DeleteOnboardingButton id={r.id} no={r.doc_no} name={r.employee_name} />}
          </div>
        }
      />

      {/* ไทม์ไลน์ขั้นตอน (แบบเดียวกับใบแจ้งงาน): ผู้แจ้ง → ฝ่ายบุคคล → IT รับงาน → IT ดำเนินการ → ฝ่ายบุคคลรับงาน (KPI ผู้รับงาน) → แจ้งผู้แจ้ง */}
      <section className={`space-y-4 p-4 sm:p-5 ${card}`}>
        <div className="flex flex-wrap items-center gap-2">
          <ClipboardIcon className="shrink-0 text-accent-500" />
          <h2 className="font-semibold">{t("onboarding.flow.title")}</h2>
          <OnboardingStatusBadge status={r.status} t={t} />
        </div>
        <OnboardingTimeline r={r} t={t} fmt={fmt} waitText={waitText} />
        {(r.can_send || r.can_accept || r.can_record || r.can_acknowledge || r.ticket) && (
          <div className="flex flex-wrap items-center gap-2">
            {r.can_send && <OnboardingStepButton id={r.id} docNo={r.doc_no} step="send" />}
            {r.can_accept && <OnboardingStepButton id={r.id} docNo={r.doc_no} step="accept" />}
            {r.can_it_done && <OnboardingStepButton id={r.id} docNo={r.doc_no} step="it-done" />}
            {r.can_record && r.status === "in_progress" && !r.can_it_done && <span className="text-xs text-muted">{t("onboarding.flow.itDoneNeedCreds")}</span>}
            {r.can_acknowledge && <OnboardingStepButton id={r.id} docNo={r.doc_no} step="acknowledge" />}
            {r.ticket && (
              <Link href={`/tickets/${r.ticket.id}`} className={`${btn.secondary} ${btn.sm}`}>
                {`${t("onboarding.flow.openTicket")} ${r.ticket.ticket_no}`}
              </Link>
            )}
          </div>
        )}
      </section>

      {(r.can_record || r.credentials_count > 0) && <CredentialsPanel r={r} canOpenUser={has(user, "users.update") || has(user, "users.view")} />}

      <section className={`space-y-3 p-4 sm:p-5 ${card}`}>
        <h2 className="font-semibold">{t("onboarding.section.employee")}</h2>
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label={t("onboarding.field.employee")}>{r.employee_name}</Field>
          <Field label={t("onboarding.field.employeeEn")}>{r.employee_name_en ?? dash}</Field>
          <Field label={t("onboarding.field.position")}>{r.position ?? dash}</Field>
          <Field label={t("onboarding.field.department")}>{r.department ?? dash}</Field>
          <Field label={t("onboarding.field.branch")}>{r.branch?.name ?? dash}</Field>
          <Field label={t("onboarding.field.phone")}>{r.phone ?? dash}</Field>
          <Field label={t("onboarding.field.startDate")}>{date(r.work_start_date)}</Field>
        </dl>
      </section>

      <section className={`space-y-3 p-4 sm:p-5 ${card}`}>
        <h2 className="font-semibold">{t("onboarding.section.access")}</h2>
        {access.length === 0 ? (
          <p className="text-sm text-muted">{dash}</p>
        ) : (
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {access.map((a) => (
              <li key={a} className="flex items-center gap-2 text-sm">
                <CheckIcon width={14} height={14} className="shrink-0 text-success-500" />
                {a}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="px-1 font-semibold">{t("onboarding.section.items")}</h2>
        {r.items.length === 0 ? (
          <p className={`p-6 text-center text-sm text-muted ${card}`}>{dash}</p>
        ) : (
          <>
            <div className={`hidden md:block ${table.wrap}`}>
              <table className={table.table}>
                <thead className={table.head}>
                  <tr>
                    <th className={table.th}>{t("onboarding.items.no")}</th>
                    <th className={table.th}>{t("onboarding.items.name")}</th>
                    <th className={table.th}>{t("onboarding.items.assetNo")}</th>
                    <th className={`${table.th} text-right`}>{t("onboarding.items.quantity")}</th>
                    <th className={`${table.th} text-right`}>{t("onboarding.items.cost")}</th>
                    <th className={table.th}>{t("onboarding.items.usage")}</th>
                    <th className={table.th}>{t("onboarding.items.note")}</th>
                  </tr>
                </thead>
                <tbody className={table.body}>
                  {r.items.map((it, i) => (
                    <tr key={i} className={table.row}>
                      <td className={table.td}>{i + 1}.</td>
                      <td className={table.td}>{it.name ?? dash}</td>
                      <td className={table.td}>{it.asset_no ?? dash}</td>
                      <td className={`${table.td} text-right`}>{it.quantity != null ? fmt.number(it.quantity) : dash}</td>
                      <td className={`${table.td} text-right`}>{it.cost != null ? fmt.money(it.cost) : dash}</td>
                      <td className={table.td}>{it.usage ? t(`onboarding.items.${it.usage}`) : dash}</td>
                      <td className={table.td}>{it.note ? t(`onboarding.items.${it.note}`) : dash}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ol className="space-y-2 md:hidden">
              {r.items.map((it, i) => (
                <li key={i} className={`space-y-1 p-3 text-sm ${card}`}>
                  <div className="font-medium">{`${i + 1}. ${it.name ?? dash}`}</div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                    {it.asset_no && <span>{`${t("onboarding.items.assetNo")}: ${it.asset_no}`}</span>}
                    {it.quantity != null && <span>{`${t("onboarding.items.quantity")}: ${fmt.number(it.quantity)}`}</span>}
                    {it.cost != null && <span>{`${t("onboarding.items.cost")}: ${fmt.money(it.cost)}`}</span>}
                    {it.usage && <span>{t(`onboarding.items.${it.usage}`)}</span>}
                    {it.note && <span>{t(`onboarding.items.${it.note}`)}</span>}
                  </div>
                </li>
              ))}
            </ol>
          </>
        )}
      </section>

      <section className={`space-y-3 p-4 sm:p-5 ${card}`}>
        <h2 className="font-semibold">{t("onboarding.section.signs")}</h2>
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label={t("onboarding.signs.it")}>{date(r.it_signed_on)}</Field>
          <Field label={t("onboarding.signs.dept")}>{date(r.dept_signed_on)}</Field>
          <Field label={t("onboarding.signs.hr")}>{date(r.hr_signed_on)}</Field>
          <Field label={t("onboarding.signs.receiver")}>{date(r.receiver_signed_on)}</Field>
        </dl>
      </section>
    </div>
  );
}
