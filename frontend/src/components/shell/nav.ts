import type { ComponentType, SVGProps } from "react";
import {
  BookIcon,
  BoxIcon,
  CalendarIcon,
  SunIcon,
  BuildingIcon,
  ClipboardIcon,
  DatabaseIcon,
  FileTextIcon,
  GitBranchIcon,
  HistoryIcon,
  InboxIcon,
  KeyIcon,
  MailIcon,
  ListIcon,
  MapPinIcon,
  PlusIcon,
  SettingsIcon,
  BellIcon,
  ChartIcon,
  GaugeIcon,
  CheckCircleIcon,
  MeetingRoomIcon,
  CarIcon,
  ShieldIcon,
  TruckIcon,
  UserIcon,
  UsersIcon,
  WrenchIcon,
  VideoIcon,
} from "@/components/icons";
import type { MessageKey } from "@/i18n/types";
import { EMPTY_UI_CONFIG, READ_ONLY_HIDDEN, canViewAssets, canViewLicenses, has, isAllowed, isReadOnly, sortByOrder, type UiConfig } from "@/lib/permissions";
import type { User } from "@/lib/types";

type IconType = ComponentType<SVGProps<SVGSVGElement>>;
type Visible = (user: User) => boolean;

export interface NavItem {
  label: MessageKey;
  /** ชื่อที่ผู้ดูแลแก้เอง (หน้าสิทธิ์การใช้งาน) — ใส่ให้โดย navFor */
  text?: { th: string; en: string };
  href: string;
  icon: IconType;
  /** ไม่ระบุ = ทุกคนเห็น */
  visible?: Visible;
}

export interface NavGroup {
  id: string;
  label: MessageKey;
  text?: { th: string; en: string };
  icon: IconType;
  items: NavItem[];
  /** เมนูเดี่ยว: คลิกชื่อกลุ่มแล้วเข้าหน้า items[0] เลย (ไม่มี dropdown) */
  direct?: boolean;
}

/** เมนูตามสิทธิ์ (permission key จาก /auth/me) */
const perm = (key: string): Visible => (u) => has(u, key);

