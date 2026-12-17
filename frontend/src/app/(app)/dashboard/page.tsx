import type { Metadata } from "next";
import Link from "next/link";
import type { ComponentType, ReactNode, SVGProps } from "react";
import {
  BellIcon, BoxIcon, CalendarIcon, CarIcon, ChartIcon, CheckCircleIcon, ChevronRightIcon, ClipboardIcon, GaugeIcon, InboxIcon, KeyIcon, MeetingRoomIcon, PlusIcon, WrenchIcon,
} from "@/components/icons";
import { routeAllowed } from "@/components/shell/nav";
import { card, tone } from "@/components/ui";
import { getI18n } from "@/i18n/server";
import type { MessageKey } from "@/i18n/types";
import { apiFetch } from "@/lib/api";
import { getCurrentUser, getUiConfig } from "@/lib/auth";
import type { NewsAnnouncement, TicketStatus, TicketType } from "@/lib/types";
import { TicketStatusBadge, ticketSubject } from "../tickets/ticket-ui";
import { NewsCarousel } from "./news-carousel";
import { PastNews } from "./past-news";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("dashboard.title") };
}

interface Dashboard {
  tickets: {
    open: number;
    waiting_me: number;
    to_close: number;
    completed: number;
    recent_scope: "all" | "mine";
    recent: { id: string; type: TicketType; type_other: string | null; status: TicketStatus; requested_at: string; requester: string | null; assignee: string | null }[];
  };
  approvals: number;
  it: { waiting: number; in_progress: number; review: number; done_month: number; kpi_pending: number } | null;
  meetings: { id: string; title: string; room: string; date: string; end_date: string; start_time: string; end_time: string }[];
  vehicles: { id: string; status: string; vehicle: string | null; plate: string | null; start_on: string; start_time: string; end_on: string; end_time: string }[];
  loans: { id: string; status: string; asset: string; asset_tag: string; start_on: string; end_on: string; end_time: string }[];
  vpn: { id: string; status: string; until: string | null }[];
  leave_balance: { type: string; quota: number | null; approved: number; pending: number; remaining: number | null }[];
  leaves: { id: string; leave_type: string; unit: string; start_on: string; end_on: string; days: number; status: string }[];
}

type Icon = ComponentType<SVGProps<SVGSVGElement>>;

/** สีของแต่ละโทน (token สีสถานะ / สีธีม): solid = ไอคอนพื้นทึบของการ์ดตัวเลข, chip = ไอคอนพื้นจาง, soft = การ์ดพาสเทล, bar = แถบความคืบหน้า */
const COLOR = {
  accent: { solid: "bg-accent-500 text-white", chip: "bg-accent-100 text-accent-700 dark:bg-accent-400/15 dark:text-accent-300", soft: "bg-accent-50 ring-accent-100 dark:bg-accent-400/10 dark:ring-accent-400/20", bar: "bg-accent-500" },
  info: { solid: "bg-info-500 text-white", chip: "bg-info-100 text-info-700 dark:bg-info-400/15 dark:text-info-300", soft: "bg-info-50 ring-info-100 dark:bg-info-400/10 dark:ring-info-400/20", bar: "bg-info-500" },
  success: { solid: "bg-success-500 text-white", chip: "bg-success-100 text-success-700 dark:bg-success-400/15 dark:text-success-300", soft: "bg-success-50 ring-success-100 dark:bg-success-400/10 dark:ring-success-400/20", bar: "bg-success-500" },
  warning: { solid: "bg-warning-500 text-white", chip: "bg-warning-100 text-warning-700 dark:bg-warning-400/15 dark:text-warning-300", soft: "bg-warning-50 ring-warning-100 dark:bg-warning-400/10 dark:ring-warning-400/20", bar: "bg-warning-500" },
  danger: { solid: "bg-danger-500 text-white", chip: "bg-danger-100 text-danger-700 dark:bg-danger-400/15 dark:text-danger-300", soft: "bg-danger-50 ring-danger-100 dark:bg-danger-400/10 dark:ring-danger-400/20", bar: "bg-danger-500" },
  idle: { solid: "bg-idle-500 text-white", chip: "bg-idle-100 text-idle-700 dark:bg-idle-400/15 dark:text-idle-300", soft: "bg-idle-50 ring-idle-100 dark:bg-idle-400/10 dark:ring-idle-400/20", bar: "bg-idle-500" },
} as const;
type Color = keyof typeof COLOR;
const ROTATE: Color[] = ["accent", "info", "success", "warning", "danger"];

