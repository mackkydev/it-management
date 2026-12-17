"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { createOnboardingUser, revealOnboardingCredentials, saveOnboardingCredentials } from "@/app/actions/onboarding";
import { CopyIcon, EyeIcon, KeyIcon, PencilIcon, PlusIcon, SaveIcon, SparklesIcon, SpinnerIcon, TrashIcon, UsersIcon } from "@/components/icons";
import { ModalShell } from "@/components/modal-shell";
import { PasswordInput } from "@/components/password-input";
import { useToast } from "@/components/toast";
import { Tooltip } from "@/components/tooltip";
import { alert, btn, card, input, inputError } from "@/components/ui";
import { useI18n } from "@/i18n/client";
import type { OnboardingCredential, OnboardingRequest, OnboardingReveal } from "@/lib/types";

const IT_SYSTEM = "IT-System";
const MAX_ROWS = 20;
const blank = (system = ""): OnboardingCredential => ({ system, host: null, username: null, password: null, note: null });
/** สุ่มรหัสเปิดดู 8 ตัว (ไม่มีตัวที่สับสน 0/O/1/l/I) */
const randomCode = () => {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  return Array.from(crypto.getRandomValues(new Uint32Array(8)), (n) => chars[n % chars.length]).join("");
};
/** เรียน คุณ{ชื่อ} — ตัดคำนำหน้าชื่อออก */
const firstName = (name: string) => name.replace(/^(นางสาว|นาง|นาย|น\.ส\.|Mr\.?|Mrs\.?|Ms\.?|Miss)\s*/i, "").trim();
const omit = (o: Record<string, string>, k: string) => Object.fromEntries(Object.entries(o).filter(([x]) => x !== k));
const label = "mb-1 block text-xs font-medium text-muted";

type Props = Pick<OnboardingRequest, "id" | "doc_no" | "employee_name" | "status" | "credentials_count" | "can_record" | "can_reveal" | "can_create_user" | "created_user">;

/**
 * ข้อมูลการเข้าใช้งานระบบที่ส่งกลับผู้แจ้ง (ตามตัวอย่างไฟล์ Word "เพิ่ม User")
 * ฝ่าย IT: แก้แถว (แถวแรก IT-System บังคับ) + รหัสเปิดดู (≥ 4 ตัว + ปุ่มสุ่ม) — แก้ของเดิมต้องเปิดดูด้วยรหัสก่อนแล้วกด "แก้ไข"
 * ผู้แจ้ง / ฝ่ายบุคคล: เปิดดูด้วยรหัสเปิดดู → แสดงแบบจดหมาย + คัดลอกทั้งหมด
 */
