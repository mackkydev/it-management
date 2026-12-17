import { CheckIcon } from "@/components/icons";
import { tone } from "@/components/ui";
import type { Formatters, TFunction } from "@/i18n/types";
import type { OnboardingRequest } from "@/lib/types";

type StepKey = "submitted" | "hr" | "accept" | "it" | "acknowledge" | "done";
type State = "done" | "current" | "upcoming";

const ORDER: StepKey[] = ["submitted", "hr", "accept", "it", "acknowledge", "done"];

/** สถานะ → ขั้นที่กำลังทำ (index ใน ORDER) — completed = ผ่านทุกขั้น */
const CURRENT: Record<OnboardingRequest["status"], number> = {
  submitted: 1,
  sent_to_it: 2,
  in_progress: 3,
  it_done: 4,
  completed: ORDER.length,
};

/**
 * ไทม์ไลน์ขั้นตอนของใบคำขอสิทธิ์พนักงานใหม่ (หน้าตาเดียวกับไทม์ไลน์ใบแจ้งงาน — tickets/[id]/process-timeline.tsx):
 * ผู้แจ้งบันทึก → ฝ่ายบุคคลส่งฝ่าย IT → IT รับงาน → IT ดำเนินการ → ฝ่ายบุคคลรับงาน → แจ้งผู้แจ้ง
 * ขั้นปัจจุบันแสดงคำอธิบายสิ่งที่รออยู่ (`waitText`)
 */
export function OnboardingTimeline({ r, t, fmt, waitText }: { r: OnboardingRequest; t: TFunction; fmt: Formatters; waitText: string | undefined }) {
  const current = CURRENT[r.status] ?? 1;
  const info: Record<StepKey, { who?: string | null; at?: string | null; note?: string | null }> = {
    submitted: { who: r.created_by, at: r.created_at },
    hr: { who: r.sent_by, at: r.sent_at },
    accept: { who: r.assignee?.name ?? null, at: r.accepted_at },
    it: { who: r.assignee?.name ?? null, at: r.it_done_at },
    acknowledge: { at: r.completed_at },
    done: { at: r.completed_at, note: r.kpi_recorded && r.assignee ? t("onboarding.flow.kpi", { name: r.assignee.name }) : null },
  };

  const steps = ORDER.map((key, i) => {
    const state: State = i < current ? "done" : i === current ? "current" : "upcoming";
    return { key, state, ...(state === "upcoming" ? {} : info[key]), ...(state === "current" ? { note: waitText } : {}) };
  });

  const dot = (s: State) => (s === "done" ? tone.success.badge : s === "current" ? "bg-accent-500 text-white ring-4 ring-accent-200 dark:ring-accent-400/30" : tone.idle.badge);

  return (
    <ol className="flex flex-col gap-4 md:flex-row md:gap-0" aria-label={t("onboarding.flow.title")}>
      {steps.map((s, i) => (
        <li key={s.key} className="relative flex gap-3 md:flex-1 md:flex-col md:items-center md:gap-2 md:text-center">
          {i < steps.length - 1 && (
            <span
              aria-hidden="true"
              className={`absolute left-[15px] top-8 h-[calc(100%-8px)] w-0.5 md:left-[calc(50%+18px)] md:top-[15px] md:h-0.5 md:w-[calc(100%-36px)] ${s.state === "done" ? "bg-success-300 dark:bg-success-400/40" : "bg-line"}`}
            />
          )}
          <span className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${dot(s.state)}`} aria-current={s.state === "current" ? "step" : undefined}>
            {s.state === "done" ? <CheckIcon width={15} height={15} /> : i + 1}
          </span>
          <div className="min-w-0 md:px-1">
            <p className={`text-sm font-medium ${s.state === "upcoming" ? "text-faint" : "text-ink"}`}>{t(`onboarding.flow.steps.${s.key}`)}</p>
            {s.state === "current" && <p className="text-xs font-medium text-accent-600 dark:text-accent-300">{t("tickets.timeline.now")}</p>}
            {s.who && <p className="truncate text-xs text-muted">{s.who}</p>}
            {s.at && <p className="text-xs text-faint">{fmt.dateTime(s.at)}</p>}
            {s.note && <p className="text-xs text-muted">{s.note}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}
