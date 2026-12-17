"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { deleteMessage, replyMessage } from "@/app/actions/messages";
import { useConfirm } from "@/components/dialog-provider";
import { ReplyIcon, SpinnerIcon, TrashIcon } from "@/components/icons";
import { ResultToast } from "@/components/toast";
import { btn, card, input, inputError } from "@/components/ui";
import { useI18n } from "@/i18n/client";

/** ช่องตอบกลับท้ายเรื่อง — ส่งถึงผู้ส่งของข้อความล่าสุดที่ส่งถึงฉัน */
export function ReplyBox({ id, to }: { id: string; to: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ ok?: boolean; message?: string }>({});

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!body.trim()) return setError(t("messages.validate.body"));
    start(async () => {
      const r = await replyMessage(id, body.trim());
      setResult(r);
      if (r.ok) {
        setBody("");
        router.refresh();
      } else setError(r.errors?.body ?? r.message ?? "");
    });
  };

  return (
    <form onSubmit={submit} className={`space-y-3 p-4 ${card}`} noValidate>
      {result.message && <ResultToast result={result} />}
      <label htmlFor="reply-body" className="block text-sm font-medium">
        {t("messages.replyTo", { name: to })}
      </label>
      <textarea
        id="reply-body"
        rows={4}
        maxLength={5000}
        value={body}
        onChange={(e) => {
          setBody(e.target.value);
          setError("");
        }}
        className={`${input} ${error ? inputError : ""}`}
      />
      {error && <p className="text-xs text-red-500">{error}</p>}
      <div className="flex justify-end">
        <button type="submit" disabled={pending} aria-busy={pending} className={btn.primary}>
          {pending ? <SpinnerIcon /> : <ReplyIcon />}
          {t("messages.reply")}
        </button>
      </div>
    </form>
  );
}

/** เอาเรื่องออกจากกล่องข้อความของฉัน (ถามยืนยัน) */
export function DeleteThreadButton({ id }: { id: string }) {
  const { t } = useI18n();
  const confirm = useConfirm();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ ok?: boolean; message?: string }>({});

  const remove = async () => {
    if (!(await confirm(t("messages.deleteConfirm"), { danger: true }))) return;
    start(async () => {
      const r = await deleteMessage(id);
      if (r.ok) router.push("/messages?deleted=1");
      else setResult(r);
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
