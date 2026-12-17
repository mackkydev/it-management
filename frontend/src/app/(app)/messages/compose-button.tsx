"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useState, useTransition, type FormEvent } from "react";
import { loadMessageOptions, searchMessagePeople, sendMessage } from "@/app/actions/messages";
import { AppSelect } from "@/components/app-select";
import { MailIcon, SendIcon, SpinnerIcon, XIcon } from "@/components/icons";
import { ModalShell } from "@/components/modal-shell";
import { SuggestInput, type SuggestItem } from "@/components/suggest-input";
import { ResultToast } from "@/components/toast";
import { alert, btn, input, inputError } from "@/components/ui";
import { useI18n } from "@/i18n/client";
import type { MessageOptions } from "@/lib/types";

type Person = { id: number; name: string; email: string | null; department: string | null };
type Kind = "department" | "division" | "branch" | "group";
/** ผู้รับที่เลือก 1 chip — รายคน หรือทั้งกลุ่ม */
type Chip = { kind: "user"; id: number; label: string } | { kind: Kind; value: string; label: string; count: number };
type Field = "subject" | "body" | "recipients";

const chipKey = (c: Chip) => (c.kind === "user" ? `user:${c.id}` : `${c.kind}:${c.value}`);

/**
 * ปุ่ม "เขียนข้อความ" + กล่องเขียนข้อความ: ผู้รับรายคน (พิมพ์ค้นหา เลือกได้หลายคน) +
 * ทั้งแผนก / ฝ่าย / สาขา / กลุ่มสิทธิ์ (canBroadcast) — ส่งแล้วไปหน้าเรื่องที่ส่ง
 * initialTo = ผู้รับเริ่มต้น (เช่น ปุ่มส่งข้อความจากหน้าอื่น), autoOpen = เปิดกล่องทันที
 */
