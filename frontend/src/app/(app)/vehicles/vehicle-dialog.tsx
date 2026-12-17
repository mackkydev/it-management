"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { assignVehicle, cancelVehicleBooking, deleteVehicleBooking, returnVehicle, saveMileage } from "@/app/actions/vehicles";
import { AppSelect } from "@/components/app-select";
import { useAlert, useConfirm } from "@/components/dialog-provider";
import { CarIcon, CheckCircleIcon, GaugeIcon, PencilIcon, SaveIcon, SpinnerIcon, TrashIcon, XIcon } from "@/components/icons";
import { btn, card, input, inputError, tone as toneCls } from "@/components/ui";
import { useI18n } from "@/i18n/client";
import type { Tone } from "@/lib/booking";
import type { Vehicle, VehicleBooking } from "@/lib/types";
import { periodText } from "./vehicle-utils";

/**
 * รายละเอียดการจองรถ (กล่องลอย) — แก้ไข / ยกเลิก / ลบ (เจ้าของหรือผู้จัดคิว), คืนรถ = กรอกเลขไมล์สิ้นสุด (บังคับ) / ผู้จัดคิวแก้เลขไมล์หลังคืน,
 * เลือกรถ (ผู้จัดคิวรถ — ส่ง vehicles มาเมื่อมีสิทธิ์)
 */
