"use client";

import { useRef, useState, useTransition } from "react";
import { deleteHolidayAnnouncement, readHolidayAnnouncement, saveHolidaysBulk, uploadHolidayAnnouncement, type AnnouncementRead } from "@/app/actions/calendar";
import { DateInput } from "@/components/date-input";
import { useConfirm } from "@/components/dialog-provider";
import { DocumentLink } from "@/components/document-viewer";
import { AlertIcon, FileTextIcon, ImageIcon, PlusIcon, SaveIcon, SearchIcon, SpinnerIcon, TrashIcon, UploadIcon } from "@/components/icons";
import { ModalShell } from "@/components/modal-shell";
import { useToast } from "@/components/toast";
import { Tooltip } from "@/components/tooltip";
import { alert, btn, card, input, inputError } from "@/components/ui";
import { useI18n } from "@/i18n/client";
import type { HolidayAnnouncement } from "@/lib/types";

const fileUrl = (id: number) => `/files/holidays/announcements/${id}`;
const isImage = (mime: string) => mime.startsWith("image/");

/**
 * ประกาศวันหยุด (รูป / PDF) ของชุด + ปีที่เปิดอยู่ — ทุกคนกดดูได้ (เปิดใน modal)
 * ผู้จัดการ: อัปโหลดประกาศ → ระบบอ่านวันหยุดจากไฟล์ (PDF / OCR รูป) → ตรวจ/แก้ → สร้างวันหยุดทีเดียว · อ่านซ้ำ / ลบไฟล์
 */