export function CredentialsPanel({ r, canOpenUser }: { r: Props; canOpenUser: boolean }) {
  const { t } = useI18n();
  const [editing, setEditing] = useState<OnboardingCredential[] | null>(r.can_record && r.credentials_count === 0 ? [blank(IT_SYSTEM)] : null);
  const [revealOpen, setRevealOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  return (
    <section className={`space-y-4 p-4 sm:p-5 ${card}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <KeyIcon className="shrink-0 text-accent-500" />
          <h2 className="font-semibold">{t("onboarding.creds.title")}</h2>
          <span className="text-xs text-muted">{r.credentials_count ? t("onboarding.creds.count", { count: r.credentials_count }) : t("onboarding.creds.none")}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {r.can_reveal && !editing && (
            <button type="button" onClick={() => setRevealOpen(true)} className={`${btn.secondary} ${btn.sm}`}>
              <EyeIcon width={14} height={14} />
              {t("onboarding.creds.reveal")}
            </button>
          )}
          {r.can_create_user && (
            <button type="button" onClick={() => setCreateOpen(true)} className={`${btn.secondary} ${btn.sm}`}>
              <UsersIcon width={14} height={14} />
              {t("onboarding.createUser.button")}
            </button>
          )}
        </div>
      </div>
      {r.created_user && (
        <p className={alert.info}>
          {t("onboarding.createUser.done", { name: r.created_user.name })}
          {canOpenUser && (
            <Link href={`/users/${r.created_user.id}/edit`} className="ml-2 cursor-pointer font-medium underline">
              {t("onboarding.createUser.open")}
            </Link>
          )}
        </p>
      )}
      {editing && <CredentialsEditor id={r.id} initial={editing} hasViewPassword={r.credentials_count > 0} onDone={() => setEditing(null)} />}
      {revealOpen && <RevealModal r={r} onClose={() => setRevealOpen(false)} onEdit={r.can_record ? (rows) => (setEditing(rows), setRevealOpen(false)) : undefined} />}
      {createOpen && <CreateUserModal id={r.id} onClose={() => setCreateOpen(false)} />}
    </section>
  );
}

function CredentialsEditor({ id, initial, hasViewPassword, onDone }: { id: number; initial: OnboardingCredential[]; hasViewPassword: boolean; onDone: () => void }) {
  const { t } = useI18n();
  const toast = useToast();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [rows, setRows] = useState<OnboardingCredential[]>(initial);
  const [view, setView] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  const set = (i: number, k: keyof OnboardingCredential, v: string) => {
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, [k]: v || null } : r)));
    setErrors((es) => omit(es, `rows.${i}.${k}`));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    rows.forEach((r, i) => !r.system?.trim() && (errs[`rows.${i}.system`] = t("onboarding.creds.requiredSystem")));
    if (!rows[0].username || !rows[0].password) errs["rows.0.system"] = t("onboarding.creds.requiredItSystem");
    if ((view || !hasViewPassword) && view.length < 4) errs.view_password = t("onboarding.creds.requiredView");
    setErrors(errs);
    if (Object.keys(errs).length) return;
    start(async () => {
      const res = await saveOnboardingCredentials(id, rows, view);
      if (res.errors) setErrors(res.errors as Record<string, string>);
      toast(res.ok ? "success" : "error", res.message ?? t("common.saveFailed"));
      if (res.ok) {
        onDone();
        router.refresh();
      }
    });
  };

  const err = (k: string) => errors[k] && <p className="mt-1 text-xs text-red-500">{errors[k]}</p>;
  const cls = (k: string) => `${input} ${errors[k] ? inputError : ""}`;

  return (
    <form onSubmit={submit} className="space-y-3">
      <p className="text-sm text-muted">{t("onboarding.creds.hint")}</p>
      <ol className="space-y-3">
        {rows.map((r, i) => (
          <li key={i} className="grid grid-cols-1 gap-3 rounded-xl bg-subtle p-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)_auto]">
            <div>
              <label className={label} htmlFor={`cs-${i}`}>{`${i + 1}. ${t("onboarding.creds.system")}`}</label>
              <input id={`cs-${i}`} value={r.system} readOnly={i === 0} onChange={(e) => set(i, "system", e.target.value)} maxLength={100} className={`${cls(`rows.${i}.system`)} ${i === 0 ? "cursor-not-allowed bg-subtle font-medium" : ""}`} />
              {err(`rows.${i}.system`)}
            </div>
            <div>
              <label className={label} htmlFor={`ch-${i}`}>{t("onboarding.creds.host")}</label>
              <input id={`ch-${i}`} value={r.host ?? ""} onChange={(e) => set(i, "host", e.target.value)} placeholder={t("onboarding.creds.hostHint")} maxLength={200} className={cls(`rows.${i}.host`)} />
            </div>
            <div>
              <label className={label} htmlFor={`cu-${i}`}>{t("onboarding.creds.username")}</label>
              <input id={`cu-${i}`} value={r.username ?? ""} onChange={(e) => set(i, "username", e.target.value)} maxLength={200} autoComplete="off" className={cls(`rows.${i}.username`)} />
            </div>
            <div>
              <label className={label} htmlFor={`cp-${i}`}>{t("onboarding.creds.password")}</label>
              <PasswordInput id={`cp-${i}`} value={r.password ?? ""} onChange={(e) => set(i, "password", e.target.value)} maxLength={200} autoComplete="new-password" className={cls(`rows.${i}.password`)} />
            </div>
            <div>
              <label className={label} htmlFor={`cn-${i}`}>{t("onboarding.creds.note")}</label>
              <input id={`cn-${i}`} value={r.note ?? ""} onChange={(e) => set(i, "note", e.target.value)} placeholder={t("onboarding.creds.noteHint")} maxLength={300} className={cls(`rows.${i}.note`)} />
            </div>
            <div className="flex items-end">
              {i > 0 && (
                <Tooltip label={t("onboarding.creds.removeRow", { n: i + 1 })}>
                  <button type="button" aria-label={t("onboarding.creds.removeRow", { n: i + 1 })} onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))} className={`${btn.secondary} ${btn.icon}`}>
                    <TrashIcon width={14} height={14} />
                  </button>
                </Tooltip>
              )}
            </div>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={rows.length >= MAX_ROWS} onClick={() => setRows((rs) => [...rs, blank()])} className={`${btn.secondary} ${btn.sm} disabled:cursor-not-allowed`}>
          <PlusIcon width={14} height={14} />
          {t("onboarding.creds.addRow")}
        </button>
        {rows.length >= MAX_ROWS && <span className="text-xs text-muted">{t("onboarding.creds.max", { max: MAX_ROWS })}</span>}
      </div>
      <div className="max-w-md">
        <label className={label} htmlFor="cview">{t("onboarding.creds.viewPassword")}</label>
        <div className="flex gap-2">
          <PasswordInput
            id="cview"
            value={view}
            onChange={(e) => (setView(e.target.value), setErrors((es) => omit(es, "view_password")))}
            maxLength={100}
            autoComplete="new-password"
            placeholder={hasViewPassword ? t("onboarding.creds.viewPasswordKeep") : undefined}
            wrapperClassName="flex-1"
            className={cls("view_password")}
          />
          <button type="button" onClick={() => (setView(randomCode()), setErrors((es) => omit(es, "view_password")))} className={`${btn.secondary} whitespace-nowrap`}>
            <SparklesIcon width={14} height={14} />
            {t("onboarding.creds.random")}
          </button>
        </div>
        {err("view_password") ?? <p className="mt-1 text-xs text-muted">{t("onboarding.creds.viewPasswordHint")}</p>}
        {view && <p className="mt-1 font-mono text-sm">{view}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={pending} aria-busy={pending} className={`${btn.primary} ${btn.sm} disabled:cursor-not-allowed`}>
          {pending ? <SpinnerIcon width={14} height={14} /> : <SaveIcon width={14} height={14} />}
          {t("onboarding.creds.save")}
        </button>
        {hasViewPassword && (
          <button type="button" onClick={onDone} disabled={pending} className={`${btn.secondary} ${btn.sm} disabled:cursor-not-allowed`}>
            {t("onboarding.creds.cancel")}
          </button>
        )}
      </div>
    </form>
  );
}

function RevealModal({ r, onClose, onEdit }: { r: Props; onClose: () => void; onEdit?: (rows: OnboardingCredential[]) => void }) {
  const { t } = useI18n();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<OnboardingReveal | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    start(async () => {
      const res = await revealOnboardingCredentials(r.id, password);
      if (res.ok && res.data) setData(res.data);
      else setError((res.errors as Record<string, string> | undefined)?.password ?? res.message ?? t("common.saveFailed"));
    });
  };

  const text = (d: OnboardingReveal) =>
    [
      t("onboarding.creds.letterDear", { name: firstName(d.employee_name) }),
      t("onboarding.creds.letterIntro"),
      "",
      ...d.rows.flatMap((c) => [
        c.host ? `${c.system} (${c.host})` : c.system,
        ...(c.username ? [`Username: ${c.username}`] : []),
        ...(c.password ? [`Password: ${c.password}${c.note ? ` (${c.note})` : ""}`] : c.note ? [`(${c.note})`] : []),
        "",
      ]),
      ...(d.it_staff ? [d.it_staff.name] : []),
      t("onboarding.creds.itDept"),
      t("onboarding.creds.company"),
    ].join("\n");

  const copy = async (d: OnboardingReveal) => {
    try {
      await navigator.clipboard.writeText(text(d));
      toast("success", t("onboarding.creds.copied"));
    } catch {
      toast("error", t("common.saveFailed"));
    }
  };

  return (
    <ModalShell id="onboarding-reveal" title={t("onboarding.creds.revealTitle", { name: r.employee_name })} subtitle={r.doc_no} onClose={onClose} busy={pending} size="lg">
      {!data ? (
        <form onSubmit={submit} className="space-y-3">
          <label className={label} htmlFor="reveal-pass">{t("onboarding.creds.revealPrompt")}</label>
          <PasswordInput id="reveal-pass" autoFocus value={password} onChange={(e) => (setPassword(e.target.value), setError(null))} maxLength={100} autoComplete="off" className={`${input} ${error ? inputError : ""}`} />
          {error && <p className="text-xs text-red-500">{error}</p>}
          <button type="submit" disabled={pending || !password} aria-busy={pending} className={`${btn.primary} ${btn.sm} disabled:cursor-not-allowed`}>
            {pending ? <SpinnerIcon width={14} height={14} /> : <EyeIcon width={14} height={14} />}
            {t("onboarding.creds.revealSubmit")}
          </button>
        </form>
      ) : (
        <div className="space-y-4">
          {/* แบบจดหมายตามตัวอย่างไฟล์ Word "เพิ่ม User" */}
          <div className="space-y-3 rounded-xl bg-subtle p-4 text-sm leading-relaxed">
            <p>{t("onboarding.creds.letterDear", { name: firstName(data.employee_name) })}</p>
            <p className="indent-8">{t("onboarding.creds.letterIntro")}</p>
            <ul className="space-y-3">
              {data.rows.map((c, i) => (
                <li key={i} className="pl-8">
                  <div className="font-semibold">{c.host ? `${c.system} (${c.host})` : c.system}</div>
                  {c.username && (
                    <div>
                      Username: <span className="font-mono select-all">{c.username}</span>
                    </div>
                  )}
                  {c.password && (
                    <div>
                      Password: <span className="font-mono select-all">{c.password}</span>
                      {c.note && <span className="text-muted">{` (${c.note})`}</span>}
                    </div>
                  )}
                  {!c.password && c.note && <div className="text-muted">{`(${c.note})`}</div>}
                </li>
              ))}
            </ul>
            <div className="pt-2">
              {data.it_staff && <div className="font-medium">{data.it_staff.name}</div>}
              <div>{t("onboarding.creds.itDept")}</div>
              <div className="text-muted">{t("onboarding.creds.company")}</div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => copy(data)} className={`${btn.primary} ${btn.sm}`}>
              <CopyIcon width={14} height={14} />
              {t("onboarding.creds.copy")}
            </button>
            {onEdit && (
              <button type="button" onClick={() => onEdit(data.rows)} className={`${btn.secondary} ${btn.sm}`}>
                <PencilIcon width={14} height={14} />
                {t("onboarding.creds.edit")}
              </button>
            )}
          </div>
        </div>
      )}
    </ModalShell>
  );
}

function CreateUserModal({ id, onClose }: { id: number; onClose: () => void }) {
  const { t } = useI18n();
  const toast = useToast();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [email, setEmail] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = (e: FormEvent) => {
    e.preventDefault();
    start(async () => {
      const res = await createOnboardingUser(id, email.trim());
      if (res.errors) setErrors(res.errors as Record<string, string>);
      toast(res.ok ? "success" : "error", res.ok ? (res.message ?? "") : (Object.values(res.errors ?? {})[0] ?? res.message ?? t("common.saveFailed")));
      if (res.ok) {
        onClose();
        router.refresh();
      }
    });
  };

  return (
    <ModalShell id="onboarding-create-user" title={t("onboarding.createUser.title")} onClose={onClose} busy={pending}>
      <form onSubmit={submit} className="space-y-3">
        <p className="text-sm text-muted">{t("onboarding.createUser.hint")}</p>
        <div>
          <label className={label} htmlFor="cu-email">{t("onboarding.createUser.email")}</label>
          <input id="cu-email" type="email" autoFocus required value={email} onChange={(e) => (setEmail(e.target.value), setErrors({}))} maxLength={255} className={`${input} ${errors.email ? inputError : ""}`} />
          {errors.email && <p className="mt-1 text-xs text-red-500">{errors.email}</p>}
          {Object.entries(errors)
            .filter(([k]) => k !== "email")
            .map(([k, v]) => (
              <p key={k} className="mt-1 text-xs text-red-500">{v}</p>
            ))}
        </div>
        <button type="submit" disabled={pending || !email.trim()} aria-busy={pending} className={`${btn.primary} ${btn.sm} disabled:cursor-not-allowed`}>
          {pending ? <SpinnerIcon width={14} height={14} /> : <UsersIcon width={14} height={14} />}
          {t("onboarding.createUser.submit")}
        </button>
      </form>
    </ModalShell>
  );
}
