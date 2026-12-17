"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { saveOnboarding, type OnboardingInput } from "@/app/actions/onboarding";
import { AppSelect } from "@/components/app-select";
import { DateInput } from "@/components/date-input";
import { PlusIcon, SaveIcon, SpinnerIcon, TrashIcon } from "@/components/icons";
import { ResultToast } from "@/components/toast";
import { Tooltip } from "@/components/tooltip";
import { btn, card, input, inputError } from "@/components/ui";
import { useI18n } from "@/i18n/client";
import { ONBOARDING_ACCESS_KEYS, type OnboardingAccessKey, type OnboardingItem, type OnboardingRequest } from "@/lib/types";

/** โปรแกรมสำเร็จรูปที่บังคับ (ช่องแรก) */
const IT_SYSTEM = "IT-System";

/** จำนวนบรรทัดสูงสุดของตารางข้อ 3 (ตรงกับ MAX_ITEMS ของ API) */
const MAX_ITEMS = 20;
const PROGRAM_SLOTS = 3;

/** แถวในฟอร์ม — ตัวเลขเก็บเป็นข้อความระหว่างพิมพ์ */
interface ItemRow {
  key: number;
  name: string;
  asset_no: string;
  quantity: string;
  cost: string;
  usage: "" | "shared" | "position";
  note: "" | "add" | "existing";
}

let seq = 0;
const rowOf = (i?: OnboardingItem): ItemRow => ({
  key: ++seq,
  name: i?.name ?? "",
  asset_no: i?.asset_no ?? "",
  quantity: i?.quantity != null ? String(i.quantity) : "",
  cost: i?.cost != null ? String(i.cost) : "",
  usage: i?.usage ?? "",
  note: i?.note ?? "",
});

const blankChecks = () => Object.fromEntries(ONBOARDING_ACCESS_KEYS.map((k) => [k, false])) as Record<OnboardingAccessKey, boolean>;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={`space-y-4 p-4 sm:p-6 ${card}`}>
      <h2 className="font-semibold">{title}</h2>
      {children}
    </section>
  );
}

/**
 * ฟอร์มใบคำขออุปกรณ์สำนักงานและสิทธิ์การเข้าถึงข้อมูลในระบบ (FM-HRM-03) — ช่องตามแบบฟอร์มกระดาษ
 * ข้อ 3 อุปกรณ์สำนักงาน = กด "เพิ่มบรรทัด" แล้วกรอกทีละแถว (เอกสารพิมพ์ยังเป็นตาราง 9 แถวตามต้นฉบับ)
 */