export function VehicleDialog({
  booking: initial,
  tone,
  vehicles = [],
  onClose,
  onChanged,
}: {
  booking: VehicleBooking;
  tone: Tone;
  vehicles?: Vehicle[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const { t, fmt } = useI18n();
  const confirm = useConfirm();
  const showAlert = useAlert();
  const [b, setB] = useState(initial);
  const [pending, start] = useTransition();
  // เลขไมล์เริ่มต้น = เลขไมล์ล่าสุดของคัน (ยังไม่บันทึก) / ค่าที่บันทึกไว้ (บันทึกแล้ว) — อ่านอย่างเดียว
  const startOf = (x: VehicleBooking) => (x.returned_at === null ? (x.vehicle?.mileage ?? x.start_mileage) : x.start_mileage);
  const [mileage, setMileage] = useState({ start: startOf(b)?.toString() ?? "", end: b.end_mileage?.toString() ?? "" });
  const [mileageError, setMileageError] = useState("");
  const [vehicleId, setVehicleId] = useState(b.vehicle ? String(b.vehicle.id) : "");
  const [assignError, setAssignError] = useState("");
  // ผู้จัดคิวยกเลิกการจองของคนอื่น = ต้องมีเหตุผล (null = ยังไม่เปิดช่องเหตุผล)
  const [cancelReason, setCancelReason] = useState<string | null>(null);
  const [cancelError, setCancelError] = useState("");
  const period = periodText(b, fmt.date);

  const act = async (kind: "cancel" | "delete") => {
    if (kind === "cancel" && b.cancel_needs_reason) {
      if (cancelReason === null) return setCancelReason("");
      if (!cancelReason.trim()) return setCancelError(t("vehicle.approval.cancelReasonRequired"));
    }
    if (!(await confirm(t(kind === "cancel" ? (b.cancel_needs_reason ? "vehicle.approval.confirmCancel" : "vehicle.booking.confirmCancel") : "vehicle.booking.confirmDelete", { period })))) return;
    start(async () => {
      const res = kind === "cancel" ? await cancelVehicleBooking(b.id, cancelReason ?? "") : await deleteVehicleBooking(b.id);
      if (!res.ok) {
        if (kind === "cancel" && b.cancel_needs_reason && res.errors && "reason" in res.errors && res.errors.reason) return setCancelError(res.errors.reason);
        return void (await showAlert(res.message ?? t("common.saveFailed")));
      }
      onChanged();
      onClose();
    });
  };
  // คืนรถ (ยังไม่คืน — เลขไมล์สิ้นสุดบังคับ) / ผู้จัดคิวแก้เลขไมล์หลังคืนแล้ว
  const recordMileage = async () => {
    if (!mileage.end) return setMileageError(t("vehicle.mileage.endRequired"));
    if (mileage.start && Number(mileage.end) < Number(mileage.start)) return setMileageError(t("vehicle.form.validate.mileage"));
    if (b.can_return && !(await confirm(t("vehicle.mileage.confirmReturn", { km: fmt.number(Number(mileage.end)) }), { danger: false }))) return;
    start(async () => {
      const res = b.can_return ? await returnVehicle(b.id, mileage.end) : await saveMileage(b.id, mileage.start, mileage.end);
      if (res.booking) {
        setB(res.booking);
        setMileageError("");
        onChanged();
      } else setMileageError(res.errors?.end_mileage ?? res.errors?.start_mileage ?? res.message ?? "");
    });
  };
  const assign = () =>
    start(async () => {
      let res = await assignVehicle(b.id, vehicleId ? Number(vehicleId) : null);
      // รถที่เลือกติดการจองอื่น → ถามแล้วสลับรถกับรายการนั้น
      if (res.swap && (await confirm(`${res.message}\n\n${t("swap.confirm")}`, { danger: false }))) res = await assignVehicle(b.id, Number(vehicleId), true);
      if (res.swap) return;
      if (res.booking) {
        setB(res.booking);
        setMileage({ start: startOf(res.booking)?.toString() ?? "", end: res.booking.end_mileage?.toString() ?? "" });
        setAssignError("");
        onChanged();
      } else setAssignError(res.errors?.vehicle_id ?? res.message ?? "");
    });

  const row = (label: string, value: React.ReactNode) => (
    <div className="grid grid-cols-[7.5rem_1fr] gap-2 py-1.5 text-sm">
      <dt className="text-muted">{label}</dt>
      <dd className="min-w-0 break-words">{value}</dd>
    </div>
  );
  const km = (n: number | null) => (n === null ? "-" : fmt.number(n));

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-overlay p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" className={`max-h-[90vh] w-full max-w-lg space-y-3 overflow-y-auto p-5 shadow-xl ${card}`} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${tone.bar}`}>
              <CarIcon width={12} height={12} />
              {b.vehicle ? `${b.vehicle.name}${b.vehicle.plate_no ? ` · ${b.vehicle.plate_no}` : ""}` : t("vehicle.unassigned")}
            </span>
            <h3 className="mt-1.5 break-words font-semibold">{b.details}</h3>
          </div>
          <button type="button" onClick={onClose} aria-label={t("common.close")} className={`${btn.secondary} ${btn.sm} shrink-0 px-2`}>
            <XIcon width={14} height={14} />
          </button>
        </div>
        {/* ขั้นอนุมัติโดยผู้จัดคิวรถ */}
        {b.status === "pending" && (
          <div className={`flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs ${toneCls.warning.badge}`}>
            <span>{t("vehicle.approval.pendingNote")}</span>
            {b.can_approve && (
              <Link href={`/vehicles/dispatch/${b.id}`} className="cursor-pointer font-semibold underline underline-offset-2">
                {t("vehicle.approval.openReview")}
              </Link>
            )}
          </div>
        )}
        {/* เลยกำหนดคืนรถ (อนุมัติแล้ว + เลยเวลาสิ้นสุด + ยังไม่คืน) */}
        {b.is_overdue && <p className={`rounded-xl px-3 py-2 text-xs font-semibold ${toneCls.danger.badge}`}>{t("vehicle.mileage.overdueNote")}</p>}
        {b.status === "rejected" && (
          <p className={`rounded-xl px-3 py-2 text-xs ${toneCls.danger.badge}`}>{t("vehicle.approval.rejectedNote", { reason: b.reject_reason ?? "-" })}</p>
        )}
        <dl className="divide-y divide-line">
          {row(t("vehicle.detail.when"), period)}
          {row(t("meeting.detail.booker"), b.user.name)}
          {row(t("meeting.detail.department"), b.department || "-")}
          {row(t("vehicle.detail.passengers"), t("vehicle.detail.passengersValue", { n: fmt.number(b.passengers) }))}
          {row(t("vehicle.detail.purpose"), b.purpose || "-")}
          {row(t("vehicle.detail.extras"), b.extras.length ? b.extras.join(", ") : "-")}
          {row(
            t("vehicle.approval.driver"),
            !b.needs_driver ? t("vehicle.approval.noDriver") : b.driver ? (b.driver.nickname ? `${b.driver.name} (${b.driver.nickname})` : b.driver.name) : t("vehicle.approval.driverPending"),
          )}
          {b.note && row(t("vehicle.detail.note"), <span className="whitespace-pre-line">{b.note}</span>)}
          {b.vehicle &&
            row(
              t("vehicle.detail.mileage"),
              b.start_mileage !== null && b.end_mileage !== null
                ? t("vehicle.detail.mileageRange", { start: km(b.start_mileage), end: km(b.end_mileage), distance: km(b.end_mileage - b.start_mileage) })
                : `${km(b.start_mileage)} → ${km(b.end_mileage)}`,
            )}
          {b.returned_at && row(t("vehicle.mileage.returnedAt"), [fmt.dateTime(b.returned_at), b.returned_by].filter(Boolean).join(" · "))}
          {b.assigned_by && row(t("vehicle.detail.assignedBy"), b.assigned_by)}
          {b.approved_by && row(t("vehicle.approval.approvedBy"), b.approved_by)}
          {b.cancel_reason && row(t("vehicle.approval.cancelReason"), <span className="whitespace-pre-line">{b.cancel_reason}</span>)}
        </dl>

        {/* ผู้จัดคิวรถ: เลือก / เปลี่ยนรถ */}
        {b.can_assign && vehicles.length > 0 && (
          <div className="space-y-1.5 rounded-xl bg-subtle/60 p-3">
            <p className="text-xs font-medium text-muted">{t("vehicle.dispatch.assign")}</p>
            <div className="flex gap-2">
              <div className="min-w-0 flex-1">
                <AppSelect value={vehicleId} onValueChange={setVehicleId} className={`${input} ${assignError ? inputError : ""}`}>
                  <option value="">{t("vehicle.form.vehicleNone")}</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={String(v.id)}>
                      {`${v.name}${v.plate_no ? ` · ${v.plate_no}` : ""} · ${t("vehicle.seats", { n: v.seats })}`}
                    </option>
                  ))}
                </AppSelect>
              </div>
              <button type="button" disabled={pending || vehicleId === (b.vehicle ? String(b.vehicle.id) : "")} onClick={assign} className={`${btn.primary} ${btn.sm} shrink-0`}>
                {pending ? <SpinnerIcon width={14} height={14} /> : <SaveIcon width={14} height={14} />}
                {t("vehicle.dispatch.assign")}
              </button>
            </div>
            {assignError && <p className="text-xs font-medium text-red-500">{assignError}</p>}
          </div>
        )}

        {/* คืนรถ = กรอกเลขไมล์สิ้นสุด (บังคับ) — คืนแล้วแสดงแบบอ่านอย่างเดียว (ผู้จัดคิวแก้ได้) */}
        {(b.can_mileage || b.can_return || (b.status === "confirmed" && b.end_mileage !== null)) && (
          <div className={`space-y-1.5 rounded-xl p-3 ${b.is_overdue ? `ring-2 ${toneCls.danger.badge}` : b.mileage_due ? `animate-pulse ring-2 ${toneCls.warning.badge}` : "bg-subtle/60"}`}>
            <p className="flex items-center gap-1.5 text-xs font-medium text-muted">
              <GaugeIcon width={14} height={14} />
              {t(b.can_return ? "vehicle.mileage.returnTitle" : "vehicle.mileage.title")}
              {b.returned_at && <span className="font-semibold">· {t("vehicle.mileage.returned")}</span>}
              {b.is_overdue ? <span className="font-semibold">· {t("vehicle.mileage.overdue")}</span> : b.mileage_due && <span className="font-semibold">· {t("vehicle.mileage.notReturned")}</span>}
            </p>
            <div className="flex flex-wrap items-end gap-2">
              <label className="min-w-0 flex-1 text-xs">
                <span className="mb-1 block text-muted">{t("vehicle.form.startMileage")}</span>
                <input type="number" value={mileage.start} readOnly disabled className={`${input} disabled:cursor-not-allowed disabled:opacity-60`} />
              </label>
              <label className="min-w-0 flex-1 text-xs">
                <span className="mb-1 block text-muted">{t("vehicle.form.endMileage")}</span>
                <input
                  type="number"
                  min={0}
                  inputMode="numeric"
                  value={mileage.end}
                  disabled={!b.can_mileage && !b.can_return}
                  onChange={(e) => (setMileage({ ...mileage, end: e.target.value }), setMileageError(""))}
                  className={`${input} ${mileageError ? inputError : ""} disabled:cursor-not-allowed disabled:opacity-60`}
                />
              </label>
              {(b.can_mileage || b.can_return) && (
                <button type="button" disabled={pending} onClick={recordMileage} className={`${btn.primary} ${btn.sm} mb-0.5 disabled:cursor-not-allowed`}>
                  {pending ? <SpinnerIcon width={14} height={14} /> : b.can_return ? <CheckCircleIcon width={14} height={14} /> : <SaveIcon width={14} height={14} />}
                  {t(b.can_return ? "vehicle.mileage.returnButton" : "common.save")}
                </button>
              )}
            </div>
            {!(b.can_mileage && !b.can_return) && <p className="text-xs text-muted">{t(b.can_return ? "vehicle.mileage.returnHint" : "vehicle.mileage.recorded")}</p>}
            {mileageError && <p className="text-xs font-medium text-red-500">{mileageError}</p>}
          </div>
        )}

        {b.can_cancel && cancelReason !== null && (
          <div className="space-y-1.5">
            <label htmlFor="vehicle-cancel-reason" className="block text-sm font-medium">
              {t("vehicle.approval.cancelReason")} <span className="text-red-500">*</span>
            </label>
            <textarea
              id="vehicle-cancel-reason"
              rows={3}
              maxLength={1000}
              autoFocus
              value={cancelReason}
              onChange={(e) => (setCancelReason(e.target.value), setCancelError(""))}
              className={`${input} ${cancelError ? inputError : ""}`}
            />
            {cancelError && <p className="text-xs text-red-500">{cancelError}</p>}
          </div>
        )}
        {(b.can_edit || b.can_cancel || b.can_delete) && (
          <div className="flex flex-wrap justify-end gap-2 pt-1">
            {b.can_edit && (
              <Link href={`/vehicles/bookings/${b.id}/edit`} className={`${btn.soft} ${btn.sm}`}>
                <PencilIcon width={14} height={14} />
                {t("meeting.booking.edit")}
              </Link>
            )}
            {b.can_cancel && (
              <button type="button" disabled={pending} onClick={() => act("cancel")} className={`${cancelReason !== null ? btn.danger : btn.secondary} ${btn.sm}`}>
                {pending && cancelReason !== null ? <SpinnerIcon width={14} height={14} /> : <XIcon width={14} height={14} />}
                {t(cancelReason !== null ? "vehicle.approval.cancelBooking" : "meeting.booking.cancel")}
              </button>
            )}
            {b.can_delete && (
              <button type="button" disabled={pending} onClick={() => act("delete")} className={`${btn.danger} ${btn.sm}`}>
                <TrashIcon width={14} height={14} />
                {t("meeting.booking.delete")}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
