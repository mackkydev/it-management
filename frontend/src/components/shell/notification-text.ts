import type { MessageKey, TFunction } from "@/i18n/types";
import type { AppNotification } from "@/lib/types";

/** ข้อความของการแจ้งเตือน (ใช้ร่วมกันระหว่างกระดิ่งและหน้าต่างหลัง login) — date = แสดงวันที่ dd/MM/yyyy (fmt.date) */
export function notificationText(n: AppNotification, t: TFunction, date: (iso: string) => string = (iso) => iso): string {
  if (n.data.kind === "ticket") {
    return t(`notifications.ticket.${n.data.event}` as MessageKey, { no: n.data.ticket_no, actor: n.data.actor ?? "" });
  }
  if (n.data.kind === "secret_revealed") {
    return t(n.data.secret === "vault" ? "notifications.secretVault" : "notifications.secretLicense", { actor: n.data.actor, title: n.data.title });
  }
  if (n.data.kind === "access_changed") {
    return t(`notifications.access.${n.data.change}` as MessageKey, { actor: n.data.actor, subject: n.data.subject });
  }
  if (n.data.kind === "super_admin_login") {
    return t("notifications.superAdminLogin", { subject: n.data.subject, method: t(`notifications.loginMethod.${n.data.method}` as MessageKey), ip: n.data.ip ?? "-" });
  }
  if (n.data.kind === "account_locked") {
    return t("notifications.accountLocked", { subject: n.data.subject, attempts: n.data.attempts, minutes: n.data.minutes });
  }
  if (n.data.kind === "leave") {
    const period = n.data.start_on === n.data.end_on ? n.data.start_on : `${n.data.start_on} – ${n.data.end_on}`;
    return t(`notifications.leave.${n.data.event}` as MessageKey, { actor: n.data.actor, type: t(`leave.types.${n.data.leave_type}` as MessageKey), period, owner: n.data.owner ?? "" });
  }
  if (n.data.kind === "vehicle") {
    const d = n.data;
    const period = d.start_on === d.end_on ? `${d.start_on} ${d.start_time}–${d.end_time}` : `${d.start_on} ${d.start_time} – ${d.end_on} ${d.end_time}`;
    const key = d.event === "cancelled" && d.reason ? "notifications.vehicle.cancelled_reason" : (`notifications.vehicle.${d.event}` as MessageKey);
    return t(key, { actor: d.actor, vehicle: d.vehicle ?? "", period, reason: d.reason ?? "" });
  }
  if (n.data.kind === "zoom") {
    const d = n.data;
    const period = d.start_on === d.end_on ? `${d.start_on} ${d.start_time}–${d.end_time}` : `${d.start_on} ${d.start_time} – ${d.end_on} ${d.end_time}`;
    return t(`notifications.zoom.${d.event}` as MessageKey, { actor: d.actor, title: d.title, period });
  }
  if (n.data.kind === "loan") {
    const d = n.data;
    const period = d.start_on === d.end_on ? `${d.start_on} ${d.start_time}–${d.end_time}` : `${d.start_on} ${d.start_time} – ${d.end_on} ${d.end_time}`;
    return t(`notifications.loan.${d.event}` as MessageKey, { actor: d.actor ?? "", device: d.device ?? t("notifications.loanNotebook"), period, end: `${d.end_on} ${d.end_time}` });
  }
  if (n.data.kind === "vpn") {
    const d = n.data;
    return t(`notifications.vpn.${d.event}` as MessageKey, {
      actor: d.actor ?? "",
      user: d.user,
      account: d.account,
      expires: d.expires_on ? date(d.expires_on) : "-",
      days: d.days_left ?? 0,
      ticket: d.ticket_no ?? "",
    });
  }
  if (n.data.kind === "message") {
    return t(`notifications.message.${n.data.event}` as MessageKey, { actor: n.data.actor, subject: n.data.subject ?? "" });
  }
  if (n.data.kind === "onboarding") {
    const d = n.data;
    return t(`notifications.onboarding.${d.event}`, { actor: d.actor ?? "", employee: d.employee, no: d.doc_no });
  }
  if (n.data.kind === "repair_order") {
    const d = n.data;
    return t("notifications.repairOrder.follow_up", { item: d.item, vendor: d.vendor, sent: date(d.sent_on), days: d.days });
  }
  if (n.data.kind === "meeting") {
    const d = n.data;
    return t(`notifications.meeting.${d.event}` as MessageKey, { actor: d.actor, room: d.room, title: d.title, date: d.date, start: d.start_time, end: d.end_time });
  }
  return t("notifications.expiring", { count: n.data.count });
}