export function OnboardingForm({
  request,
  branches,
  units,
}: {
  request: OnboardingRequest | null;
  branches: { id: number; name: string }[];
  /** ตัวเลือกช่อง แผนก / ฝ่าย จากข้อมูลหลัก (orgUnitOptions) */
  units: { value: string; label: string }[];
}) {
  const { t } = useI18n();
  const router = useRouter();
  const [f, setF] = useState({
    employee_name: request?.employee_name ?? "",
    employee_name_en: request?.employee_name_en ?? "",
    position: request?.position ?? "",
    department: request?.department ?? "",
    branch_id: request?.branch ? String(request.branch.id) : "",
    phone: request?.phone ?? "",
    work_start_date: request?.work_start_date ?? "",
    it_signed_on: request?.it_signed_on ?? "",
    dept_signed_on: request?.dept_signed_on ?? "",
    hr_signed_on: request?.hr_signed_on ?? "",
    receiver_signed_on: request?.receiver_signed_on ?? "",
  });
  const [checks, setChecks] = useState<Record<OnboardingAccessKey, boolean>>(request?.access.checks ?? blankChecks());
  const [other, setOther] = useState({ on: Boolean(request?.access.other), text: request?.access.other ?? "" });
  const [programs, setPrograms] = useState(
    // ช่องแรก = IT-System บังคับ (ผู้ใช้ทุกคนต้องใช้งานโปรแกรมนี้ — API บังคับซ้ำ)
    Array.from({ length: PROGRAM_SLOTS }, (_, i) => (i === 0 ? { on: true, text: IT_SYSTEM } : { on: Boolean(request?.access.programs[i]), text: request?.access.programs[i] ?? "" })),
  );
  const [items, setItems] = useState<ItemRow[]>(() => (request?.items.length ? request.items.map(rowOf) : [rowOf()]));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [result, setResult] = useState<{ ok?: boolean; message?: string }>({});
  const [pending, start] = useTransition();

  const clear = (k: string) => setErrors((x) => (x[k] ? { ...x, [k]: "" } : x));
  const err = (k: string) => (errors[k] ? <p className="mt-1 text-xs font-medium text-red-500">{errors[k]}</p> : null);
  const set = (k: keyof typeof f, v: string) => (setF((x) => ({ ...x, [k]: v })), clear(k));
  const setItem = (i: number, patch: Partial<ItemRow>) => {
    setItems((x) => x.map((r, j) => (j === i ? { ...r, ...patch } : r)));
    for (const k of Object.keys(patch)) clear(`items.${i}.${k}`);
  };
  const removeItem = (i: number) => {
    setItems((x) => x.filter((_, j) => j !== i));
    // ลำดับแถวเลื่อน → ล้าง error ของตารางทั้งหมด
    setErrors((x) => Object.fromEntries(Object.entries(x).filter(([k]) => !k.startsWith("items."))));
  };

  const save = () => {
    const e: Record<string, string> = {};
    if (!f.employee_name.trim()) e.employee_name = t("onboarding.validate.employee");
    // ข้อ 3 ไม่บังคับกรอก — แถวที่ว่างทุกช่อง = ไม่ส่ง
    const filled = items.map((r, i) => ({ r, i })).filter(({ r }) => r.name.trim() || r.asset_no.trim() || r.quantity.trim() || r.cost.trim() || r.usage || r.note);
    if (Object.keys(e).length) return setErrors(e);
    const payload: OnboardingInput = {
      employee_name: f.employee_name.trim(),
      employee_name_en: f.employee_name_en.trim() || null,
      position: f.position.trim() || null,
      department: f.department.trim() || null,
      branch_id: f.branch_id ? Number(f.branch_id) : null,
      phone: f.phone.trim() || null,
      work_start_date: f.work_start_date || null,
      access: {
        checks,
        other: other.on ? other.text.trim() || null : null,
        programs: programs.map((p) => (p.on ? p.text.trim() || null : null)),
      },
      items: filled.map(({ r }) => ({
        name: r.name.trim() || null,
        asset_no: r.asset_no.trim() || null,
        quantity: r.quantity.trim() ? Number(r.quantity) : null,
        cost: r.cost.trim() ? Number(r.cost.replace(/,/g, "")) : null,
        usage: r.usage || null,
        note: r.note || null,
      })),
      it_signed_on: f.it_signed_on || null,
      dept_signed_on: f.dept_signed_on || null,
      hr_signed_on: f.hr_signed_on || null,
      receiver_signed_on: f.receiver_signed_on || null,
    };
    // index ของ error จาก API = ลำดับในแถวที่ส่ง → แปลงกลับเป็นแถวในฟอร์ม
    const sentIndex = filled.map(({ i }) => i);
    start(async () => {
      const res = await saveOnboarding(request?.id ?? null, payload);
      if (res.ok && res.id) {
        router.push(`/onboarding/${res.id}?saved=1`);
        return;
      }
      setErrors(
        Object.fromEntries(
          Object.entries(res.errors ?? {}).map(([k, v]) => [k.replace(/^items\.(\d+)\./, (_, n: string) => `items.${sentIndex[Number(n)] ?? n}.`), v ?? ""]),
        ),
      );
      setResult({ ok: false, message: res.message });
    });
  };

  const text = (k: keyof typeof f, label: string, opts: { required?: boolean; max?: number; type?: string } = {}) => (
    <div>
      <label htmlFor={`onb-${k}`} className="mb-1 block text-sm font-medium">
        {label}
        {opts.required && <span className="text-red-500"> *</span>}
      </label>
      <input id={`onb-${k}`} type={opts.type ?? "text"} maxLength={opts.max ?? 150} value={f[k]} onChange={(e) => set(k, e.target.value)} className={`${input} ${errors[k] ? inputError : ""}`} />
      {err(k)}
    </div>
  );
  const date = (k: keyof typeof f, label: string) => (
    <div>
      <label htmlFor={`onb-${k}`} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      <DateInput id={`onb-${k}`} value={f[k]} onChange={(v) => set(k, v)} className={`${input} ${errors[k] ? inputError : ""}`} />
      {err(k)}
    </div>
  );
  const check = (on: boolean, onToggle: (v: boolean) => void, label: string, id: string, locked = false) => (
    <label htmlFor={id} className={`inline-flex items-center gap-2 text-sm ${locked ? "cursor-not-allowed" : "cursor-pointer"}`}>
      <input id={id} type="checkbox" checked={on} disabled={locked} onChange={(e) => onToggle(e.target.checked)} className="h-4 w-4 cursor-pointer accent-accent-500 disabled:cursor-not-allowed" />
      {label}
    </label>
  );
  const cell = "mb-1 block text-xs font-medium text-muted md:sr-only";

  return (
    <div className="space-y-5">
      {result.message && <ResultToast result={result} />}
      <fieldset disabled={pending} className="space-y-5 disabled:opacity-60">
        <Section title={t("onboarding.section.employee")}>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {text("employee_name", t("onboarding.field.employee"), { required: true, max: 200 })}
            {text("employee_name_en", t("onboarding.field.employeeEn"), { max: 200 })}
            {text("position", t("onboarding.field.position"))}
            <div>
              <label htmlFor="onb-department" className="mb-1 block text-sm font-medium">
                {t("onboarding.field.department")}
              </label>
              <AppSelect
                id="onb-department"
                value={f.department}
                onValueChange={(v) => set("department", v)}
                options={[{ value: "", label: t("onboarding.field.branchNone") }, ...units]}
                className={`${input} ${errors.department ? inputError : ""}`}
              />
              {err("department")}
            </div>
            <div>
              <label htmlFor="onb-branch_id" className="mb-1 block text-sm font-medium">
                {t("onboarding.field.branch")}
              </label>
              <AppSelect id="onb-branch_id" value={f.branch_id} onValueChange={(v) => set("branch_id", v)} className={`${input} ${errors.branch_id ? inputError : ""}`}>
                <option value="">{t("onboarding.field.branchNone")}</option>
                {branches.map((b) => (
                  <option key={b.id} value={String(b.id)}>
                    {b.name}
                  </option>
                ))}
              </AppSelect>
              {err("branch_id")}
            </div>
            {text("phone", t("onboarding.field.phone"), { max: 50, type: "tel" })}
            {date("work_start_date", t("onboarding.field.startDate"))}
          </div>
        </Section>

        <Section title={t("onboarding.section.access")}>
          <div className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
            {ONBOARDING_ACCESS_KEYS.map((k) => (
              <div key={k}>{check(checks[k], (v) => setChecks((x) => ({ ...x, [k]: v })), t(`onboarding.access.${k}`), `onb-access-${k}`)}</div>
            ))}
          </div>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <div className="flex flex-wrap items-center gap-3">
              {check(other.on, (v) => (setOther((x) => ({ ...x, on: v })), clear("access.other")), t("onboarding.access.other"), "onb-access-other")}
              <div className="min-w-48 flex-1">
                <input
                  aria-label={t("onboarding.access.other")}
                  maxLength={200}
                  disabled={!other.on}
                  value={other.text}
                  placeholder={t("onboarding.field.otherHint")}
                  onChange={(e) => (setOther((x) => ({ ...x, text: e.target.value })), clear("access.other"))}
                  className={`${input} disabled:cursor-not-allowed disabled:opacity-50 ${errors["access.other"] ? inputError : ""}`}
                />
                {err("access.other")}
              </div>
            </div>
            <div className="space-y-2">
              {programs.map((p, i) => (
                <div key={i} className="flex flex-wrap items-center gap-3">
                  {check(p.on, (v) => (setPrograms((x) => x.map((q, j) => (j === i ? { ...q, on: v } : q))), clear(`access.programs.${i}`)), t("onboarding.access.program"), `onb-program-${i}`, i === 0)}
                  <div className="min-w-48 flex-1">
                    <input
                      aria-label={`${t("onboarding.access.program")} ${i + 1}`}
                      maxLength={100}
                      disabled={!p.on}
                      readOnly={i === 0}
                      value={p.text}
                      placeholder={t("onboarding.field.programHint")}
                      onChange={(e) => (setPrograms((x) => x.map((q, j) => (j === i ? { ...q, text: e.target.value } : q))), clear(`access.programs.${i}`))}
                      className={`${input} disabled:cursor-not-allowed disabled:opacity-50 ${i === 0 ? "cursor-not-allowed bg-subtle font-medium" : ""} ${errors[`access.programs.${i}`] ? inputError : ""}`}
                    />
                    {err(`access.programs.${i}`)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Section>

        <Section title={t("onboarding.section.items")}>
          {/* หัวตาราง (จอใหญ่) — จอเล็กแต่ละช่องมีชื่อกำกับเอง */}
          <div className="hidden gap-2 px-1 text-xs font-semibold text-muted md:grid md:grid-cols-[2.5rem_minmax(0,2fr)_minmax(0,1.2fr)_5.5rem_7.5rem_9.5rem_8rem_2rem]">
            <span>{t("onboarding.items.no")}</span>
            <span>{t("onboarding.items.name")}</span>
            <span>{t("onboarding.items.assetNo")}</span>
            <span>{t("onboarding.items.quantity")}</span>
            <span>{t("onboarding.items.cost")}</span>
            <span>{t("onboarding.items.usage")}</span>
            <span>{t("onboarding.items.note")}</span>
            <span />
          </div>
          {items.length === 0 && <p className="rounded-xl bg-subtle p-4 text-center text-sm text-muted">{t("onboarding.items.empty")}</p>}
          <ol className="space-y-3 md:space-y-2">
            {items.map((r, i) => (
              <li
                key={r.key}
                className="grid grid-cols-2 gap-2 rounded-xl bg-subtle/60 p-3 md:grid-cols-[2.5rem_minmax(0,2fr)_minmax(0,1.2fr)_5.5rem_7.5rem_9.5rem_8rem_2rem] md:items-start md:bg-transparent md:p-0"
              >
                <span className="col-span-2 text-sm font-semibold text-muted md:col-span-1 md:pt-2 md:text-center">{i + 1}.</span>
                <div className="col-span-2 md:col-span-1">
                  <label htmlFor={`onb-item-${r.key}-name`} className={cell}>
                    {t("onboarding.items.name")}
                  </label>
                  <input id={`onb-item-${r.key}-name`} maxLength={200} value={r.name} onChange={(e) => setItem(i, { name: e.target.value })} className={`${input} ${errors[`items.${i}.name`] ? inputError : ""}`} />
                  {err(`items.${i}.name`)}
                </div>
                <div className="col-span-2 md:col-span-1">
                  <label htmlFor={`onb-item-${r.key}-asset_no`} className={cell}>
                    {t("onboarding.items.assetNo")}
                  </label>
                  <input id={`onb-item-${r.key}-asset_no`} maxLength={100} value={r.asset_no} onChange={(e) => setItem(i, { asset_no: e.target.value })} className={`${input} ${errors[`items.${i}.asset_no`] ? inputError : ""}`} />
                  {err(`items.${i}.asset_no`)}
                </div>
                <div>
                  <label htmlFor={`onb-item-${r.key}-quantity`} className={cell}>
                    {t("onboarding.items.quantity")}
                  </label>
                  <input id={`onb-item-${r.key}-quantity`} type="number" inputMode="numeric" min={1} max={9999} step={1} value={r.quantity} onChange={(e) => setItem(i, { quantity: e.target.value })} className={`${input} ${errors[`items.${i}.quantity`] ? inputError : ""}`} />
                  {err(`items.${i}.quantity`)}
                </div>
                <div>
                  <label htmlFor={`onb-item-${r.key}-cost`} className={cell}>
                    {t("onboarding.items.cost")}
                  </label>
                  <input id={`onb-item-${r.key}-cost`} type="number" inputMode="decimal" min={0} step="0.01" value={r.cost} onChange={(e) => setItem(i, { cost: e.target.value })} className={`${input} ${errors[`items.${i}.cost`] ? inputError : ""}`} />
                  {err(`items.${i}.cost`)}
                </div>
                <div>
                  <label htmlFor={`onb-item-${r.key}-usage`} className={cell}>
                    {t("onboarding.items.usage")}
                  </label>
                  <AppSelect id={`onb-item-${r.key}-usage`} value={r.usage} onValueChange={(v) => setItem(i, { usage: v as ItemRow["usage"] })} className={`${input} ${errors[`items.${i}.usage`] ? inputError : ""}`}>
                    <option value="">{t("onboarding.items.unset")}</option>
                    <option value="shared">{t("onboarding.items.shared")}</option>
                    <option value="position">{t("onboarding.items.position")}</option>
                  </AppSelect>
                  {err(`items.${i}.usage`)}
                </div>
                <div>
                  <label htmlFor={`onb-item-${r.key}-note`} className={cell}>
                    {t("onboarding.items.note")}
                  </label>
                  <AppSelect id={`onb-item-${r.key}-note`} value={r.note} onValueChange={(v) => setItem(i, { note: v as ItemRow["note"] })} className={`${input} ${errors[`items.${i}.note`] ? inputError : ""}`}>
                    <option value="">{t("onboarding.items.unset")}</option>
                    <option value="add">{t("onboarding.items.add")}</option>
                    <option value="existing">{t("onboarding.items.existing")}</option>
                  </AppSelect>
                  {err(`items.${i}.note`)}
                </div>
                <div className="col-span-2 flex justify-end md:col-span-1 md:pt-1">
                  <Tooltip label={t("onboarding.items.removeRow", { n: i + 1 })}>
                    <button type="button" onClick={() => removeItem(i)} aria-label={t("onboarding.items.removeRow", { n: i + 1 })} className={`${btn.danger} ${btn.icon}`}>
                      <TrashIcon width={14} height={14} />
                    </button>
                  </Tooltip>
                </div>
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => setItems((x) => [...x, rowOf()])} disabled={items.length >= MAX_ITEMS} className={`${btn.secondary} ${btn.sm} disabled:cursor-not-allowed disabled:opacity-50`}>
              <PlusIcon width={14} height={14} />
              {t("onboarding.items.addRow")}
            </button>
            <span className="text-xs text-muted">{t("onboarding.items.max", { max: MAX_ITEMS })}</span>
          </div>
          {err("items")}
        </Section>

        <Section title={t("onboarding.section.signs")}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {date("it_signed_on", t("onboarding.signs.it"))}
            {date("dept_signed_on", t("onboarding.signs.dept"))}
            {date("hr_signed_on", t("onboarding.signs.hr"))}
            {date("receiver_signed_on", t("onboarding.signs.receiver"))}
          </div>
        </Section>

        <div className="flex justify-end gap-2">
          <Link href={request ? `/onboarding/${request.id}` : "/onboarding"} className={btn.secondary}>
            {t("common.cancel")}
          </Link>
          <button type="button" onClick={save} aria-busy={pending} className={btn.primary}>
            {pending ? <SpinnerIcon /> : <SaveIcon />}
            {t("common.save")}
          </button>
        </div>
      </fieldset>
    </div>
  );
}