export function ComposeButton({ canBroadcast, initialTo, autoOpen = false }: { canBroadcast: boolean; initialTo?: { id: number; name: string } | null; autoOpen?: boolean }) {
  const { t } = useI18n();
  const router = useRouter();
  const titleId = useId();
  const [open, setOpen] = useState(autoOpen);
  const [pending, start] = useTransition();
  const [query, setQuery] = useState("");
  const [chips, setChips] = useState<Chip[]>(initialTo ? [{ kind: "user", id: initialTo.id, label: initialTo.name }] : []);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<{ ok?: boolean; message?: string }>({});
  const [options, setOptions] = useState<MessageOptions | null>(null);
  const [kind, setKind] = useState<Kind>("department");

  const clear = (f: Field) => setErrors((e) => ({ ...e, [f]: undefined }));
  const add = (c: Chip) => {
    setChips((list) => (list.some((x) => chipKey(x) === chipKey(c)) ? list : [...list, c]));
    clear("recipients");
  };

  // ตัวเลือกส่งแบบกลุ่ม: โหลดครั้งแรกที่เปิดกล่อง
  useEffect(() => {
    if (open && canBroadcast && !options) void loadMessageOptions().then((o) => o && setOptions(o));
  }, [open, canBroadcast, options]);
  const openModal = () => setOpen(true);

  const close = () => {
    if (pending) return;
    setOpen(false);
    setErrors({});
    setMessage("");
  };

  const loadPeople = async (q: string): Promise<SuggestItem<Person>[]> =>
    (await searchMessagePeople(q)).map((p) => ({ value: p.name, hint: [p.department, p.email].filter(Boolean).join(" · ") || undefined, data: p }));

  const groupChoices = (): { value: string; label: string; count: number }[] => {
    if (!options) return [];
    if (kind === "department") return options.departments.map((d) => ({ value: d.name, label: d.name, count: d.count }));
    if (kind === "division") return options.divisions.map((d) => ({ value: d.name, label: d.name, count: d.count }));
    if (kind === "branch") return options.branches.map((b) => ({ value: String(b.id), label: b.name, count: b.count }));
    return options.groups.map((g) => ({ value: g.key, label: g.name, count: g.count }));
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const found: Partial<Record<Field, string>> = {};
    if (!chips.length) found.recipients = t("messages.validate.recipients");
    if (!subject.trim()) found.subject = t("messages.validate.subject");
    if (!body.trim()) found.body = t("messages.validate.body");
    if (Object.keys(found).length) {
      setErrors(found);
      setMessage(t("common.checkInput"));
      return;
    }
    const of = (k: Kind) => chips.filter((c) => c.kind === k).map((c) => (c as { value: string }).value);
    setMessage("");
    start(async () => {
      const r = await sendMessage({
        subject: subject.trim(),
        body: body.trim(),
        user_ids: chips.flatMap((c) => (c.kind === "user" ? [c.id] : [])),
        departments: of("department"),
        divisions: of("division"),
        branch_ids: of("branch").map(Number),
        groups: of("group"),
      });
      if (r.ok && r.id) {
        setResult(r);
        setOpen(false);
        setChips([]);
        setSubject("");
        setBody("");
        router.push(`/messages/${r.id}`);
        return;
      }
      setErrors((r.errors ?? {}) as Partial<Record<Field, string>>);
      setMessage(r.errors?.recipients ?? r.message ?? "");
    });
  };

  const cls = (f: Field) => `${input} ${errors[f] ? inputError : ""}`;
  const kindLabel = (k: Kind) => t(`messages.kind.${k}`);

  return (
    <>
      {result.message && <ResultToast result={result} />}
      <button type="button" onClick={openModal} className={btn.primary}>
        <MailIcon />
        {t("messages.compose")}
      </button>
      {open && (
        <ModalShell id={titleId} title={t("messages.compose")} onClose={close} busy={pending} size="lg">
          <form onSubmit={onSubmit} className="space-y-4" noValidate>
            {message && <div className={alert.error}>{message}</div>}

            <div>
              <label htmlFor="msg-to" className="mb-1 block text-sm font-medium">
                {t("messages.field.to")}
                <span className="text-red-500"> *</span>
              </label>
              {chips.length > 0 && (
                <ul className="mb-2 flex flex-wrap gap-1.5">
                  {chips.map((c) => (
                    <li key={chipKey(c)} className="inline-flex items-center gap-1 rounded-full bg-accent-100 py-1 pl-3 pr-1 text-xs font-medium text-accent-800 dark:bg-accent-400/15 dark:text-accent-200">
                      {c.kind !== "user" && <span className="text-accent-600 dark:text-accent-300">{kindLabel(c.kind)}:</span>}
                      {c.label}
                      {c.kind !== "user" && <span className="text-muted">({t("messages.people", { count: c.count })})</span>}
                      <button
                        type="button"
                        onClick={() => setChips((list) => list.filter((x) => chipKey(x) !== chipKey(c)))}
                        aria-label={t("messages.removeRecipient", { name: c.label })}
                        className="flex h-5 w-5 cursor-pointer items-center justify-center rounded-full hover:bg-accent-200 dark:hover:bg-accent-400/25"
                      >
                        <XIcon width={11} height={11} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <SuggestInput<Person>
                id="msg-to"
                value={query}
                onChange={setQuery}
                load={loadPeople}
                allowNew={false}
                placeholder={t("messages.searchPeople")}
                onPick={(s) => {
                  if (s.data) add({ kind: "user", id: s.data.id, label: s.data.name });
                  setQuery("");
                }}
                className={cls("recipients")}
              />
              {errors.recipients && <p className="mt-1 text-xs text-red-500">{errors.recipients}</p>}
            </div>

            {canBroadcast && (
              <div className="rounded-xl bg-subtle/60 p-3">
                <p className="mb-2 text-xs font-medium text-muted">{t("messages.broadcastHint")}</p>
                {options === null ? (
                  <p className="flex items-center gap-2 text-xs text-muted">
                    <SpinnerIcon width={14} height={14} />
                    {t("common.loading")}
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-[10rem_minmax(0,1fr)]">
                    <AppSelect value={kind} onValueChange={(v) => setKind(v as Kind)} className={input} aria-label={t("messages.field.groupType")}>
                      {(["department", "division", "branch", "group"] as const).map((k) => (
                        <option key={k} value={k}>
                          {kindLabel(k)}
                        </option>
                      ))}
                    </AppSelect>
                    <AppSelect
                      key={kind}
                      value=""
                      onValueChange={(v) => {
                        const c = groupChoices().find((x) => x.value === v);
                        if (c) add({ kind, value: c.value, label: c.label, count: c.count });
                      }}
                      className={input}
                      aria-label={t("messages.field.groupValue")}
                    >
                      <option value="">{t("messages.chooseGroup", { kind: kindLabel(kind) })}</option>
                      {groupChoices().map((c) => (
                        <option key={c.value} value={c.value}>
                          {`${c.label} (${t("messages.people", { count: c.count })})`}
                        </option>
                      ))}
                    </AppSelect>
                  </div>
                )}
              </div>
            )}

            <div>
              <label htmlFor="msg-subject" className="mb-1 block text-sm font-medium">
                {t("messages.field.subject")}
                <span className="text-red-500"> *</span>
              </label>
              <input
                id="msg-subject"
                value={subject}
                maxLength={200}
                onChange={(e) => {
                  setSubject(e.target.value);
                  clear("subject");
                }}
                className={cls("subject")}
              />
              {errors.subject && <p className="mt-1 text-xs text-red-500">{errors.subject}</p>}
            </div>

            <div>
              <label htmlFor="msg-body" className="mb-1 block text-sm font-medium">
                {t("messages.field.body")}
                <span className="text-red-500"> *</span>
              </label>
              <textarea
                id="msg-body"
                rows={6}
                value={body}
                maxLength={5000}
                onChange={(e) => {
                  setBody(e.target.value);
                  clear("body");
                }}
                className={cls("body")}
              />
              {errors.body && <p className="mt-1 text-xs text-red-500">{errors.body}</p>}
            </div>

            <div className="flex justify-end gap-2 border-t border-line pt-4">
              <button type="button" onClick={close} disabled={pending} className={btn.secondary}>
                {t("common.cancel")}
              </button>
              <button type="submit" disabled={pending} aria-busy={pending} className={btn.primary}>
                {pending ? <SpinnerIcon /> : <SendIcon />}
                {t("messages.send")}
              </button>
            </div>
          </form>
        </ModalShell>
      )}
    </>
  );
}