export function notificationHref(n: AppNotification): string {
  if (n.data.kind === "ticket") return `/tickets/${n.data.ticket_id}`;
  // รหัสผ่านในคลังบัญชี → หน้าแก้ไขที่มีประวัติการเปิดดู / License key → หน้าสินทรัพย์
  if (n.data.kind === "secret_revealed") return n.data.secret === "vault" ? `/vault/${n.data.subject_id}/edit` : `/licenses/${n.data.subject_id}`;
  // การเปลี่ยนสิทธิ์ → หน้าสิทธิ์ของผู้ใช้ / หน้าสิทธิ์ตามกลุ่ม · PIN กลาง → คลังบัญชี (ฟอร์ม PIN)
  if (n.data.kind === "access_changed") {
    if (n.data.change === "user") return `/users/${n.data.subject_id}/permissions`;
    return n.data.change === "pin" ? "/vault" : "/role-permissions";
  }
  // บัญชีถูกล็อก → หน้าแก้ไขผู้ใช้ (ปุ่มปลดล็อก)
  if (n.data.kind === "account_locked") return `/users/${n.data.subject_id}/edit`;
  // ผู้ดูแลระบบสูงสุดเข้าสู่ระบบ → บันทึกการทำงาน (ประวัติการเข้าสู่ระบบของบัญชีสูงสุด)
  if (n.data.kind === "super_admin_login") return "/audit-logs?action=auth.super_admin_login";
  // ใบลา: ส่งมาให้อนุมัติ → หน้ารออนุมัติลา, ผลการอนุมัติ → ใบลาของฉัน
  if (n.data.kind === "leave") return n.data.event === "submitted" ? "/leave/approvals" : `/leave?open=${n.data.leave_id}`;
  // จองรถ: รอจัดรถ → หน้าจัดคิวรถ, อื่นๆ → การจองรถของฉัน
  if (n.data.kind === "vehicle") {
    // รออนุมัติ → หน้าอนุมัติของการจองนั้น (เห็นคิวรถทั้งวัน), ไม่อนุมัติ/ยกเลิก → แท็บยกเลิก
    if (n.data.event === "requested") return `/vehicles/dispatch/${n.data.vehicle_booking_id}`;
    // เลยกำหนดคืนรถ: ผู้จัดคิว → แท็บเลยกำหนด (ผู้จองถูกพาไปการจองของฉัน — ลิงก์เดียวกัน redirect ตามสิทธิ์)
    if (n.data.event === "overdue") return "/vehicles/dispatch?status=overdue";
    return n.data.event === "cancelled" || n.data.event === "rejected" ? "/vehicles/mine?status=cancelled" : "/vehicles/mine";
  }
  // จอง ZOOM → หน้ารายละเอียดของการจองนั้น (ฝ่าย IT รับงาน / ส่งลิงก์, ผู้จองดูลิงก์ / เหตุผล)
  if (n.data.kind === "zoom") return n.data.open_ticket ? `/tickets/${n.data.open_ticket}` : `/zoom/bookings/${n.data.zoom_booking_id}`;
  // ยืมอุปกรณ์: รอส่งมอบ → หน้าส่งมอบ/รับคืน, เกินกำหนด → ผู้จัดการไปแท็บเกินกำหนด (ผู้ยืมไปการยืมของฉัน — ลิงก์เดียวกัน redirect ตามสิทธิ์), อื่นๆ → การยืมของฉัน
  if (n.data.kind === "loan") {
    if (n.data.event === "requested") return "/loans/manage?status=pending";
    if (n.data.event === "return_requested") return "/loans/manage?status=returning";
    if (n.data.event === "cancelled") return "/loans/mine?status=cancelled";
    if (n.data.event === "returned") return "/loans/mine?status=past";
    return "/loans/mine";
  }
  // VPN: ขอใช้ / หมดอายุ → หน้าจัดการ VPN (ผู้ใช้ทั่วไปถูกพาไปการยืมของฉัน), ไม่อนุมัติ / สิ้นสุด → แท็บคืนแล้ว, อื่นๆ → การยืมของฉัน
  if (n.data.kind === "vpn") {
    if (n.data.event === "requested" || n.data.event === "approval_returned") return "/loans/vpn?status=requested";
    if (n.data.event === "approval_requested") return "/loans/vpn?status=approval";
    if (n.data.event === "choice_requested") return "/loans/vpn?status=active";
    // ผู้ใช้: VPN ของฉันอยู่ที่หน้า ขอใช้ VPN (ผู้ดูแลที่ได้ "หมดอายุ" ไปหน้าจัดการ — ผู้ใช้ทั่วไปถูกพาไปหน้า VPN ของตัวเอง)
    if (n.data.event === "assigned" || n.data.event === "revoked" || n.data.event === "expiring" || n.data.event === "renewed" || n.data.event === "updated" || n.data.event === "choice_not_done") return "/loans/vpn/request";
    if (n.data.event === "expired") return "/loans/vpn?status=expiring";
    if (n.data.event === "rejected" || n.data.event === "ended") return "/loans/mine?status=past";
    return "/loans/mine";
  }
  // ใบคำขอสิทธิ์พนักงานใหม่ → หน้ารายละเอียด
  if (n.data.kind === "onboarding") return `/onboarding/${n.data.onboarding_id}`;
  // รายการส่งซ่อมถึงกำหนดตามงาน → หน้ารายละเอียด (รับคืน / แก้จำนวนวันตามงาน)
  if (n.data.kind === "repair_order") return `/it/repair-orders/${n.data.repair_order_id}`;
  // ข้อความ → เปิดเรื่องนั้น (อ่านแล้ว = ซองจดหมายบนชื่อหาย)
  if (n.data.kind === "message") return `/messages/${n.data.message_id}`;
  // การจองห้องประชุมที่ผู้จัดการแก้/ยกเลิก/ลบ → การจองของฉัน (ยกเลิก = แท็บยกเลิกแล้ว)
  if (n.data.kind === "meeting") return n.data.event === "cancelled" ? "/meeting-rooms/mine?status=cancelled" : "/meeting-rooms/mine";
  return "/contracts";
}