/** โครงสร้างเมนูหลัก — ใช้ร่วมกันทั้ง Sidebar และ Topbar */
export const NAV: NavGroup[] = [
  {
    // ภาพรวมของผู้ใช้ — ทุกคน (ข้อมูลของตัวเอง)
    id: "home",
    label: "nav.homeGroup",
    icon: GaugeIcon,
    direct: true,
    items: [{ label: "nav.dashboard", href: "/dashboard", icon: GaugeIcon }],
  },
  {
    // ข้อความ — ทุกคน: กล่องข้อความเข้า / ส่งแล้ว + เขียนข้อความ (messages.send) — ตัวเลข = ยังไม่อ่าน (เท่ากับซองจดหมายบนชื่อผู้ใช้)
    id: "messages",
    label: "nav.messages",
    icon: MailIcon,
    direct: true,
    items: [{ label: "nav.messages", href: "/messages", icon: MailIcon }],
  },
  {
    // มุมผู้แจ้ง — ทุกคนรวมฝ่าย IT (ฝ่าย IT แจ้งงานเองได้): แจ้งใหม่ / ใบที่ฉันแจ้ง / รอฉันอนุมัติ
    id: "requests",
    label: "nav.requests",
    icon: ClipboardIcon,
    items: [
      { label: "nav.ticketNew", href: "/tickets/new", icon: PlusIcon },
      // ใบแจ้งงาน: ใบที่ฉันแจ้ง (ทุกคน) + แท็บ "ทั้งหมด" สำหรับผู้ดูแลระบบ / เจ้าหน้าที่ IT (/tickets/all — ตัวกรองครบ)
      { label: "nav.ticketMine", href: "/tickets", icon: InboxIcon },
      { label: "nav.ticketApprovals", href: "/tickets/approvals", icon: CheckCircleIcon, visible: (u) => Boolean(u.can_approve) || has(u, "tickets.approve_any") },
      // สิทธิ์พนักงานใหม่ — ใบคำขออุปกรณ์สำนักงานและสิทธิ์การเข้าถึงข้อมูลในระบบ (FM-HRM-03) + พิมพ์แบบฟอร์ม (ผู้แจ้ง onboarding.create / ดูทั้งหมด onboarding.view / ฝ่ายบุคคล onboarding.manage / ฝ่าย IT onboarding.it)
      { label: "nav.onboarding", href: "/onboarding", icon: UserIcon, visible: (u) => has(u, "onboarding.create") || has(u, "onboarding.view") || has(u, "onboarding.manage") || has(u, "onboarding.it") },
    ],
  },
  {
    // ปฏิทิน + การลา — ทุกคน: ปฏิทิน / ขอลา / ใบลาของฉัน / รออนุมัติลา (ผู้อนุมัติ) / วันหยุดบริษัท (ผู้ดูแลระบบ)
    id: "calendar",
    label: "nav.calendarGroup",
    icon: CalendarIcon,
    items: [
      { label: "nav.calendar", href: "/calendar", icon: CalendarIcon },
      { label: "nav.leaveNew", href: "/leave/new", icon: PlusIcon },
      { label: "nav.leaveMine", href: "/leave", icon: InboxIcon },
      { label: "nav.leaveApprovals", href: "/leave/approvals", icon: CheckCircleIcon, visible: (u) => Boolean(u.can_approve) || has(u, "leave.approve_any") },
      // ทุกคนดูวันหยุดได้ — จัดการ/ตั้งค่าการลาเฉพาะ holidays.manage (มอบให้กลุ่ม HR ได้)
      { label: "nav.holidays", href: "/holidays", icon: SunIcon },
    ],
  },
  {
    // ห้องประชุม — ทุกคน: ปฏิทินห้อง / รายการจอง (การจองของฉัน + ปุ่มจอง); จัดการห้อง = meeting.rooms
    id: "meeting",
    label: "nav.meetingGroup",
    icon: MeetingRoomIcon,
    items: [
      { label: "nav.meetingCalendar", href: "/meeting-rooms", icon: CalendarIcon },
      { label: "nav.meetingMine", href: "/meeting-rooms/mine", icon: InboxIcon },
      { label: "nav.meetingRooms", href: "/meeting-rooms/rooms", icon: MeetingRoomIcon, visible: perm("meeting.rooms") },
    ],
  },
  {
    // จองรถ — ทุกคน: ปฏิทินรถ / รายการจอง (การจองของฉัน + ปุ่มจอง); จัดคิวรถ = vehicle.dispatch (ตัวเลข = รอจัดรถ), คนขับรถ = vehicle.manage หรือ vehicle.dispatch, จัดการรถ = vehicle.manage
    id: "vehicle",
    label: "nav.vehicleGroup",
    icon: CarIcon,
    items: [
      { label: "nav.vehicleCalendar", href: "/vehicles", icon: CalendarIcon },
      { label: "nav.vehicleMine", href: "/vehicles/mine", icon: InboxIcon },
      { label: "nav.vehicleDispatch", href: "/vehicles/dispatch", icon: CheckCircleIcon, visible: perm("vehicle.dispatch") },
      { label: "nav.vehicleDrivers", href: "/vehicles/drivers", icon: UsersIcon, visible: (u) => has(u, "vehicle.manage") || has(u, "vehicle.dispatch") },
      { label: "nav.vehicleManage", href: "/vehicles/manage", icon: CarIcon, visible: perm("vehicle.manage") },
    ],
  },
  {
    // จอง ZOOM — ทุกคน: ปฏิทินการใช้ ZOOM / รายการจอง ZOOM (การจองของฉัน + ปุ่มจองใน modal); จัดการคำขอ = zoom.manage (ตัวเลข = รอรับงาน + ที่ฉันรับแล้วยังไม่ส่งลิงก์)
    id: "zoom",
    label: "nav.zoomGroup",
    icon: VideoIcon,
    items: [
      { label: "nav.zoomCalendar", href: "/zoom", icon: CalendarIcon },
      { label: "nav.zoomMine", href: "/zoom/mine", icon: InboxIcon },
      { label: "nav.zoomManage", href: "/zoom/manage", icon: CheckCircleIcon, visible: perm("zoom.manage") },
    ],
  },
  {
    // ประกาศข่าวสาร (แสดงที่หน้าภาพรวม) — คลิกเข้าหน้าจัดการเลย เห็นเฉพาะ announcements.manage
    id: "news",
    label: "nav.announcements",
    icon: BellIcon,
    direct: true,
    items: [{ label: "nav.announcements", href: "/announcements", icon: BellIcon, visible: perm("announcements.manage") }],
  },
  {
    // นโยบายการใช้งาน — ทุกคน: อ่านฉบับล่าสุด + นโยบายอื่นๆ; policy.manage = จัดการรายการฉบับ (เปิด-ปิด / ที่แสดง อยู่ที่หน้าตั้งค่าระบบ)
    id: "policy",
    label: "nav.policyManage",
    icon: ShieldIcon,
    direct: true,
    items: [{ label: "nav.policyManage", href: "/policy", icon: ShieldIcon }],
  },
  {
    // ยืมอุปกรณ์ / VPN — ทุกคน: ยืมโน้ตบุ๊ก (รายการเครื่อง + ปฏิทิน) / ขอใช้ VPN / การยืมของฉัน (ตัวเลข = เกินกำหนดคืน + VPN ใกล้หมดอายุ);
    // ส่งมอบ/รับคืน + จัดการ VPN = loans.manage (ตัวเลข = รอส่งมอบที่ถึงวัน + เกินกำหนด / คำขอ VPN รอมอบ + หมดอายุ)
    id: "loans",
    label: "nav.loanGroup",
    icon: BoxIcon,
    items: [
      { label: "nav.loanBook", href: "/loans/book", icon: CalendarIcon },
      { label: "nav.vpnRequest", href: "/loans/vpn/request", icon: KeyIcon },
      { label: "nav.loanMine", href: "/loans/mine", icon: InboxIcon },
      { label: "nav.loanManage", href: "/loans/manage", icon: CheckCircleIcon, visible: perm("loans.manage") },
      { label: "nav.vpnManage", href: "/loans/vpn", icon: ShieldIcon, visible: perm("loans.manage") },
    ],
  },
  {
    // มุมผู้ทำงาน — เฉพาะฝ่าย IT: คิวงานของฉัน (เฉพาะใบของตัวเอง + ตัวเลขงานรอ) / คิวงาน IT (ทุกใบ — รับงานแทนได้) / KPI
    id: "it-work",
    label: "nav.itWork",
    icon: WrenchIcon,
    items: [
      { label: "nav.itMyQueue", href: "/it/tickets", icon: InboxIcon, visible: perm("it_tickets.queue") },
      { label: "nav.itBackoffice", href: "/it/queue", icon: WrenchIcon, visible: perm("it_tickets.queue") },
      // ส่งเครื่องให้ vendor / รับคืน (ตัวเลข = ส่งซ่อมอยู่ รอรับคืน)
      { label: "nav.repairOrders", href: "/it/repair-orders", icon: TruckIcon, visible: perm("repair_orders.view") },
      { label: "nav.kpi", href: "/kpi", icon: ChartIcon, visible: perm("kpi.use") },
      // คลังความรู้ — ปัญหาที่เคยพบ + วิธีแก้แบบเป็นขั้นตอน + ไฟล์ประกอบ (knowledge.view / knowledge.manage)
      { label: "nav.knowledge", href: "/knowledge", icon: BookIcon, visible: (u) => has(u, "knowledge.view") || has(u, "knowledge.manage") },
    ],
  },
  {
    id: "it-data",
    label: "nav.itData",
    icon: KeyIcon,
    items: [
      { label: "nav.vault", href: "/vault", icon: KeyIcon, visible: (u) => has(u, "vault.view") || has(u, "vault.create") },
      { label: "nav.contracts", href: "/contracts", icon: FileTextIcon, visible: (u) => has(u, "contracts.view") || has(u, "contracts.create") },
    ],
  },
  {
    id: "assets",
    label: "nav.assets",
    icon: BoxIcon,
    items: [
      // assets.view (ผู้ใช้ทั่วไปไม่มีเป็นค่าตั้งต้น) = เห็นเฉพาะสินทรัพย์ที่ตัวเองถือครอง, assets.view_all = ทั้งหมด
      { label: "nav.assetList", href: "/assets", icon: ListIcon, visible: (u) => canViewAssets(u) },
      // License ซอฟต์แวร์ (ตาราง licenses แยกจากสินทรัพย์) — การติดตั้งเปิดจากการ์ดในหน้านี้ (ไม่มีเมนูแยก)
      { label: "nav.licenses", href: "/licenses", icon: KeyIcon, visible: (u) => canViewLicenses(u) },
      { label: "nav.movements", href: "/movements", icon: HistoryIcon, visible: perm("movements.view") },
      { label: "nav.repairs", href: "/repairs", icon: WrenchIcon, visible: (u) => has(u, "assets.view_all") || has(u, "assets.update") },
      // Fixed Assets จาก STEC SyteLine (สำเนาอ่านอย่างเดียว) — ตัวเลขเมนู = ยังไม่ผูก + จำหน่ายแล้วแต่ยังใช้งาน (fixed_assets.link)
      { label: "nav.fixedAssets", href: "/fixed-assets", icon: DatabaseIcon, visible: perm("fixed_assets.view") },
    ],
  },
  {
    id: "master",
    label: "nav.masterData",
    icon: DatabaseIcon,
    items: [
      { label: "nav.branches", href: "/branches", icon: BuildingIcon, visible: perm("branches.manage") },
      // ฝ่าย + แผนก รวมเป็นหน้าเดียว (แท็บ) — /divisions, /departments พามาที่แท็บนั้น
      { label: "nav.orgUnits", href: "/org-units", icon: BuildingIcon, visible: perm("org.manage") },
      // ข้อมูล Drop Down: หมวดหมู่สัญญา / หมวดหมู่คลังบัญชี / Computer Type / ยี่ห้อ / ตัวเลือกเรื่อง "อื่นๆ" (แท็บตามสิทธิ์)
      { label: "nav.dropdowns", href: "/dropdowns", icon: ListIcon, visible: (u) => has(u, "contracts.categories") || has(u, "dropdowns.manage") || has(u, "settings.manage") || has(u, "meeting.rooms") || has(u, "zoom.manage") || has(u, "vehicle.manage") || has(u, "vendors.manage") || has(u, "knowledge.manage") },
      { label: "nav.locations", href: "/locations", icon: MapPinIcon, visible: (u) => has(u, "locations.view") || has(u, "locations.manage") },
      { label: "nav.vendors", href: "/vendors", icon: BuildingIcon, visible: perm("vendors.manage") },
      { label: "nav.users", href: "/users", icon: UsersIcon, visible: perm("users.view") },
    ],
  },
  {
    id: "settings",
    label: "nav.systemSettings",
    icon: SettingsIcon,
    items: [
      { label: "nav.notificationSettings", href: "/settings", icon: SettingsIcon, visible: perm("settings.manage") },
      { label: "nav.approvalRoutes", href: "/approval-routes", icon: GitBranchIcon, visible: perm("approval_routes.manage") },
      { label: "nav.permissions", href: "/permissions", icon: ShieldIcon, visible: (u) => has(u, "access.manage") || has(u, "access.groups") },
      { label: "nav.rolePermissions", href: "/role-permissions", icon: ShieldIcon, visible: (u) => has(u, "access.manage") || has(u, "access.groups") || has(u, "access.assign") },
      // สมาชิกกลุ่ม + สิทธิ์ที่มอบรายคน (ดู / แก้วันหมดอายุ / ยกเลิก)
      { label: "nav.accessReview", href: "/access-review", icon: ShieldIcon, visible: perm("access.assign") },
      // เมนู "การเชื่อมต่อ API" (/api-connections) เอาออก — ยังไม่ใช้; หน้า + API เก็บไว้ ใส่บรรทัดนี้กลับเมื่อใช้งาน:
      // { label: "nav.apiConnections", href: "/api-connections", icon: GitBranchIcon, visible: isLocalSuperAdmin }, (import isLocalSuperAdmin จาก lib/permissions ด้วย)
      { label: "nav.auditLogs", href: "/audit-logs", icon: HistoryIcon, visible: perm("audit_logs.view") },
    ],
  },
];

