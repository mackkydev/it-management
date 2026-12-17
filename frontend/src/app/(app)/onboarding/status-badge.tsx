import { tone } from "@/components/ui";
import type { TFunction } from "@/i18n/types";
import type { OnboardingStatus } from "@/lib/types";

/** สีขั้นของใบคำขอสิทธิ์พนักงานใหม่ — รอฝ่ายบุคคล = เตือน, ฝ่าย IT = ข้อมูล, รอฝ่ายบุคคลรับงาน = เตือน, เสร็จสิ้น = สำเร็จ */
const STYLE: Record<OnboardingStatus, { badge: string; dot: string }> = {
  submitted: tone.warning,
  sent_to_it: tone.info,
  in_progress: tone.info,
  it_done: tone.warning,
  completed: tone.success,
};

export function OnboardingStatusBadge({ status, t }: { status: OnboardingStatus; t: TFunction }) {
  const s = STYLE[status] ?? tone.idle;
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${s.badge}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} aria-hidden="true" />
      {t(`onboarding.statuses.${status}`)}
    </span>
  );
}
