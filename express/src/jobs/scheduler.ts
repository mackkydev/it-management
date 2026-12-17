import { config } from "../config.js";
import { syncDueConnections } from "../services/directory-sync.js";
import { notifyExpiring } from "./notify-expiring.js";
import { notifyOverdueLoans } from "../routes/loans.js";
import { notifyOverdueVehicles } from "../routes/vehicles.js";
import { notifyRepairFollowUps } from "../routes/repair-orders.js";
import { autoCloseTickets } from "../routes/tickets.js";
import { expireZoomBookings } from "../routes/zoom.js";
import { notifyVpnExpiry } from "../services/vpn-loans.js";
import { syncFixedAssetsIfDue } from "../services/fixed-asset-sync.js";

/**
 * ตั้งเวลารันงานรายวันใน process ของ API (แทน `php artisan schedule:work`)
 * เปิดด้วย SCHEDULER_ENABLED=true — ให้เปิดแค่ instance เดียว (และปิด scheduler ของ Laravel) กันแจ้งซ้ำ
 * เวลา SCHEDULE_NOTIFY_AT (HH:mm) ตาม SCHEDULE_TIMEZONE (ค่าเริ่มต้น 08:00 Asia/Bangkok)
 */

/** เวลาถัดไป (ms จากตอนนี้) ที่นาฬิกาใน timezone นั้นเป็น HH:mm */
export function msUntilNext(time: string, timeZone: string, now = new Date()): number {
  const [hh, mm] = time.split(":").map(Number);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  // offset ของ timezone ณ ตอนนี้ = เวลาท้องถิ่น (ตีความเป็น UTC) - เวลาจริง
  const localAsUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  const offset = localAsUtc - Math.floor(now.getTime() / 1000) * 1000;
  let target = Date.UTC(+parts.year, +parts.month - 1, +parts.day, hh, mm, 0) - offset;
  if (target <= now.getTime()) target += 86_400_000;
  return target - now.getTime();
}

let running = false;

export function startScheduler(): void {
  if (!config.scheduler.enabled) return;
  const schedule = () => {
    const wait = msUntilNext(config.scheduler.time, config.scheduler.timezone);
    setTimeout(run, wait).unref();
    console.info(`[scheduler] it:notify-expiring next run in ${Math.round(wait / 60000)} min`);
  };
  const run = async () => {
    if (!running) {
      running = true; // withoutOverlapping
      try {
        const r = await notifyExpiring();
        console.info(`[scheduler] it:notify-expiring: ${r.sent ? `sent ${r.items.length} item(s)` : "nothing to notify"}`);
      } catch (e) {
        console.error("[scheduler] it:notify-expiring failed", e);
      } finally {
        running = false;
      }
    }
    schedule();
  };
  schedule();

  // ยืมอุปกรณ์ IT เกินกำหนดคืน — ตรวจทุกชั่วโมง แจ้งวันละครั้งต่อรายการ (overdue_notified_on)
  let loanCheck = false;
  const checkLoans = async () => {
    if (loanCheck) return;
    loanCheck = true;
    try {
      const n = await notifyOverdueLoans();
      if (n) console.info(`[scheduler] overdue equipment loans: notified ${n}`);
      // จองรถเลยกำหนดคืนรถ (ยังไม่กดคืนรถ) — แจ้งผู้จอง + ผู้จัดคิว วันละครั้งต่อรายการ
      const cars = await notifyOverdueVehicles();
      if (cars) console.info(`[scheduler] overdue vehicle bookings: notified ${cars}`);
      // VPN ใกล้หมดอายุ / หมดอายุ — แจ้งครั้งเดียวต่อวันหมดอายุ
      const v = await notifyVpnExpiry();
      if (v) console.info(`[scheduler] VPN expiry: notified ${v}`);
      // ใบแจ้งงานที่ผู้แจ้งไม่กดรับงานเกินจำนวนวันที่ตั้งไว้ → ปิดงานอัตโนมัติ
      const c = await autoCloseTickets();
      if (c) console.info(`[scheduler] tickets auto-closed: ${c}`);
      // จอง ZOOM ที่เลยเวลาโดยยังไม่ได้ส่งลิงก์ → ยกเลิก (ใบงานไม่นับ KPI)
      const z = await expireZoomBookings();
      if (z) console.info(`[scheduler] zoom bookings expired: ${z}`);
      // รายการส่งซ่อมถึงกำหนดตามงานแล้วยังไม่รับคืน → แจ้งผู้ตามงานครั้งเดียวต่อวันกำหนด
      const r = await notifyRepairFollowUps();
      if (r) console.info(`[scheduler] repair order follow-ups: notified ${r}`);
    } catch (e) {
      console.error("[scheduler] overdue equipment loans failed", e);
    } finally {
      loanCheck = false;
    }
  };
  setTimeout(checkLoans, 60_000).unref();
  setInterval(checkLoans, 60 * 60_000).unref();

  // ซิงค์รายชื่อ API User ตามรอบของแต่ละการเชื่อมต่อ (ตรวจทุก 5 นาที, ไม่ซ้อนรอบ)
  let syncing = false;
  setInterval(async () => {
    if (syncing) return;
    syncing = true;
    try {
      const n = await syncDueConnections();
      if (n) console.info(`[scheduler] api-user directory sync: ${n} connection(s)`);
    } catch (e) {
      console.error("[scheduler] api-user directory sync failed", e);
    } finally {
      syncing = false;
    }
  }, 5 * 60_000).unref();

  // Fixed Assets จาก SyteLine — วันละครั้งตามเวลาที่ตั้ง (ตรวจทุก 5 นาที, ไม่ซ้อนรอบ — startRun กันซ้ำข้าม process อีกชั้น)
  let faSyncing = false;
  setInterval(async () => {
    if (faSyncing) return;
    faSyncing = true;
    try {
      const r = await syncFixedAssetsIfDue();
      if (r) console.info(`[scheduler] fixed-asset sync #${r.run_id}: ${r.status}`);
    } catch (e) {
      console.error("[scheduler] fixed-asset sync failed", e);
    } finally {
      faSyncing = false;
    }
  }, 5 * 60_000).unref();
}