/**
 * เมนูที่ผู้ใช้คนนี้เห็น — สิทธิ์จริง (visible) + การตั้งค่าหน้าสิทธิ์การใช้งาน (ซ่อนเพิ่ม/จัดลำดับ)
 * ซ่อนเฉพาะ UI — สิทธิ์จริงตรวจที่ API
 */
export function navFor(user: User, config: UiConfig = EMPTY_UI_CONFIG): NavGroup[] {
  const labels = config.menu_labels ?? {};
  const groups = NAV.map((g) => ({
    ...g,
    text: labels[g.id],
    items: sortByOrder(
      g.items.filter((i) => (!i.visible || i.visible(user)) && isAllowed(config, user, i.href)).map((i) => ({ ...i, text: labels[i.href] })),
      config.menu_order.items?.[g.id],
      (i) => i.href,
    ),
  })).filter((g) => g.items.length > 0);
  return sortByOrder(groups, config.menu_order.groups, (g) => g.id);
}

/** หน้าที่ไม่มีเมนูของตัวเอง → ใช้กฎของเมนูเจ้าของ */
const ROUTE_OWNERS: Record<string, string> = {
  "/license-installations": "/licenses",
  "/divisions": "/org-units",
  "/departments": "/org-units",
  "/contract-categories": "/dropdowns",
  "/ticket-types": "/dropdowns",
};