export function HolidayAnnouncements({ announcements, calendarId, year, canManage }: { announcements: HolidayAnnouncement[]; calendarId: number | null; year: number; canManage: boolean }) {
  const { t, fmt } = useI18n();
  const confirm = useConfirm();
  const toast = useToast();
  const [dialog, setDialog] = useState<{ read?: Extract<AnnouncementRead, { ok: true }> } | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [, start] = useTransition();

  if (!announcements.length && !canManage) return null;

  const readAgain = (a: HolidayAnnouncement) => {
    setBusyId(a.id);
    start(async () => {
      const res = await readHolidayAnnouncement(a.id);
      setBusyId(null);
      if (res.ok) setDialog({ read: res });
      else toast("error", res.message);
    });
  };
  const remove = async (a: HolidayAnnouncement) => {
    if (!(await confirm(t("holidays.announcements.confirmDelete", { name: a.name })))) return;
    setBusyId(a.id);
    start(async () => {
      const res = await deleteHolidayAnnouncement(a.id);
      setBusyId(null);
      if (!res.ok) toast("error", res.message ?? t("common.saveFailed"));
    });
  };

  return (
    <section className={`space-y-3 p-4 ${card}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{t("holidays.announcements.title")}</h3>
        {canManage && (
          <button type="button" onClick={() => setDialog({})} className={`${btn.secondary} ${btn.sm}`}>
            <UploadIcon width={14} height={14} />
            {t("holidays.announcements.upload")}
          </button>
        )}
      </div>
      {announcements.length === 0 ? (
        <p className="text-sm text-muted">{t("holidays.announcements.none")}</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {announcements.map((a) => (
            <li key={a.id} className="flex items-center gap-1 rounded-xl bg-subtle py-1 pl-3 pr-1 text-sm">
              <DocumentLink href={fileUrl(a.id)} name={a.name} kind={isImage(a.mime) ? "image" : "file"} className="flex cursor-pointer items-center gap-1.5 font-medium text-accent-700 hover:underline dark:text-accent-300">
                {isImage(a.mime) ? <ImageIcon width={14} height={14} /> : <FileTextIcon width={14} height={14} />}
                {a.name}
              </DocumentLink>
              {a.created_at && <span className="text-xs text-muted">· {fmt.date(a.created_at)}</span>}
              {canManage && (
                <>
                  <Tooltip label={t("holidays.announcements.readAgain")}>
                    <button type="button" onClick={() => readAgain(a)} disabled={busyId === a.id} aria-label={t("holidays.announcements.readAgain")} className={`${btn.secondary} ${btn.icon} ml-1`}>
                      {busyId === a.id ? <SpinnerIcon width={14} height={14} /> : <SearchIcon width={14} height={14} />}
                    </button>
                  </Tooltip>
                  <Tooltip label={t("holidays.announcements.delete")}>
                    <button type="button" onClick={() => remove(a)} disabled={busyId === a.id} aria-label={t("holidays.announcements.delete")} className={`${btn.danger} ${btn.icon}`}>
                      <TrashIcon width={14} height={14} />
                    </button>
                  </Tooltip>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {dialog && <AnnouncementDialog calendarId={calendarId} year={year} initial={dialog.read} onClose={() => setDialog(null)} />}
    </section>
  );
}

type Row = { key: number; on: boolean; date: string; name: string };
let rowKey = 0;
const toRows = (items: { date: string; name: string }[]): Row[] => items.map((i) => ({ key: ++rowKey, on: true, date: i.date, name: i.name }));

/** อัปโหลด + อ่าน (หรือเปิดผลอ่านของไฟล์เดิม) → ตรวจ/แก้รายการ → สร้างวันหยุด */
function AnnouncementDialog({ calendarId, year, initial, onClose }: { calendarId: number | null; year: number; initial?: Extract<AnnouncementRead, { ok: true }>; onClose: () => void }) {
  const { t, fmt } = useI18n();
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [read, setRead] = useState(initial ?? null);
  const [rows, setRows] = useState<Row[]>(initial ? toRows(initial.items) : []);
  const [error, setError] = useState("");
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const chosen = rows.filter((r) => r.on);

  const upload = () => {
    const file = fileRef.current?.files?.[0];
    if (!file) return setError(t("holidays.announcements.fileRequired"));
    setError("");
    start(async () => {
      const form = new FormData();
      form.set("file", file);
      form.set("year", String(year));
      if (calendarId) form.set("calendar_id", String(calendarId));
      const res = await uploadHolidayAnnouncement(form);
      if (!res.ok) return setError(res.message);
      setRead(res);
      setRows(toRows(res.items));
    });
  };
  const create = () => {
    const missing = chosen.find((r) => !r.date || !r.name.trim());
    if (missing) return setError(t("holidays.nameRequired"));
    setError("");
    start(async () => {
      const res = await saveHolidaysBulk(calendarId, chosen.map((r) => ({ date: r.date, name: r.name })));
      if (!res.ok) {
        setRowErrors((res.errors ?? {}) as Record<string, string>);
        return setError(res.message ?? t("common.saveFailed"));
      }
      toast("success", t("holidays.announcements.created", { created: fmt.number(res.created ?? 0), updated: fmt.number(res.updated ?? 0) }));
      onClose();
    });
  };
  const set = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  return (
    <ModalShell id="holiday-announcement" title={t("holidays.announcements.uploadTitle")} subtitle={t("holidays.announcements.uploadHint")} onClose={onClose} busy={pending} size="wide">
      <div className="space-y-4 overflow-y-auto px-5 py-4">
        {!read ? (
          <div className="space-y-2">
            <label htmlFor="holiday-announcement-file" className="block text-sm font-medium">
              {t("holidays.announcements.file")}
            </label>
            <input
              ref={fileRef}
              id="holiday-announcement-file"
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
              onChange={() => setError("")}
              className={`${input} ${error ? inputError : ""} file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-accent-100 file:px-3 file:py-1 file:text-sm file:font-medium file:text-accent-800 hover:file:bg-accent-200 dark:file:bg-accent-400/15 dark:file:text-accent-200`}
            />
            {error && <p className="text-xs text-red-500">{error}</p>}
          </div>
        ) : (
          <>
            <p className="text-sm text-muted">{t("holidays.announcements.reviewHint")}</p>
            {!read.textFound ? (
              <p className={alert.warning}>{t("holidays.announcements.notRead")}</p>
            ) : (
              !read.items.length && <p className={alert.warning}>{t("holidays.announcements.noneFound")}</p>
            )}
            <ul className="space-y-2">
              {rows.map((r, i) => (
                <li key={r.key} className="flex flex-wrap items-start gap-2 sm:flex-nowrap">
                  <label className="flex cursor-pointer items-center pt-2.5">
                    <input type="checkbox" checked={r.on} onChange={(e) => set(r.key, { on: e.target.checked })} className="h-4 w-4 cursor-pointer accent-[var(--accent-500)]" aria-label={r.name || r.date} />
                  </label>
                  <div className="w-44 shrink-0">
                    <DateInput value={r.date} onChange={(v) => set(r.key, { date: v })} className={`${input} ${rowErrors[`items.${i}.date`] ? inputError : ""}`} aria-label={t("holidays.date")} />
                  </div>
                  <input
                    value={r.name}
                    maxLength={255}
                    onChange={(e) => set(r.key, { name: e.target.value })}
                    aria-label={t("holidays.name")}
                    className={`${input} min-w-0 flex-1 ${r.on && !r.name.trim() && error ? inputError : ""}`}
                  />
                  <Tooltip label={t("common.delete")}>
                    <button type="button" onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))} aria-label={t("common.delete")} className={`${btn.secondary} ${btn.icon} mt-1`}>
                      <TrashIcon width={14} height={14} />
                    </button>
                  </Tooltip>
                </li>
              ))}
            </ul>
            <button type="button" onClick={() => setRows((rs) => [...rs, { key: ++rowKey, on: true, date: `${year}-01-01`, name: "" }])} className={`${btn.secondary} ${btn.sm}`}>
              <PlusIcon width={14} height={14} />
              {t("holidays.announcements.addRow")}
            </button>
            {error && (
              <p role="alert" className={alert.error}>
                <AlertIcon className="shrink-0" />
                {error}
              </p>
            )}
          </>
        )}
      </div>
      <div className="flex justify-end gap-2 border-t border-line px-5 py-3">
        <button type="button" onClick={onClose} disabled={pending} className={`${btn.secondary} disabled:cursor-not-allowed`}>
          {t("common.cancel")}
        </button>
        {!read ? (
          <button type="button" onClick={upload} disabled={pending} aria-busy={pending} className={`${btn.primary} disabled:cursor-not-allowed disabled:opacity-60`}>
            {pending ? <SpinnerIcon /> : <UploadIcon />}
            {pending ? t("holidays.announcements.reading") : t("holidays.announcements.read")}
          </button>
        ) : (
          <button type="button" onClick={create} disabled={pending || chosen.length === 0} aria-busy={pending} className={`${btn.primary} disabled:cursor-not-allowed disabled:opacity-60`}>
            {pending ? <SpinnerIcon /> : <SaveIcon />}
            {t("holidays.announcements.create", { n: fmt.number(chosen.length) })}
          </button>
        )}
      </div>
    </ModalShell>
  );
}
