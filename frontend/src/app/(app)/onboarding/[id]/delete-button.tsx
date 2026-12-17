"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteOnboarding } from "@/app/actions/onboarding";
import { useConfirm } from "@/components/dialog-provider";
import { SpinnerIcon, TrashIcon } from "@/components/icons";
import { ResultToast } from "@/components/toast";
import { btn } from "@/components/ui";
import { useI18n } from "@/i18n/client";

/** ลบใบคำขอสิทธิ์พนักงานใหม่ (ถามยืนยัน) แล้วกลับไปหน้ารายการ */
export function DeleteOnboardingButton({ id, no, name }: { id: number; no: string; name: string }) {
  const { t } = useI18n();
  const confirm = useConfirm();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ ok?: boolean; message?: string }>({});

  const remove = async () => {
    if (!(await confirm(t("onboarding.deleteConfirm", { no, name }), { danger: true }))) return;
    start(async () => {
      const res = await deleteOnboarding(id);
      if (res.ok) router.push("/onboarding?deleted=1");
      else setResult(res);
    });
  };

  return (
    <>
      {result.message && <ResultToast result={result} />}
      <button type="button" onClick={remove} disabled={pending} aria-busy={pending} className={`${btn.danger} ${btn.sm}`}>
        {pending ? <SpinnerIcon width={14} height={14} /> : <TrashIcon width={14} height={14} />}
        {t("common.delete")}
      </button>
    </>
  );
}