/**
 * หน้ารายละเอียดเอกสารรายใบ — API ตรวจสิทธิ์รายใบอยู่แล้ว และผู้เกี่ยวข้องต้องเปิดจากแจ้งเตือนได้แม้ถูกซ่อนเมนูนั้น
 * /users/{id}/permissions = หน้ามอบสิทธิ์ (access.assign ตรวจที่หน้าเอง)
 */
const RECORD_PAGES = [
  /^\/(tickets|leave|loans)\/[0-9a-f-]{36}(\/|$)/i,
  /^\/(meeting-rooms|vehicles|zoom)\/bookings\//,
  /^\/messages\/[0-9a-f-]{36}$/i,
  /^\/users\/\d+\/permissions$/,
];

/**
 * เปิดหน้านี้ได้ไหม = กฎเดียวกับการแสดงเมนู (สิทธิ์ของเมนู + การซ่อนตามกลุ่ม + สาขา) — เมนูใหม่ใน NAV ถูกกันอัตโนมัติ
 * หน้าที่ไม่อยู่ใต้เมนูใด (โปรไฟล์ / แจ้งเตือน / เกี่ยวกับ) เปิดได้เสมอ — ข้อมูลจริงยังตรวจสิทธิ์ที่ API
 */
export function routeAllowed(user: User, config: UiConfig, pathname: string): boolean {
  if (isReadOnly(user) && READ_ONLY_HIDDEN.test(pathname)) return false;
  if (RECORD_PAGES.some((re) => re.test(pathname))) return true;
  const root = Object.keys(ROUTE_OWNERS).find((p) => pathname === p || pathname.startsWith(`${p}/`));
  const path = root ? ROUTE_OWNERS[root] : pathname;
  const owner = NAV.flatMap((g) => g.items)
    .filter((i) => path === i.href || path.startsWith(`${i.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0];
  if (!owner) return true;
  return (!owner.visible || owner.visible(user)) && isAllowed(config, user, owner.href);
}

/** ปลายทางเมื่อเปิดหน้าไม่ได้: ภาพรวม → เมนูแรกที่เห็น → โปรไฟล์ (กันวนซ้ำ) */
export function deniedTarget(user: User, config: UiConfig): string {
  if (routeAllowed(user, config, "/dashboard")) return "/dashboard?denied=1";
  const first = navFor(user, config)[0]?.items[0]?.href;
  return `${first ?? "/profile"}?denied=1`;
}

/** ชื่อเมนูที่แสดง: ชื่อที่แก้เองของภาษานั้น → ไม่มีใช้ชื่อตั้งต้นจากไฟล์แปล */
export const navLabel = (x: { label: MessageKey; text?: { th: string; en: string } }, t: (k: MessageKey) => string, locale: string) =>
  x.text?.[locale === "en" ? "en" : "th"] || t(x.label);

/** เมนูที่ตรงกับ path ปัจจุบันมากที่สุด (เช่น /assets/123/edit → รายการสินทรัพย์, /assets/new → เพิ่มสินทรัพย์) */
export function activeHref(groups: NavGroup[], pathname: string): string | null {
  let best: string | null = null;
  for (const item of groups.flatMap((g) => g.items)) {
    const match = pathname === item.href || pathname.startsWith(`${item.href}/`);
    if (match && (!best || item.href.length > best.length)) best = item.href;
  }
  return best;
}