/** การ์ดตัวเลขหลัก (แถวบน) — ไอคอนพื้นทึบ + ตัวเลขใหญ่ + คำอธิบาย; คลิกไปหน้าที่เกี่ยวข้อง */
function Stat({ href, label, value, hint, icon: Icon, color }: { href: string; label: string; value: string; hint?: string; icon: Icon; color: Color }) {
  return (
    <Link href={href} className={`group flex cursor-pointer items-center gap-4 p-4 transition-shadow hover:shadow-md ${card}`}>
      <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl shadow-sm ${COLOR[color].solid}`}>
        <Icon width={22} height={22} />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-xs text-muted group-hover:text-ink">{label}</span>
        <span className="block text-2xl font-bold tabular-nums leading-tight text-ink">{value}</span>
        {hint && <span className="block truncate text-2xs text-faint">{hint}</span>}
      </span>
    </Link>
  );
}

/** กล่องเนื้อหา: หัวข้อ + ไอคอน + ลิงก์ "ดูทั้งหมด" (ไม่บังคับ) */
function Panel({ title, icon: Icon, color, href, more, action, badge, className = "", children }: { title: string; icon: Icon; color: Color; href?: string; more?: string; action?: ReactNode; badge?: number; className?: string; children: ReactNode }) {
  return (
    <section className={`flex flex-col p-4 sm:p-5 ${card} ${className}`}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="flex min-w-0 items-center gap-2 font-semibold text-ink">
          <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl ${COLOR[color].chip}`}>
            <Icon width={16} height={16} />
          </span>
          <span className="truncate">{title}</span>
          {badge ? <span className="rounded-full bg-danger-500 px-2 py-0.5 text-2xs font-semibold tabular-nums text-white">{badge}</span> : null}
        </h2>
        {action}
        {href && more && (
          <Link href={href} className="flex shrink-0 cursor-pointer items-center gap-0.5 text-xs font-medium text-accent-700 hover:underline dark:text-accent-300">
            {more}
            <ChevronRightIcon width={14} height={14} />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

const Empty = ({ text }: { text: string }) => <p className="py-6 text-center text-sm text-muted">{text}</p>;

/** ประกาศข่าวสาร (เปิดใช้งาน + อยู่ในช่วงวันที่) — ดึงไม่ได้ก็ยังแสดงหน้าภาพรวมตามปกติ */
const loadNews = () => apiFetch<{ data: NewsAnnouncement[] }>("/announcements/feed").then((r) => r.data).catch(() => [] as NewsAnnouncement[]);
/** ประกาศที่ผ่านไปแล้ว — ดึงไม่ได้ก็แค่ไม่แสดงปุ่มดูย้อนหลัง */
const loadPastNews = () => apiFetch<{ data: NewsAnnouncement[] }>("/announcements/past").then((r) => r.data).catch(() => [] as NewsAnnouncement[]);

interface AgendaItem {
  key: string;
  date: string;
  sort: string;
  title: string;
  detail: string;
  href: string;
  icon: Icon;
  color: Color;
}

/**
 * ภาพรวม (GET /dashboard) — โครงหน้า:
 *   แถบต้อนรับ (ชื่อ + วันนี้ + ทางลัดตามสิทธิ์เมนู) → ข่าวสาร (2/3) + งานที่ต้องจัดการ / กำหนดการ (1/3) → การ์ดตัวเลขหลัก 4 ใบ → วันลาปีนี้
 *   → ใบแจ้งงานล่าสุด · อุปกรณ์ที่ยืม/VPN (ครึ่งต่อครึ่ง)
 */
export default async function DashboardPage() {
  const [{ data: d }, user, config, { t, fmt, locale }, news, pastNews] = await Promise.all([
    apiFetch<{ data: Dashboard }>("/dashboard"),
    getCurrentUser(),
    getUiConfig(),
    getI18n(),
    loadNews(),
    loadPastNews(),
  ]);
  const range = (from: string, to: string) => (from === to ? fmt.date(from) : `${fmt.date(from)} – ${fmt.date(to)}`);
  const waitingHref = d.approvals > 0 ? "/tickets/approvals" : "/tickets?mine=1&status=approval_requested";
  const monthFmt = new Intl.DateTimeFormat(locale === "th" ? "th-TH" : "en-GB", { month: "short", timeZone: "UTC" });

  // ทางลัด — แสดงเฉพาะเมนูที่ผู้ใช้เปิดได้ (กฎเดียวกับเมนู)
  const quick = (
    [
      { href: "/tickets/new", label: "dashboard.quick.ticketNew", icon: PlusIcon },
      { href: "/meeting-rooms", label: "dashboard.quick.meeting", icon: MeetingRoomIcon },
      { href: "/vehicles", label: "dashboard.quick.vehicle", icon: CarIcon },
      { href: "/leave", label: "dashboard.quick.leave", icon: CalendarIcon },
    ] as const
  ).filter((q) => routeAllowed(user, config, q.href));

  // การ์ดตัวเลขหลัก: ฝ่าย IT = คิวงาน IT, คนทั่วไป = ใบแจ้งงานของฉัน
  const stats = d.it
    ? [
        { href: "/it/tickets?status=approved", label: t("dashboard.itWaiting"), value: d.it.waiting, icon: InboxIcon, color: "accent" as Color },
        { href: "/it/tickets?status=in_progress", label: t("dashboard.itInProgress"), value: d.it.in_progress, icon: WrenchIcon, color: "info" as Color },
        { href: "/it/tickets?status=pending_it_head", label: t("dashboard.itReview"), value: d.it.review, icon: ClipboardIcon, color: "warning" as Color },
        { href: "/it/tickets?status=completed", label: t("dashboard.itDoneMonth"), value: d.it.done_month, icon: CheckCircleIcon, color: "success" as Color },
      ]
    : [
        { href: "/tickets?mine=1", label: t("dashboard.ticketsOpen"), value: d.tickets.open, icon: ClipboardIcon, color: "info" as Color },
        { href: waitingHref, label: t("dashboard.ticketsWaitingMe"), value: d.tickets.waiting_me, icon: InboxIcon, color: "warning" as Color },
        { href: "/tickets?mine=1&status=pending_requester", label: t("dashboard.toClose"), value: d.tickets.to_close, icon: CheckCircleIcon, color: "danger" as Color },
        { href: "/tickets?mine=1&status=completed", label: t("dashboard.ticketsCompleted"), value: d.tickets.completed, icon: CheckCircleIcon, color: "success" as Color },
      ];

  // งานที่ต้องจัดการ — เฉพาะเรื่องที่มีค้าง
  const todos = [
    { href: waitingHref, label: t("dashboard.ticketsWaitingMe"), count: d.tickets.waiting_me, icon: InboxIcon, color: "warning" as Color },
    { href: "/tickets?mine=1&status=pending_requester", label: t("dashboard.toClose"), count: d.tickets.to_close, icon: CheckCircleIcon, color: "danger" as Color },
    ...(d.it
      ? [
          { href: "/it/tickets?status=approved", label: t("dashboard.itWaiting"), count: d.it.waiting, icon: WrenchIcon, color: "accent" as Color },
          { href: "/kpi", label: t("dashboard.kpiPending"), count: d.it.kpi_pending, icon: ChartIcon, color: "info" as Color },
        ]
      : []),
  ].filter((x) => x.count > 0);
  const todoTotal = todos.reduce((s, x) => s + x.count, 0);

  // กำหนดการที่กำลังจะถึง — ห้องประชุม / รถ / ลา รวมกันเรียงตามวัน
  const agenda: AgendaItem[] = [
    ...d.meetings.map((m) => ({ key: `m${m.id}`, date: m.date, sort: `${m.date} ${m.start_time}`, title: m.title, detail: `${m.room} · ${m.start_time}–${m.end_time}`, href: "/meeting-rooms/mine", icon: MeetingRoomIcon, color: "success" as Color })),
    ...d.vehicles.map((v) => ({
      key: `v${v.id}`,
      date: v.start_on,
      sort: `${v.start_on} ${v.start_time}`,
      title: v.vehicle ? `${v.vehicle}${v.plate ? ` (${v.plate})` : ""}` : t("dashboard.vehicleUnassigned"),
      detail: `${range(v.start_on, v.end_on)} · ${v.start_time}–${v.end_time} · ${t(`dashboard.vehicleStatus.${v.status}` as MessageKey)}`,
      href: "/vehicles/mine",
      icon: CarIcon,
      color: "warning" as Color,
    })),
    ...d.leaves.map((l) => ({
      key: `l${l.id}`,
      date: l.start_on,
      sort: `${l.start_on} 00:00`,
      title: t(`leave.types.${l.leave_type}` as MessageKey),
      detail: `${range(l.start_on, l.end_on)} · ${t("dashboard.leaveDays", { days: fmt.number(l.days) })} · ${t(`leave.statuses.${l.status}` as MessageKey)}`,
      href: "/leave",
      icon: CalendarIcon,
      color: "danger" as Color,
    })),
  ]
    .sort((a, b) => a.sort.localeCompare(b.sort))
    .slice(0, 8);

  return (
    <div className="space-y-5">
      {/* แถบต้อนรับ */}
      <section className="relative overflow-hidden rounded-2xl bg-linear-to-br from-accent-50 via-surface to-info-50 p-5 ring-1 ring-line sm:p-6 dark:from-accent-400/10 dark:via-surface dark:to-info-400/10">
        <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-12 h-48 w-48 rounded-full bg-accent-200/40 blur-2xl dark:bg-accent-400/10" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-16 right-32 h-40 w-40 rounded-full bg-info-200/40 blur-2xl dark:bg-info-400/10" />
        <div className="relative flex flex-wrap items-center justify-between gap-5">
          <div className="min-w-0 space-y-3">
            <div className="flex items-center gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-accent-500 text-white shadow-sm">
                <GaugeIcon width={22} height={22} />
              </span>
              <div className="min-w-0">
                <h1 className="truncate text-xl font-bold text-ink sm:text-2xl">{t("dashboard.hello", { name: user.name })}</h1>
                <p className="text-sm text-muted">{t("dashboard.heroSubtitle")}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-1 text-xs font-medium text-ink ring-1 ring-line">
                <CalendarIcon width={14} height={14} className="text-accent-600 dark:text-accent-300" />
                {t("dashboard.today", { date: fmt.date(new Date().toISOString()) })}
              </span>
              {quick.map((q) => (
                <Link key={q.href} href={q.href} className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-surface px-3 py-1 text-xs font-medium text-accent-700 ring-1 ring-accent-200 transition-colors hover:bg-accent-50 dark:text-accent-300 dark:ring-accent-400/30 dark:hover:bg-accent-400/10">
                  <q.icon width={14} height={14} />
                  {t(q.label)}
                </Link>
              ))}
            </div>
          </div>
          <div aria-hidden="true" className="hidden shrink-0 grid-cols-2 gap-2 sm:grid">
            {[ClipboardIcon, MeetingRoomIcon, CarIcon, CalendarIcon].map((Ic, i) => (
              <span key={i} className={`grid h-12 w-12 place-items-center rounded-2xl shadow-sm ${COLOR[ROTATE[i]].solid} ${i % 2 ? "translate-y-3" : ""}`}>
                <Ic width={22} height={22} />
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* ถัดจากแถบต้อนรับ: ประกาศ/ข่าวสาร (2/3) + งานที่ต้องจัดการ / กำหนดการ (1/3) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Panel title={t("dashboard.news.title")} icon={BellIcon} color="accent" action={<PastNews items={pastNews} />} className="min-w-0 lg:col-span-2">
          <NewsCarousel key={news.map((a) => a.id).join(",")} items={news} />
        </Panel>

        {/* คอลัมน์ขวา */}
        <aside className="min-w-0 space-y-5">
          <Panel title={t("dashboard.todo")} icon={InboxIcon} color="danger" badge={todoTotal}>
            {todos.length ? (
              <ul className="space-y-2">
                {todos.map((x) => (
                  <li key={x.label}>
                    <Link href={x.href} className="flex cursor-pointer items-center gap-3 rounded-xl p-2.5 ring-1 ring-line transition-colors hover:bg-subtle">
                      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${COLOR[x.color].chip}`}>
                        <x.icon width={16} height={16} />
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm text-ink">{x.label}</span>
                      <span className="rounded-full bg-danger-500 px-2 py-0.5 text-xs font-semibold tabular-nums text-white">{x.count}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="flex items-center justify-center gap-2 py-6 text-sm text-success-700 dark:text-success-300">
                <CheckCircleIcon width={18} height={18} />
                {t("dashboard.noTodo")}
              </p>
            )}
          </Panel>

          <Panel title={t("dashboard.agenda")} icon={CalendarIcon} color="success">
            {agenda.length ? (
              <ul className="space-y-2">
                {agenda.map((a) => (
                  <li key={a.key}>
                    <Link href={a.href} className="flex cursor-pointer items-center gap-3 rounded-xl p-2 transition-colors hover:bg-subtle">
                      <span className={`flex w-12 shrink-0 flex-col items-center rounded-xl py-1.5 ${COLOR[a.color].chip}`}>
                        <span className="text-lg font-bold leading-none tabular-nums">{Number(a.date.slice(8, 10))}</span>
                        <span className="text-3xs font-medium">{monthFmt.format(new Date(`${a.date.slice(0, 10)}T00:00:00Z`))}</span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5 text-sm font-medium text-ink">
                          <a.icon width={14} height={14} className="shrink-0 text-muted" />
                          <span className="truncate">{a.title}</span>
                        </span>
                        <span className="block truncate text-xs text-muted">{a.detail}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty text={t("dashboard.noAgenda")} />
            )}
          </Panel>
        </aside>
      </div>

      {/* การ์ดตัวเลขหลัก */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((s) => (
          <Stat key={s.href + s.label} {...s} value={fmt.number(s.value)} />
        ))}
      </div>

      {/* วันลาปีนี้ — การ์ดพาสเทล + แถบที่ใช้ไป */}
      {d.leave_balance.length > 0 && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          {d.leave_balance.map((b, i) => {
            const c = COLOR[ROTATE[i % ROTATE.length]];
            const used = b.approved + b.pending;
            const pct = b.quota ? Math.min(100, Math.round((used / b.quota) * 100)) : 0;
            return (
              <Link key={b.type} href="/leave" className={`flex cursor-pointer flex-col gap-2 rounded-2xl p-4 ring-1 transition-shadow hover:shadow-md ${c.soft}`}>
                <span className="truncate text-xs font-medium text-muted">{t(`leave.types.${b.type}` as MessageKey)}</span>
                <span className="text-lg font-bold tabular-nums leading-tight text-ink">{b.remaining === null ? t("dashboard.unlimited") : t("dashboard.leaveLeft", { days: fmt.number(b.remaining) })}</span>
                {b.quota !== null && (
                  <span className="h-1.5 overflow-hidden rounded-full bg-surface/80 dark:bg-line" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                    <span className={`block h-full rounded-full ${c.bar}`} style={{ width: `${pct}%` }} />
                  </span>
                )}
                <span className="text-2xs tabular-nums text-faint">
                  {t("dashboard.leaveUsed", { used: fmt.number(used) })}
                  {b.quota !== null && ` / ${fmt.number(b.quota)}`}
                </span>
              </Link>
            );
          })}
        </div>
      )}

      {/* ใบแจ้งงานล่าสุด · อุปกรณ์ที่ยืม/VPN */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Panel
          title={t(d.tickets.recent_scope === "all" ? "dashboard.recentAll" : "dashboard.recentTickets")}
          icon={ClipboardIcon}
          color="info"
          href={d.tickets.recent_scope === "all" ? "/tickets/all" : "/tickets?mine=1"}
          more={t("dashboard.viewAll")}
        >
          {d.tickets.recent.length ? (
            <ul className="divide-y divide-line">
              {d.tickets.recent.map((tk) => (
                <li key={tk.id}>
                  <Link href={`/tickets/${tk.id}`} className="-mx-2 flex cursor-pointer flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg px-2 py-3 text-sm hover:bg-subtle">
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-ink">{ticketSubject(tk.type, tk.type_other, t)}</span>
                      <span className="block truncate text-xs text-muted">
                        {fmt.date(tk.requested_at)}
                        {d.tickets.recent_scope === "all" && ` · ${tk.requester ?? "-"}${tk.assignee ? ` → ${tk.assignee}` : ""}`}
                      </span>
                    </span>
                    <TicketStatusBadge status={tk.status} t={t} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Empty text={t("dashboard.noTickets")} />
          )}
        </Panel>

        <Panel title={t("dashboard.loans")} icon={BoxIcon} color="accent" href="/loans/mine" more={t("dashboard.viewAll")}>
          {d.loans.length + d.vpn.length ? (
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              {d.loans.map((l) => (
                <li key={l.id} className="flex items-center gap-3 rounded-xl p-3 ring-1 ring-line">
                  <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${COLOR.accent.chip}`}>
                    <BoxIcon width={16} height={16} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink">{l.asset}</span>
                    <span className="block truncate text-xs text-muted">
                      <span className="font-mono">{l.asset_tag}</span> · {t("dashboard.returnBy", { date: `${fmt.date(l.end_on)} ${l.end_time}` })}
                    </span>
                  </span>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${l.status === "on_loan" ? tone.info.badge : tone.warning.badge}`}>{t(`dashboard.loanStatus.${l.status}` as MessageKey)}</span>
                </li>
              ))}
              {d.vpn.map((v) => (
                <li key={v.id} className="flex items-center gap-3 rounded-xl p-3 ring-1 ring-line">
                  <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${COLOR.success.chip}`}>
                    <KeyIcon width={16} height={16} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-ink">VPN</span>
                    {v.until && <span className="block text-xs text-muted">{t("dashboard.vpnUntil", { date: fmt.date(v.until) })}</span>}
                  </span>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${v.status === "active" ? tone.success.badge : tone.warning.badge}`}>{t(`dashboard.vpnStatus.${v.status}` as MessageKey)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty text={t("dashboard.noLoans")} />
          )}
        </Panel>
      </div>
    </div>
  );
}
