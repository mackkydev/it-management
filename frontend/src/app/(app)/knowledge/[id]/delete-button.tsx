"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteKnowledge } from "@/app/actions/knowledge";
import { useConfirm } from "@/components/dialog-provider";
import { SpinnerIcon, TrashIcon } from "@/components/icons";
import { ResultToast } from "@/components/toast";
import { btn } from "@/components/ui";
import { useI18n } from "@/i18n/client";

/** ลบเรื่องออกจากคลังความรู้ (ถามยืนยัน) แล้วกลับไปหน้ารายการ */
export function DeleteKnowledgeButton({ id, title }: { id: number; title: string }) {
  const { t } = useI18n();
  const confirm = useConfirm();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ ok?: boolean; message?: string }>({});

  const remove = async () => {
    if (!(await confirm(t("knowledge.deleteConfirm", { title }), { danger: true }))) return;
    start(async () => {
      const res = await deleteKnowledge(id);
      if (res.ok) router.push("/knowledge?deleted=1");
      else setResult(res);
    });
  };

  return (
    <>
      {result.message && <ResultToast result={result} />}
      <button type="button" onClick={remove} disabled={pending} aria-busy={pending} className={btn.danger}>
        {pending ? <SpinnerIcon /> : <TrashIcon />}
        {t("common.delete")}
      </button>
    </>
  );
}
