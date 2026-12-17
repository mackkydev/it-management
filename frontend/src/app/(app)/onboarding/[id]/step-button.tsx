"use client";

import { useRouter } from "next/navigation";
import { useTransition, type ComponentType, type SVGProps } from "react";
import { onboardingStep, type OnboardingStep } from "@/app/actions/onboarding";
import { useConfirm } from "@/components/dialog-provider";
import { CheckCircleIcon, InboxIcon, SendIcon, SpinnerIcon } from "@/components/icons";
import { useToast } from "@/components/toast";
import { btn } from "@/components/ui";
import { useI18n } from "@/i18n/client";
import type { MessageKey } from "@/i18n/types";

const STEP: Record<OnboardingStep, { label: MessageKey; confirm: MessageKey | null; icon: ComponentType<SVGProps<SVGSVGElement>> }> = {
  send: { label: "onboarding.flow.send", confirm: "onboarding.flow.sendConfirm", icon: SendIcon },
  accept: { label: "onboarding.flow.accept", confirm: null, icon: InboxIcon },
  "it-done": { label: "onboarding.flow.itDone", confirm: "onboarding.flow.itDoneConfirm", icon: SendIcon },
  acknowledge: { label: "onboarding.flow.acknowledge", confirm: "onboarding.flow.acknowledgeConfirm", icon: CheckCircleIcon },
};

/** ปุ่มขั้นของลำดับงาน — ส่งฝ่าย IT / รับงาน / แจ้งเสร็จ / ฝ่ายบุคคลรับงาน */
export function OnboardingStepButton({ id, docNo, step }: { id: number; docNo: string; step: OnboardingStep }) {
  const { t } = useI18n();
  const confirm = useConfirm();
  const toast = useToast();
  const router = useRouter();
  const [pending, start] = useTransition();
  const s = STEP[step];
  const Icon = s.icon;

  const run = async () => {
    if (s.confirm && !(await confirm(t(s.confirm, { no: docNo })))) return;
    start(async () => {
      const res = await onboardingStep(id, step);
      toast(res.ok ? "success" : "error", res.message ?? t("common.saveFailed"));
      if (res.ok) router.refresh();
    });
  };

  return (
    <button type="button" onClick={run} disabled={pending} aria-busy={pending} className={`${btn.primary} ${btn.sm} disabled:cursor-not-allowed`}>
      {pending ? <SpinnerIcon width={14} height={14} /> : <Icon width={14} height={14} />}
      {t(s.label)}
    </button>
  );
}
