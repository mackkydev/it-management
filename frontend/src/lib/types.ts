import type { MessageKey, TFunction } from "@/i18n/types";

export type AssetStatus = "active" | "in_storage" | "in_repair" | "lost" | "disposed";

export const LOCATION_TYPES = ["site", "building", "floor", "room", "warehouse"] as const;
export type LocationType = (typeof LOCATION_TYPES)[number];

export interface Location {
  id: number;
  code: string;
  name: string;
  type: string;
  parent_id: number | null;
  address?: string | null;
  is_active?: boolean;
  /** สาขาที่สถานที่สังกัด (null = ไม่ระบุ) */
  branch?: { id: number; name: string } | null;
  /** มีเฉพาะ GET /locations?include_inactive=1 และ GET /locations/{id} */
  assets_count?: number;
  children_count?: number;
}

export interface LocationFormValues {
  code: string;
  name: string;
  type: string;
  parent_id: string;
  branch_id: string;
  address: string;
  is_active: boolean;
}

export interface Asset {
  id: string; // uuid
  asset_tag: string;
  name: string;
  category: string;
  brand: string | null;
  model: string | null;
  serial_number: string | null;
  status: AssetStatus;
  status_label: string;
  location: Location | null;
  custodian: { id: number; name: string } | null;
  purchase_date: string | null;
  purchase_cost: string | null;
  warranty_expires_at: string | null;
  notes: string | null;
  /** เป็นเครื่องสำหรับยืม (แสดงในหน้า ยืมโน้ตบุ๊ก) */
  is_loanable: boolean;
  /** ผู้ถือครองส่วนกลาง: ถือครองโดยสาขา/แผนก */
  is_shared?: boolean;
  branch?: { id: number; name: string } | null;
  /** ข้อมูลเครื่องคอมพิวเตอร์ (หมวด COMPUTER — asset_tag = Host Name) */
  department: string | null;
  user_name: string | null;
  received_date: string | null;
  start_use_date: string | null;
  work_group: string | null;
  mac_address: string | null;
  computer_type: string | null;
  ip_address: string | null;
  os: string | null;
  office: string | null;
  email_365: string | null;
  antivirus: string | null;
  notebook_tag: string | null;
  cpu_tag: string | null;
  monitor_tag: string | null;
  /** Software อื่นๆ ที่ยังไม่ผูก license (ข้อความจาก Excel — ขึ้นบรรทัดใหม่คั่น) */
  other_software: string | null;
  /** สเปคคอมพิวเตอร์ (ข้อมูล Drop Down computer_spec) */
  computer_spec: string | null;
  /** เฉพาะหน้ารายละเอียด */
  files?: AssetFile[];
  /** เฉพาะหน้ารายละเอียด: ซอฟต์แวร์ (license) ที่ติดตั้งบนเครื่องนี้ */
  software?: SoftwareSet;
  created_at: string;
  updated_at: string;
}

/** รูปแบบ pagination มาตรฐานของ Laravel API Resource */
/** ข้อมูลหลัก Vendor (GET /vendors) */
export interface Vendor {
  id: number;
  name: string;
  tax_id: string | null;
  address: string;
  contact_name: string;
  contact_phone: string;
  vendor_type: string;
  map_url: string | null;
  is_active: boolean;
  repairs_count: number;
  files: { id: number; name: string; mime: string; size: number; url: string }[];
}
export type VendorFormValues = Pick<Vendor, "name" | "address" | "contact_name" | "contact_phone" | "vendor_type" | "is_active"> & { tax_id: string; map_url: string };

/** ผลค้นหาของที่จะส่งซ่อม (GET /repair-orders/lookup) */
export interface RepairLookupItem {
  kind: "asset" | "ticket";
  asset_id: string | null;
  ticket_id: string | null;
  ticket_no: string | null;
  item_no: string | null;
  item_name: string;
  brand: string | null;
  model: string | null;
  serial_number: string | null;
  holder: string | null;
  symptom: string | null;
  /** ใบแจ้งงาน: ผู้แจ้ง = ผู้ส่งซ่อมตั้งต้น */
  requester?: { id: number; name: string } | null;
}

/** รายการส่งซ่อม (GET /repair-orders) */
export interface RepairOrder {
  id: string;
  status: "sent" | "returned" | "cancelled";
  item_no: string | null;
  item_name: string;
  symptom: string;
  item_details: string | null;
  document_no: string | null;
  item_serial: string | null;
  serial_from_asset: boolean;
  brand: string | null;
  model: string | null;
  serial_number: string | null;
  holder: string | null;
  asset_id: string | null;
  ticket: { id: string; ticket_no: string } | null;
  vendor: { id: number; name: string; vendor_type: string; contact_name: string; contact_phone: string };
  sent_on: string;
  sent_time: string;
  /** ผู้ส่งซ่อม (เจ้าของอุปกรณ์) — id = เลือกจากผู้ใช้ในระบบ / null = พิมพ์ชื่อเอง */
  sent_by: { id: number | null; name: string };
  /** ผู้บันทึกงานซ่อม (ผู้สร้างรายการ) */
  created_by: { id: number; name: string };
  /** อุปกรณ์ที่ไม่อยู่ในระบบ (ไม่ผูกสินทรัพย์ / ใบแจ้งงาน) */
  manual: boolean;
  /** แจ้งเตือนตามงาน: จำนวนวันหลังวันที่ส่งซ่อม → วันกำหนด (YYYY-MM-DD), ถึงกำหนดแล้วยังไม่รับคืน = follow_up_due */
  follow_up_days: number;
  follow_up_on: string;
  follow_up_due: boolean;
  returned_at: string | null;
  received_by: { id: number; name: string } | null;
  return_note: string | null;
  /** อะไหล่ที่ร้านเปลี่ยน (กรอกตอนรับคืน) */
  parts: { name: string; quantity: number }[];
  cancelled_at: string | null;
  cancelled_by: { id: number; name: string } | null;
  cancel_reason: string | null;
  files: { id: number; kind: "send" | "return"; name: string; mime: string; size: number; url: string }[];
  can_return: boolean;
}

export interface Paginated<T> {
  data: T[];
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
    from: number | null;
    to: number | null;
  };
}

export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
  /** LOCAL = ผู้ใช้ของระบบเรา / API = ผู้ใช้จาก REST API ต้นทาง (ไม่มีรหัสผ่านในระบบเรา) */
  type?: "LOCAL" | "API";
  /** ชื่อผู้ใช้สำหรับ login (ไม่บังคับ) */
  username?: string | null;
  /** สิทธิ์จริง (permission key) จาก GET /auth/me — ใช้ผ่าน has(user, key) */
  permissions?: string[];
  /** กลุ่มที่มีผล (ตำแหน่ง + กลุ่มที่มอบเพิ่ม) จาก GET /auth/me — ใช้กับการซ่อนเมนู/ปุ่มรายกลุ่ม */
  groups?: string[];
  /** มีงานอนุมัติใบแจ้งงานได้ (เมนู "รอฉันอนุมัติ") — จาก GET /auth/me */
  can_approve?: boolean;
  /** API User (จาก GET /auth/me): ระบบต้นทาง + ลิงก์เปลี่ยนรหัสผ่านที่ต้นทาง */
  external_connection?: { name: string; change_password_url: string | null };
  /** ตำแหน่งงาน (ข้อความ ไม่บังคับ) — แยกจากสิทธิ์กลุ่มใช้งาน role */
  job_title?: string | null;
  // สังกัด / สายบังคับบัญชา / ฝ่าย IT
  branch_id?: number | null;
  branch?: { id: number; name: string } | null;
  department?: string | null;
  division?: string | null;
  supervisor_id?: number | null;
  supervisor?: { id: number; name: string } | null;
  is_it_staff?: boolean;
  is_it_head?: boolean;
  is_it_manager?: boolean;
  /** URL ลายเซ็นในโปรไฟล์ (เฉพาะข้อมูลของตัวเอง) — เช่น /auth/me/signature?v=... */
  signature_url?: string | null;
  /** เปิดการยืนยันตัวตน 2 ขั้นแล้ว */
  two_factor_enabled?: boolean;
  /** ถูกล็อกการ login ถึงเวลานี้ (login ผิดหลายครั้ง) — null = ไม่ถูกล็อก */
  login_locked_until?: string | null;
  /** นโยบายรหัสผ่าน (GET /auth/me — LOCAL): วันหมดอายุ / หมดอายุแล้ว / ใกล้หมดอายุ */
  password_expires_at?: string | null;
  password_expired?: boolean;
  /** ต้องตั้งรหัสผ่านใหม่ (เข้าสู่ระบบครั้งแรก / ผู้ดูแลรีเซ็ต) — นับเป็น password_expired ด้วย */
  password_change_required?: boolean;
  /** มีลายเซ็นในโปรไฟล์ (GET /auth/me) */
  has_signature?: boolean;
  /** ยังไม่ยอมรับนโยบายการใช้งานระบบเวอร์ชันปัจจุบัน (GET /auth/me) — หน้าเว็บพาไป /policy-accept */
  policy_required?: boolean;
  /** วันเวลาที่ยอมรับนโยบายเวอร์ชันปัจจุบัน */
  policy_accepted_at?: string | null;
  /** เปิดบังคับลายเซ็นก่อนบันทึก/อนุมัติเอกสาร (ตั้งค่าระบบ) */
  signature_required?: boolean;
  /** ล้าง clipboard หลังคัดลอกข้อมูลลับ (วินาที) */
  clipboard_clear_seconds?: number;
  password_warn?: boolean;
  is_active?: boolean;
  /** สายอนุมัติที่กำหนดรายบุคคล (null = จับคู่อัตโนมัติตามสาขา+แผนก) */
  approval_route_id?: number | null;
  created_at?: string | null;
}

/* ---------------- IT-SYSTEM ---------------- */

export interface Branch {
  id: number;
  code: string;
  name: string;
  /** Work Group ของ Windows (เช่น LAMPHUN) — ใช้จับคู่สาขาตอน import ทะเบียนคอมพิวเตอร์ */
  work_group: string | null;
  sort_order: number;
  is_active: boolean;
  users_count?: number;
  tickets_count?: number;
}

/** นโยบายรหัสผ่าน (แก้ได้เฉพาะ access.manage) — 0 = ปิด */
/** GET /users/{id} meta.login_activity — ประวัติการเข้าสู่ระบบของผู้ใช้ */
export interface LoginActivity {
  last_login_at: string | null;
  /** เข้าระบบล่าสุดจาก IP / เบราว์เซอร์ไหน (บันทึกการเข้าสู่ระบบ) */
  last_login_ip?: string | null;
  last_login_agent?: string | null;
  /** ใส่รหัสผิดติดกันตอนนี้ */
  failures: number;
  last_failed_at: string | null;
  last_locked_at: string | null;
  last_lock_reason: "password" | "inactive" | null;
  /** ผิดกี่ครั้งตอนโดนล็อกล่าสุด */
  last_lock_attempts: number | null;
  inactive_locked: boolean;
  inactive_locked_at: string | null;
}

export interface PasswordPolicy {
  /** ไม่เข้าระบบกี่วันจึงล็อก (0 = ปิด) */
  inactive_lock_days?: number;
  /** กลุ่มที่เปิดสวิตช์ → เวลาที่เปิด (ตอนบันทึกส่งเป็นรายชื่อกลุ่ม) */
  inactive_lock_groups?: Record<string, string> | string[];
  lockout_attempts: number;
  lockout_minutes: number;
  expiry_days: number;
  expiry_warn_days: number;
  /** เปิดบังคับเปลี่ยนรหัสผ่านเมื่อไร (API ตั้งให้) */
  since?: string | null;
  /** บังคับเปลี่ยนรหัสผ่านเมื่อเข้าสู่ระบบครั้งแรก / หลังผู้ดูแลรีเซ็ต */
  force_first_change?: boolean;
}

export interface AppSettings {
  /** บังคับผู้ดูแลระบบใช้ 2FA (แก้ได้เฉพาะ access.manage) */
  two_factor_groups?: string[];
  /** บังคับให้มีลายเซ็นก่อนบันทึก/อนุมัติเอกสาร (ใบแจ้งงาน / ใบลา) */
  require_signature?: boolean;
  password_policy: PasswordPolicy;
  contract_notify_days: number;
  /** ยืม VPN: แจ้งเตือนผู้ใช้ล่วงหน้ากี่วัน (ค่าตั้งต้นของฟอร์มมอบรหัส VPN) */
  vpn_notify_days?: number;
  /** ผู้แจ้งไม่กดรับงานเกินกี่วัน ระบบปิดงานอัตโนมัติ (0 = ปิด) */
  ticket_auto_close_days?: number;
  /** ขั้นตอนใบแจ้งงาน: approval_first = หัวหน้าอนุมัติก่อน / it_first = ส่งถึงฝ่าย IT ทันที */
  ticket_flow?: "approval_first" | "it_first";
  credential_notify_days: number;
  license_notify_days: number;
  notify_emails: string[];
  ticket_other_types: string[];
  /** ความปลอดภัยตอนเปิดดูรหัสผ่าน / License key */
  secret_guard: SecretGuard;
  secret_pin_status: SecretPinStatus;
  /** ตัวเลือกผู้รับแจ้งเตือนเมื่อมีคนเปิดดูข้อมูลลับ (ผู้ใช้ที่ใช้งานอยู่) */
  secret_notify_options: { id: number; name: string }[];
  /** ผู้รับจริงตอนนี้ (ไม่ได้เลือก = หัวหน้า IT) */
  secret_notify_effective: { id: number; name: string }[];
}

/** สถานะ PIN กลาง (GET /secret-pin) — ไม่มีค่า PIN */
export interface SecretPinStatus {
  set: boolean;
  set_at: string | null;
  set_by: string | null;
  can_manage?: boolean;
}

/** API ตอบ 428 = ต้องยืนยันตัวตนก่อนเปิดดูข้อมูลลับ */
export interface ReauthChallenge {
  method: "password" | "pin";
  pin_set: boolean;
  pin_locked: boolean;
  message: string;
}

export interface SecretGuard {
  reauth: boolean;
  /** password = รหัสผ่าน login ของแต่ละคน / pin = PIN กลางอันเดียว */
  reauth_method: "password" | "pin";
  reauth_minutes: number;
  ip_restrict: boolean;
  allowed_ips: string[];
  notify_heads: boolean;
  /** ผู้รับแจ้งเตือนเมื่อมีคนเปิดดู — [] = หัวหน้า IT ทุกคน */
  notify_user_ids: number[];
  /** ล้าง clipboard หลังคัดลอก (วินาที, 5–600) */
  clipboard_clear_seconds: number;
}

/** หมวดตั้งต้น (แก้ไม่ได้) — คลังบัญชีและหมวดหมู่สัญญาใช้ชุดเดียวกัน ("other" ท้ายสุด) */
export const CREDENTIAL_CATEGORIES = ["system", "server", "network", "email", "software", "cloud", "computer", "hosting", "hostname", "other"] as const;
export type CredentialCategory = (typeof CREDENTIAL_CATEGORIES)[number];
/** หมวดตั้งต้น (แปลชื่อได้) หรือหมวดที่ผู้ใช้เพิ่มเอง (แสดงตามที่พิมพ์) */
export const isBuiltinCategory = (c: string): c is CredentialCategory => (CREDENTIAL_CATEGORIES as readonly string[]).includes(c);
export interface CredentialCategories {
  builtin: CredentialCategory[];
  custom: string[];
}

export interface Credential {
  id: number;
  title: string;
  category: string;
  url: string | null;
  username: string | null;
  has_password: boolean;
  has_secret_notes: boolean;
  /** ต้องยืนยันตัวตน (รหัสผ่าน login / PIN กลาง) ก่อนเปิดดู */
  require_reauth: boolean;
  notes: string | null;
  branch: { id: number; name: string } | null;
  branch_id: number | null;
  owner: { id: number; name: string } | null;
  expires_at: string | null;
  password_changed_at: string | null;
  updated_by: string | null;
  updated_at: string | null;
  /** all = ทุกคนที่มีสิทธิ์คลังบัญชี / restricted = เฉพาะผู้ใช้-กลุ่มที่เลือก + เจ้าของ + ผู้สร้าง */
  access_mode: "all" | "restricted";
  /** รายละเอียด (GET /credentials/:id) เท่านั้น */
  access_users?: { id: number; name: string }[];
  access_groups?: string[];
}

/** ตัวเลือกการเข้าถึงรายรายการ (GET /credentials/access-options) */
export interface CredentialAccessOptions {
  users: { id: number; name: string }[];
  groups: { key: string; name_th: string; name_en: string }[];
}

export interface Contract {
  id: number;
  title: string;
  vendor_name: string;
  contract_no: string | null;
  start_date: string;
  end_date: string;
  amount: string | null;
  contact_name: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  notify_days_before: number | null;
  effective_notify_days: number;
  /** วันที่แจ้งเตือนที่กำหนดเอง (YYYY-MM-DD เรียงแล้ว ≤ 10 วัน) — เพิ่มจากการแจ้งล่วงหน้า N วัน */
  notify_dates: string[];
  /** วันแจ้งเตือนที่กำหนดเองวันถัดไปที่ยังไม่ถึง */
  next_notify_date: string | null;
  notify_enabled: boolean;
  notified_at: string | null;
  notes: string | null;
  branch: { id: number; name: string } | null;
  branch_id: number | null;
  /** เอกสารแนบ (ไฟล์ละ ≤ 5MB) — url ต่อหน้า /files */
  files: { id: number; name: string; mime: string; size: number; url: string }[];
  /** หมวดหมู่สัญญา (ข้อมูลหลัก) */
  /** key = หมวดตั้งต้น (แปลชื่อตามภาษา), null = หมวดที่เพิ่มเอง */
  category?: { id: number; name: string; key?: string | null } | null;
  days_left: number;
  status: "active" | "expiring" | "expired";
}

export const TICKET_TYPES = ["repair", "install", "grant_access", "revoke_access", "other"] as const;
export type TicketType = (typeof TICKET_TYPES)[number];
export const TICKET_STATUSES = ["pending_supervisor", "approval_requested", "approved", "in_progress", "pending_it_head", "pending_requester", "completed", "rejected", "pending_cancel", "cancelled"] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];
export type TicketAction =
  | "approve" | "reject" | "accept" | "request_approval" | "forward" | "progress" | "result" | "close" | "return" | "confirm_close"
  | "edit" | "delete" | "cancel_request" | "cancel_confirm" | "cancel_reject" | "cancel_withdraw";

type Person = { id: number; name: string } | null;

export interface TicketSummary {
  id: string;
  ticket_no: string;
  type: TicketType;
  type_other: string | null;
  status: TicketStatus;
  details: string;
  requester: Person;
  assignee: Person;
  branch: { id: number; name: string } | null;
  due_date: string | null;
  requested_at: string;
  actions: TicketAction[];
}

export type TicketFileKind = "request" | "result" | "document" | "result_document" | "progress";
/** ไฟล์ที่แนบกับรายการในประวัติใบงาน (บันทึกผล / อัปเดตความคืบหน้า) */
export type TicketFile = { id: number; kind: TicketFileKind; name: string | null; mime: string | null; size: number; url: string };

export interface TicketDetail extends TicketSummary {
  /** ขอใช้งาน VPN (อื่นๆ): ช่วงวันที่ที่ขอ + สถานะการมอบบัญชี */
  vpn_request?: {
    id: string;
    status: VpnLoanStatus;
    requested_from: string | null;
    requested_until: string | null;
    account: string | null;
    expires_on: string | null;
  } | null;
  /** ช่วงวันไปทำงานหน้างาน (ปฏิทิน) */
  calendar_event?: TicketOnsite | null;
  can_edit_calendar?: boolean;
  /** ผู้ร่วมดำเนินการ (แต่ละคนได้แถว KPI ของตัวเอง) */
  helpers?: { id: number; name: string }[];
  can_edit_helpers?: boolean;
  /** ตัวเลือก (เจ้าหน้าที่ IT + วันนี้ลา/ออกหน้างาน) — ส่งมาเฉพาะผู้ที่รับงาน/แก้รายชื่อได้ */
  helper_options?: { id: number; name: string; busy: "leave" | "onsite" | null }[];
  /** โอนงาน (ยังไม่รับ): เจ้าหน้าที่ IT ที่เลือกได้ */
  forward_options?: { id: number; name: string; busy: "leave" | "onsite" | null }[];
  /** บันทึกผลใบซ่อม "ซ่อมโดยช่างภายนอก": รายการส่งซ่อม/เคลมของใบนี้ / เครื่องนี้ (ผู้มี repair_orders.view) */
  /** own = ส่งซ่อมจากใบนี้เอง (ไม่ใช่แค่เครื่องเดียวกัน); parts = อะไหล่ที่ร้านเปลี่ยนตอนรับคืน */
  repair_order_options?: { id: string; own: boolean; status: "sent" | "returned"; vendor: string; document_no: string | null; item_name: string; symptom: string; return_note: string | null; sent_on: string; sent_time: string; returned_at: string | null; parts: { name: string; quantity: number }[] }[];
  /** รับงานแทนผู้ที่ผู้แจ้งเลือกไว้ (ชื่อผู้ถูกเลือกเดิม) — null = รับงานของตัวเอง */
  take_over_from?: string | null;
  /** ใบงานของการจอง ZOOM: จัดการที่หน้า ZOOM (หน้านี้อ่านอย่างเดียว) */
  zoom_booking_id?: string | null;
  /** ผู้จัดการ IT กดอนุมัติใบงานของการจอง ZOOM ได้ */
  can_zoom_approve?: boolean;
  /** ใบงานที่เปิดจากใบคำขอสิทธิ์พนักงานใหม่ (FM-HRM-03) */
  onboarding?: { id: number; doc_no: string } | null;
  department: string | null;
  division: string | null;
  requester: { id: number; name: string; email: string } | null;
  person_name_th: string | null;
  person_name_en: string | null;
  device_name: string | null;
  asset_tag: string | null;
  asset: { id: string; asset_tag: string; name: string } | null;
  symptom: string | null;
  approver: Person;
  approved_at: string | null;
  accepted_at: string | null;
  result: "completed" | "cannot_complete" | null;
  completed_on: string | null;
  /** งานหลายวัน: วันเริ่มปฏิบัติงาน (ถึง completed_on) — KPI แยกแถวรายวัน */
  work_start_on: string | null;
  work_skip_off_days: boolean;
  cannot_reason: string | null;
  repair_method: "in_house" | "external" | null;
  external_vendor: string | null;
  warranty: "in_warranty" | "out_of_warranty" | null;
  repair_details: string | null;
  resulted_at: string | null;
  it_head: Person;
  closed_at: string | null;
  /** ขอยกเลิกหลังอนุมัติ (pending_cancel → cancelled) */
  cancel_reason: string | null;
  cancel_requested_at: string | null;
  /** ปิดงานอัตโนมัติ: days = ตั้งค่าระบบ (0 = ปิด), at = กำหนดปิดของใบที่รอผู้แจ้งรับงาน */
  auto_close?: { days: number; at: string | null };
  cancel_requested_status: TicketStatus | null;
  cancelled_at: string | null;
  cancelled_by: { id: number; name: string } | null;
  signatures: { requester: string | null; staff: string | null; it_head: string | null; approver?: string | null };
  /** result_document / progress = แนบกับรายการในประวัติ (event_id) */
  attachments: { id: number; kind: TicketFileKind; name: string | null; mime: string | null; size: number; event_id: number | null; url: string }[];
  parts: { id: number; name: string; quantity: number; photo_url: string | null }[];
  /** อะไหล่ที่ร้านเปลี่ยนจากรายการส่งซ่อมที่รับคืนแล้ว (ใบซ่อม) — แบบฟอร์มพิมพ์ใช้เมื่อ parts ว่าง */
  repair_parts?: { name: string; quantity: number }[];
  /** การ์ด 1.2: รายการส่งซ่อม/เคลมทั้งหมดของใบนี้ (ไม่รวมยกเลิก, เฉพาะผู้มี repair_orders.view) */
  repair_orders?: TicketDetail["repair_order_options"];
  events: { id: number; action: string; comment: string | null; user: Person; created_at: string; attachments: TicketFile[]; repair_order_id: string | null }[];
  /** ขั้นอนุมัติปัจจุบัน (null = ระบบเดิม หรืออนุมัติครบแล้ว) */
  current_step: number | null;
  /** ขั้นอนุมัติตามสายอนุมัติ — ว่าง = ใบที่ใช้ระบบเดิม (หัวหน้าคนเดียว) */
  approval_steps: TicketApprovalStep[];
}

export type ApprovalStepStatus = "pending" | "approved" | "rejected" | "skipped";

export interface TicketApprovalStep {
  step_no: number;
  name: string;
  status: ApprovalStepStatus;
  approvers: { id: number; name: string }[];
  acted_by: Person;
  acted_at: string | null;
  comment: string | null;
}

/** สายอนุมัติ (GET /approval-routes) */
export interface ApprovalRoute {
  id: number;
  name: string;
  branch: { id: number; name: string } | null;
  department: string | null;
  is_active: boolean;
  steps: { step_no: number; name: string; approvers: { id: number; name: string; is_active: boolean }[] }[];
  users_count: number;
}

export type ApprovalSource = "user" | "branch_department" | "branch" | "department" | "default" | "legacy";

/** แผนอนุมัติของผู้ใช้ (GET /approval-routes/resolve) */
export interface ApprovalPlan {
  source: ApprovalSource;
  route: { id: number; name: string } | null;
  steps: { step_no: number; name: string; approvers: { id: number; name: string }[]; skipped: boolean }[];
  legacy_approver: { id: number; name: string } | null;
}

export interface TicketCounts {
  mine_open: number;
  /** รอผู้แจ้งดำเนินการ (กดรับงาน / เพิ่มผู้อนุมัติ) — ตัวเลขแดงบนแท็บ = เมนู */
  mine_action?: number;
  /** แท็บ "รอเลือกผู้อนุมัติ" = ใบของฉันที่ฝ่าย IT ขอให้หัวหน้าอนุมัติ ยังไม่เลือกผู้อนุมัติ (approval_requested) */
  mine_choose_approver?: number;
  approvals: number;
  it_new?: number;
  it_in_progress?: number;
  it_mine?: number;
  it_review?: number;
  it_cancel?: number;
  /** คิวงานของฉัน */
  my_new?: number;
  my_in_progress?: number;
  my_review?: number;
  my_cancel?: number;
}

export interface AppNotification {
  id: string;
  data:
    | { kind: "ticket"; event: string; ticket_id: string; ticket_no: string; ticket_type: TicketType; actor: string | null }
    | { kind: "expiring"; count: number; items: { type: string; title: string; date: string; days_left: number }[] }
    | { kind: "secret_revealed"; secret: "vault" | "license"; subject_id: string | number; title: string; actor: string; ip: string | null }
    | {
        kind: "access_changed";
        change: "user" | "group_permissions" | "group_created" | "group_updated" | "group_deleted" | "pin" | "expiry";
        subject_id: string | number | null;
        subject: string;
        actor: string;
      }
    | { kind: "account_locked"; subject_id: number; subject: string; attempts: number; minutes: number; ip: string | null }
    | { kind: "super_admin_login"; subject_id: number; subject: string; method: "password" | "two_factor" | "recovery_code" | "api"; ip: string | null }
    | {
        kind: "leave";
        event: "submitted" | "approved" | "rejected" | "cancelled";
        leave_id: string;
        actor: string;
        owner?: string;
        leave_type: LeaveType;
        start_on: string;
        end_on: string;
      }
    | {
        // จองรถ: requested = มีการจองที่ยังไม่ระบุรถ (ถึงผู้จัดคิวรถ), assigned/updated/cancelled/deleted = ผู้จัดคิวทำกับการจองของเรา
        kind: "vehicle";
        event: "requested" | "assigned" | "approved" | "rejected" | "updated" | "cancelled" | "deleted" | "overdue";
        vehicle_booking_id: string;
        actor: string;
        vehicle: string | null;
        /** เหตุผล (ผู้จัดคิวยกเลิกแทนผู้จอง) */
        reason?: string;
        start_on: string;
        start_time: string;
        end_on: string;
        end_time: string;
      }
    | {
        // จอง ZOOM: requested = คำขอใหม่ (ถึงฝ่าย IT zoom.manage), accepted / confirmed / link_updated / rejected = ถึงผู้จอง, cancelled = ผู้จองยกเลิก (ถึงผู้รับงาน)
        kind: "zoom";
        event: "requested" | "accepted" | "confirmed" | "link_updated" | "rejected" | "needs_change" | "resubmitted" | "time_changed" | "head_requested" | "head_approved" | "expired" | "cancelled";
        zoom_booking_id: string;
        /** เปิดที่หน้าใบแจ้งงาน (ผู้จัดการ IT อนุมัติ) */
        open_ticket?: string | null;
        actor: string;
        title: string;
        start_on: string;
        start_time: string;
        end_on: string;
        end_time: string;
      }
    | {
        // ใบคำขอสิทธิ์พนักงานใหม่: submitted → ฝ่ายบุคคล, sent / completed → ผู้แจ้ง
        kind: "onboarding";
        event: "submitted" | "sent" | "sent_it" | "it_done" | "completed";
        onboarding_id: number;
        doc_no: string;
        employee: string;
        actor: string | null;
      }
    | {
        // รายการส่งซ่อมถึงกำหนดตามงานแล้วยังไม่รับคืน (ถึงผู้บันทึก / ผู้มีสิทธิ์จัดการ)
        kind: "repair_order";
        event: "follow_up";
        repair_order_id: string;
        item: string;
        vendor: string;
        sent_on: string;
        days: number;
      }
    | {
        // ข้อความถึงผู้ใช้ (เมนู ข้อความ) — received = ข้อความใหม่, replied = ตอบกลับในเรื่องเดิม; message_id = uuid ของข้อความแรกในเรื่อง
        kind: "message";
        event: "received" | "replied";
        message_id: string;
        actor: string;
        subject: string | null;
        preview: string;
      }
    | {
        // ผู้จัดการแก้ / ยกเลิก / ลบการจองห้องประชุมของเรา
        kind: "meeting";
        event: "updated" | "cancelled" | "deleted";
        booking_id: string;
        actor: string;
        title: string;
        room: string;
        date: string;
        start_time: string;
        end_time: string;
      }
    | {
        // ยืมอุปกรณ์ IT: requested = จองยืม (ถึงผู้จัดการ), handed_out/returned/updated/cancelled = ผู้จัดการทำกับการยืมของเรา, overdue = เกินกำหนดคืน
        kind: "loan";
        // return_requested = ผู้ยืมกดคืนเครื่อง (ถึงผู้จัดการ)
        event: "requested" | "handed_out" | "return_requested" | "returned" | "updated" | "cancelled" | "overdue";
        loan_id: string;
        actor: string | null;
        borrower?: string | null;
        /** null = ยังไม่ได้เลือกเครื่อง (คำขอยืม) */
        device: string | null;
        start_on: string;
        start_time: string;
        end_on: string;
        end_time: string;
      }
    | {
        // ยืม VPN: requested = ขอใช้ (ถึงผู้ดูแล), assigned/updated/rejected/ended = ผู้ดูแลทำกับคำขอของเรา,
        // renewed / ended / choice_not_done = ผลใบแจ้งงาน ต่ออายุ / เลิกใช้, expiring = ใกล้หมดอายุ (ผู้ใช้), expired = หมดอายุ (ผู้ใช้ + ผู้ดูแล)
        kind: "vpn";
        // approval_requested / approval_returned = ผู้จัดการฝ่าย IT อนุมัติการมอบ / ส่งกลับ, revoked = เรียกคืนรหัส, choice_requested = ผู้ใช้ส่งเรื่อง (ถึงฝ่าย IT)
        event: "requested" | "assigned" | "updated" | "rejected" | "ended" | "renewed" | "choice_not_done" | "expiring" | "expired" | "approval_requested" | "approval_returned" | "revoked" | "choice_requested";
        vpn_id: string;
        actor: string | null;
        user: string;
        account: string;
        expires_on: string | null;
        days_left?: number | null;
        ticket_no?: string | null;
      };
  read_at: string | null;
  created_at: string;
}

/** ประวัติการโอนย้าย (GET /assets/{id}/movements) */
/** GET /assets/{uuid}/user-logs — ประวัติผู้ใช้งาน (ทะเบียนคอมพิวเตอร์) */
export interface AssetUserLog {
  id: number;
  from_user_name: string | null;
  to_user_name: string | null;
  from_department: string | null;
  to_department: string | null;
  source: "create" | "edit" | "import";
  changed_at: string;
  performed_by: { id: number; name: string } | null;
}

/** GET /assets/{uuid}/repairs — ใบแจ้งซ่อมที่ผูกกับสินทรัพย์ */
export interface AssetRepair {
  id: string;
  ticket_no: string;
  status: TicketStatus;
  requested_at: string;
  symptom: string | null;
  result: "completed" | "cannot_complete" | null;
  completed_on: string | null;
  cannot_reason: string | null;
  repair_method: "in_house" | "external" | null;
  external_vendor: string | null;
  warranty: "in_warranty" | "out_of_warranty" | null;
  repair_details: string | null;
  requester: string | null;
  assignee: string | null;
  parts: { name: string; quantity: number }[];
  device_name: string | null;
  asset_tag: string | null;
  asset: { id: string; asset_tag: string; name: string; category: string } | null;
  /** สาขาตอนแจ้ง (ใบงาน) */
  branch: string | null;
  /** สาขาปัจจุบันของเครื่อง */
  asset_branch: string | null;
}

export interface AssetMovement {
  id: number;
  /** มีเฉพาะในรายงานรวม GET /movements */
  asset?: { id: string; asset_tag: string; name: string } | null;
  type: "registered" | "transfer";
  type_label: string;
  from_location: Pick<Location, "id" | "code" | "name"> | null;
  to_location: Pick<Location, "id" | "code" | "name"> | null;
  from_custodian: { id: number; name: string } | null;
  to_custodian: { id: number; name: string } | null;
  from_branch: { id: number; name: string } | null;
  to_branch: { id: number; name: string } | null;
  moved_at: string;
  reason: string | null;
  performed_by: { id: number; name: string } | null;
  created_at: string;
}

/** ผู้ดูแลระบบ / ผู้จัดการฝ่าย / ผู้จัดการ / เจ้าหน้าที่ IT / พนักงาน — สิทธิ์ของแต่ละบทบาทตั้งที่หน้า "สิทธิ์ตามบทบาท" */
/** ตำแหน่ง: ผู้ดูแลระบบสูงสุด > ผู้ดูแลระบบ > ผู้จัดการฝ่าย > ผู้จัดการ > พนักงาน (ผู้ใช้ LOCAL และ API ได้ทุกตำแหน่ง) */
export const ROLES = ["super_admin", "admin", "executive", "division_manager", "manager", "viewer", "auditor"] as const;
export type Role = (typeof ROLES)[number];

/** ผู้ใช้ในหน้าจัดการ (GET /users?manage=1, GET /users/{id}) — admin เท่านั้น */
export interface ManagedUser extends User {
  is_active: boolean;
  /** การยอมรับนโยบาย: accepted ฉบับปัจจุบัน / outdated ยอมรับฉบับเก่า / pending ยังไม่ยอมรับ / none ไม่ได้เปิดใช้ */
  policy_status?: "accepted" | "outdated" | "pending" | "none";
  policy_accepted_at?: string | null;
  custodian_assets_count?: number;
  /** มีลายเซ็นที่ใช้งานอยู่ไหม (หน้าจัดการผู้ใช้ — ไม่แสดงรูป) */
  has_signature?: boolean;
  created_at?: string;
}

export interface UserFormValues {
  /** กลุ่มงานเพิ่มเติม (เฉพาะตอนสร้างผู้ใช้) */
  groups?: string[];
  /** ตำแหน่งงาน (ไม่บังคับ) */
  job_title: string;
  /** ผู้จัดการฝ่าย IT: อนุมัติผลงานใบแจ้งงาน */
  is_it_head: boolean;
  is_it_staff: boolean;
  is_it_manager: boolean;
  name: string;
  email: string;
  username: string;
  role: User["role"];
  is_active: boolean;
  password: string;
  password_confirmation: string;
  /** ผู้ดูแลตั้งรหัสผ่านให้: ติ๊กให้ผู้ใช้ตั้งรหัสผ่านใหม่เมื่อเข้าระบบ */
  must_change_password?: boolean;
  branch_id: string;
  department: string;
  division: string;
  supervisor_id: string;
  /** "" = จับคู่สายอนุมัติอัตโนมัติตามสาขา+แผนก */
  approval_route_id: string;
}

/** ผู้ใช้แบบย่อสำหรับตัวเลือกผู้ถือครอง (GET /users) */
export interface UserOption {
  id: number;
  name: string;
  email: string | null;
  /** ผู้ใช้ทั้ง LOCAL และ API — แผนกใช้เติมช่อง Department ของทะเบียนคอมพิวเตอร์ */
  department?: string | null;
  type?: "LOCAL" | "API";
}

/** เลขครุภัณฑ์จากทะเบียนสินทรัพย์ (ช่องเลขที่ทรัพย์สิน Monitor) */
export interface AssetTagOption {
  asset_tag: string;
  name: string;
  brand: string | null;
  model: string | null;
  category: string;
}

/** หมวดรหัสตายตัว — หมวดอื่นแก้ได้ที่ ข้อมูล Drop Down (asset_category) เก็บชื่อเป็นข้อความใน assets.category */
export const CATEGORIES = ["COMPUTER"];
/** ชื่อหมวด: รหัสตายตัว / รหัสเดิม = ไฟล์แปล, ที่เหลือ = ชื่อจากข้อมูล Drop Down */
export const assetCategoryLabel = (t: TFunction, category: string) =>
  [...CATEGORIES, "SOFTWARE", "IT", "FURNITURE", "VEHICLE", "EQUIPMENT"].includes(category) ? t(`assets.categories.${category}` as MessageKey) : category;

/**
 * หมวดหมู่กำหนดฟอร์มเพิ่มเติม — license: แสดงส่วนข้อมูล license (+ ไฟล์ license), computer: ข้อมูลเครื่องคอมพิวเตอร์, hide: ซ่อนช่องที่ไม่เกี่ยว
 * หมวดที่ไม่อยู่ในนี้ใช้ฟอร์มปกติ — เพิ่มหมวด/ฟิลด์ใหม่แก้ที่นี่ที่เดียว
 */
export const CATEGORY_FORM: Record<string, { computer?: boolean }> = {
  // ทะเบียนคอมพิวเตอร์: รหัส = Host Name + ข้อมูลเครื่อง (COMPUTER_FIELDS)
  COMPUTER: { computer: true },
};

/** ช่องข้อมูลเครื่องคอมพิวเตอร์ตามลำดับทะเบียน Excel — ข้อความ / วันที่ */
export const COMPUTER_TEXT_FIELDS = [
  "department", "user_name", "work_group", "mac_address", "computer_type", "ip_address", "os", "office", "email_365", "antivirus",
  "notebook_tag", "cpu_tag", "monitor_tag", "other_software", "computer_spec",
] as const;
export const COMPUTER_DATE_FIELDS = ["received_date", "start_use_date"] as const;
/** ค่าที่เลือกได้ของ Computer Type (พิมพ์ค่าอื่นจาก Excel ได้ — แสดงตามที่บันทึก) */
export const COMPUTER_TYPES = ["Desktop", "Laptop", "All-in-One", "Server", "Tablet"];

export const LICENSE_BILLINGS = ["yearly", "custom", "perpetual"] as const;
/** ประเภทของ License ซอฟต์แวร์ = ช่อง OS / Office / Anti Virus ในฟอร์มคอมพิวเตอร์ + อื่นๆ — ชื่อแสดง licenses.types.* */
export const SOFTWARE_TYPES = ["office", "os", "antivirus", "other"] as const;
export type SoftwareType = (typeof SOFTWARE_TYPES)[number];
export const isSoftwareType = (v: unknown): v is SoftwareType => (SOFTWARE_TYPES as readonly unknown[]).includes(v);
export type LicenseBilling = (typeof LICENSE_BILLINGS)[number];

export interface AssetLicense {
  billing: LicenseBilling;
  start_date: string;
  expires_at: string | null;
  /** ติดลบ = หมดอายุแล้ว, null = ถาวร */
  days_left: number | null;
  seats: number | null;
  vendor: string | null;
  notify_days_before: number | null;
  software_type: SoftwareType;
  cancelled_at: string | null;
  cancel_reason: string | null;
  /** กำลังจะหมดอายุ (ถึงช่วงแจ้งเตือน ยังไม่ต่อสัญญา/ยกเลิก) — มีในหน้ารายละเอียด */
  expiring?: boolean;
  has_key: boolean;
}

export const ANNOUNCEMENT_LEVELS = ["info", "warning", "danger"] as const;
export type AnnouncementLevel = (typeof ANNOUNCEMENT_LEVELS)[number];

/** แผนก / ฝ่าย (ข้อมูลหลัก) — GET /departments, /divisions */
export interface OrgUnit {
  id: number;
  name: string;
  is_active: boolean;
  sort_order: number;
  users_count?: number;
  /** เฉพาะแผนก: ฝ่ายที่สังกัด (null = ไม่อยู่ใต้ฝ่ายใด) */
  division?: { id: number; name: string } | null;
  /** เฉพาะฝ่าย: แผนกในฝ่ายนี้ */
  departments?: { id: number; name: string }[];
  /** เฉพาะหมวดหมู่สัญญา: จำนวนสัญญาที่ใช้ */
  contracts_count?: number;
  /** เฉพาะข้อมูล Drop Down: จำนวนข้อมูลที่ใช้ค่านี้ */
  usage_count?: number;
  /** เฉพาะหมวดหมู่สัญญา: หมวดตั้งต้น (แก้/ลบไม่ได้) */
  key?: string | null;
}

/** ช่องทาง login ผ่านระบบต้นทางที่เปิดอยู่ (GET /auth/connections — ไม่ต้อง login) */
export interface LoginConnection {
  id: number;
  name: string;
  register_url: string | null;
  forgot_password_url: string | null;
}

/** ประกาศข่าวสารที่แสดงอยู่ — หน้าภาพรวม (GET /announcements/public) */
export interface PublicAnnouncement {
  id: number;
  title: string;
  body: string | null;
  level: AnnouncementLevel;
  starts_on: string | null;
  ends_on: string | null;
}

/** GET /announcements/feed (หน้าภาพรวม — ต้อง login) */
export interface NewsAnnouncement extends PublicAnnouncement {
  cover_url: string | null;
  files: { id: number; name: string; mime: string; size: number; url: string }[];
}

export const ANNOUNCEMENT_REPEATS = ["none", "daily", "weekly", "monthly", "yearly"] as const;
export type AnnouncementRepeat = (typeof ANNOUNCEMENT_REPEATS)[number];

/** GET /announcements (หน้าจัดการ) */
export interface Announcement extends NewsAnnouncement {
  repeat_mode: AnnouncementRepeat;
  repeat_weekday: number | null;
  repeat_day: number | null;
  repeat_month: number | null;
  /** แสดงอยู่วันนี้ (เปิดอยู่ + ในช่วงวันที่ + ตรงวันทำซ้ำ) */
  is_showing: boolean;
  is_active: boolean;
  sort_order: number;
  created_by: { id: number; name: string } | null;
  updated_at: string | null;
}

/** จำนวน seat: seats null = ไม่จำกัด */
export interface LicenseUsage {
  seats: number | null;
  used: number;
  available: number | null;
}

/** GET /assets/missing — เลขทรัพย์สินในใบแจ้งซ่อมที่ไม่พบในระบบ (แท็บ "สินทรัพย์ที่ต้องเพิ่ม") */
export interface MissingAsset {
  asset_no: string;
  tickets: number;
  device_name: string | null;
  last_ticket: { id: string; ticket_no: string; requested_at: string; symptom: string | null; requester: string | null; branch: string | null };
}

/** GET /licenses */
export const LICENSE_STATUSES = ["active", "inactive", "lost", "disposed"] as const;
export type LicenseStatus = (typeof LICENSE_STATUSES)[number];

/** GET /licenses/{id} — License ซอฟต์แวร์ (ตาราง licenses แยกจากสินทรัพย์) */
export interface License {
  id: string;
  license_no: string | null;
  name: string;
  brand: string | null;
  model: string | null;
  serial_number: string | null;
  status: LicenseStatus;
  location: { id: number; code: string; name: string } | null;
  branch: { id: number; name: string } | null;
  purchase_date: string | null;
  purchase_cost: string | null;
  notes: string | null;
  license: AssetLicense;
  license_usage: LicenseUsage;
  files: AssetFile[];
  icon_id: number | null;
  created_at: string;
  updated_at: string;
}

export interface LicenseSummary extends LicenseUsage {
  id: string;
  license_no: string | null;
  /** S/N ของกล่อง */
  serial_number: string | null;
  /** เครื่องที่ติดตั้งอยู่ (id = null: ชื่อที่พิมพ์เอง ไม่ผูกสินทรัพย์) */
  devices: { id: string | null; asset_tag: string | null; name: string | null }[];
  name: string;
  billing: string;
  vendor: string | null;
  status: string;
  files_count: number;
  icon_id: number | null;
  software_type: SoftwareType;
  cancelled_at: string | null;
  expiring: boolean;
  expires_at: string | null;
  days_left: number | null;
}

export interface LicenseInstallation {
  id: number;
  license: { id: string; license_no: string | null; name: string };
  device: { id: string; asset_tag: string; name: string } | null;
  device_name: string | null;
  user: { id: number; name: string } | null;
  branch: { id: number; name: string } | null;
  installed_at: string;
  uninstalled_at: string | null;
  notes: string | null;
  created_by: { id: number; name: string } | null;
  created_at: string | null;
}

export interface AssetFile {
  id: number;
  kind: string;
  name: string;
  mime: string;
  size: number;
  /** path ของ API — เปิดผ่าน /files{url} */
  url: string;
}

export interface LicenseFormValues {
  billing: LicenseBilling;
  start_date: string;
  expires_at: string;
  seats: string;
  vendor: string;
  /** ว่าง = คงค่าเดิม (ตอนแก้ไข) */
  license_key: string;
  clear_license_key: boolean;
  notify_days_before: string;
  /** กำหนดระยะเวลาเอง: จำนวนปี → คำนวณวันหมดอายุ (ใช้ในฟอร์มเท่านั้น ไม่ส่งไป API) */
  duration_years: string;
  software_type: SoftwareType;
}

/** ค่าจากฟอร์ม (string ทั้งหมด) — แปลงเป็น payload ของ API ใน server action */
export interface AssetFormValues {
  asset_tag: string;
  name: string;
  category: string;
  brand: string;
  model: string;
  serial_number: string;
  status: AssetStatus;
  location_id: string;
  custodian_id: string;
  purchase_date: string;
  purchase_cost: string;
  warranty_expires_at: string;
  notes: string;
  branch_id: string;
  is_loanable: boolean;
  /** ผู้ถือครองส่วนกลาง: ถือครองโดยสาขา/แผนก */
  is_shared: boolean;
  /** เพิ่มจากแท็บ สินทรัพย์ที่ต้องเพิ่ม: เลขในใบแจ้งซ่อมที่จะผูกกับสินทรัพย์นี้ */
  source_asset_no?: string;
  /** ข้อมูลเครื่องคอมพิวเตอร์ (CATEGORY_FORM.computer) */
  department: string;
  user_name: string;
  received_date: string;
  start_use_date: string;
  work_group: string;
  mac_address: string;
  computer_type: string;
  ip_address: string;
  os: string;
  office: string;
  email_365: string;
  antivirus: string;
  notebook_tag: string;
  cpu_tag: string;
  monitor_tag: string;
  other_software: string;
  computer_spec: string;
  /** เหตุผลการโอนย้าย — ส่งเฉพาะตอนแก้ไขและสถานที่/ผู้ถือครองเปลี่ยน */
  movement_reason: string;
  /** หมวดคอมพิวเตอร์: OS / Office / Anti Virus / Software อื่นๆ ที่เลือกจาก license */
  software: SoftwareSet;
}

export type FieldErrors = Partial<
  Record<Exclude<keyof AssetFormValues, "software"> | `software.${SoftwareSlot | "others"}`, string>
>;

/** ซอฟต์แวร์บนเครื่อง = license (สินทรัพย์หมวด Software) — ช่อง os / office / antivirus + อื่นๆ */
export const SOFTWARE_SLOTS = ["os", "office", "antivirus"] as const;
export type SoftwareSlot = (typeof SOFTWARE_SLOTS)[number];
export interface SoftwareRef {
  id: string; // uuid ของ License
  license_no: string | null;
  name: string;
}
export type SoftwareSet = Record<SoftwareSlot, SoftwareRef | null> & { others: SoftwareRef[] };
export interface SoftwareOption extends SoftwareRef {
  serial_number: string | null;
  model: string | null;
  software_type: SoftwareType;
  seats: number | null;
  used: number;
  available: number | null;
}
/** ค่าจากฟอร์ม License */
export interface LicenseRecordValues {
  license_no: string;
  name: string;
  brand: string;
  model: string;
  serial_number: string;
  status: LicenseStatus;
  location_id: string;
  branch_id: string;
  purchase_date: string;
  purchase_cost: string;
  notes: string;
  license: LicenseFormValues;
}
export type LicenseFieldErrors = Partial<Record<Exclude<keyof LicenseRecordValues, "license"> | "license" | `license.${keyof LicenseFormValues}`, string>>;

export const EMPTY_SOFTWARE: SoftwareSet = { os: null, office: null, antivirus: null, others: [] };

/** ค่าสถานะทั้งหมด — ข้อความแสดงผลอยู่ใน dictionary: t(`status.${value}`) */
export const STATUSES: AssetStatus[] = ["active", "in_storage", "in_repair", "lost", "disposed"];

/* ---------------------------------------------------------------- API User / สิทธิ์ / audit (Local Admin) */

export type PermissionGroup = "tickets" | "it_data" | "assets" | "users" | "system";

/** คอลัมน์ของตารางสิทธิ์ (manage = เพิ่ม/แก้ไข/ลบ รวมกัน) */
export const PERMISSION_ACTIONS = ["view", "create", "update", "delete", "approve", "other"] as const;
export type PermissionAction = (typeof PERMISSION_ACTIONS)[number] | "manage";

export interface PermissionDef {
  key: string;
  group: PermissionGroup;
  /** ระบบงาน (แถวของตาราง) */
  module: string;
  action: PermissionAction;
  name_th: string;
  name_en: string;
  /** สงวนไว้ให้ผู้ดูแลระบบ (super_admin) มอบ/ถอด */
  locked: boolean;
}

export interface PermissionModule {
  key: string;
  group: PermissionGroup;
  name_th: string;
  name_en: string;
}

/** กลุ่มสิทธิ์ — is_system = กลุ่มตามตำแหน่ง (ลบไม่ได้) */
export interface PermissionGroupRow {
  key: string;
  name_th: string;
  name_en: string;
  is_system: boolean;
  sort_order: number;
  members: number;
}

/** GET /permissions */
/** ขอบเขตการจัดการตามสาขาต่อกลุ่ม (express services/manage-scope.ts) — ไม่ตั้ง = ทุกสาขา */
export type ManageScope = "all" | "branch";

export interface PermissionCatalog {
  data: PermissionDef[];
  modules: PermissionModule[];
  groups: PermissionGroupRow[];
  role_permissions: Record<string, string[]>;
  expiry_enabled: boolean;
  /** กลุ่มที่ผู้ดูแก้ตารางสิทธิ์ / ชื่อ / ลบได้ (access.manage = ทุกกลุ่ม, access.groups = กลุ่มที่ต่ำกว่า) */
  editable_groups: string[];
  can_create_group: boolean;
}

export type OverrideEffect = "allow" | "deny";
export interface OverrideValue {
  effect: OverrideEffect;
  /** ใช้ได้ถึงวันนี้ (YYYY-MM-DD) — null = ไม่หมดอายุ */
  expires_on: string | null;
}

/** GET /users/{id}/permissions */
export interface UserPermissionView {
  user: { id: number; name: string; email: string | null; type: "LOCAL" | "API"; role: User["role"]; is_active: boolean; is_it_staff: boolean; is_it_head: boolean };
  /** กลุ่มที่มีผล (ตำแหน่ง + กลุ่มที่มอบเพิ่มที่ยังไม่หมดอายุ) */
  groups: string[];
  /** กลุ่มที่มอบเพิ่ม (รวมที่หมดอายุแล้ว) */
  assigned_groups: { key: string; expires_on: string | null }[];
  inherited: string[];
  overrides: Record<string, OverrideValue>;
  effective: string[];
  is_super_admin: boolean;
  /** ตำแหน่งตามรหัสจากต้นทาง (appIds) อัตโนมัติ — ตั้ง/ถอดได้เฉพาะตำแหน่งผู้ดูแลระบบ */
  role_synced: boolean;
  /** ผู้เปิดดูแก้ผู้ใช้นี้ไม่ได้เพราะ (null = แก้ได้) */
  locked_reason?: string | null;
}

export const API_AUTH_TYPES = ["none", "api_key", "bearer", "basic"] as const;
export type ApiAuthType = (typeof API_AUTH_TYPES)[number];
export const API_ERROR_KINDS = ["invalid", "password_expired", "locked", "disabled", "other"] as const;
export type ApiErrorKind = (typeof API_ERROR_KINDS)[number];

/** GET /api-connections — ไม่มี secret (has_auth_secret บอกแค่ว่าตั้งไว้หรือยัง) */
export interface ApiConnection {
  id: number;
  name: string;
  is_enabled: boolean;
  base_url: string;
  timeout_ms: number;
  login_method: string;
  login_path: string;
  login_username_field: string;
  login_password_field: string;
  login_body_type: "json" | "form";
  profile_method: string;
  profile_path: string | null;
  profile_root_path: string | null;
  logout_path: string | null;
  refresh_path: string | null;
  /** ตรวจการเข้าถึงต้นทาง (ไม่ใช้บัญชี) เช่น /health */
  health_path: string | null;
  token_path: string;
  token_ttl_path: string | null;
  refresh_token_path: string | null;
  default_token_ttl_seconds: number;
  profile_cache_seconds: number;
  field_map: { external_id?: string; name?: string; email?: string; role_code?: string; status?: string };
  role_rules: { value: string; role: "manager" | "viewer" }[];
  default_role: "manager" | "viewer";
  error_code_path: string | null;
  error_messages: Record<string, { kind: ApiErrorKind; message_th?: string | null; message_en?: string | null }>;
  auth_type: ApiAuthType;
  auth_header_name: string | null;
  auth_username: string | null;
  has_auth_secret: boolean;
  allowed_hosts: string[];
  max_redirects: number;
  register_url: string | null;
  forgot_password_url: string | null;
  change_password_url: string | null;
  /** ซิงค์รายชื่อตามเวลา */
  users_list_path: string | null;
  users_list_root_path: string | null;
  users_page_param: string | null;
  users_page_size_param: string | null;
  users_page_size: number;
  active_values: string[];
  sync_interval_minutes: number;
  last_synced_at: string | null;
  last_sync_result: SyncResult | null;
  users_count: number;
  /** ตั้งจาก .env (API_CONN_SOURCE=env) — แก้/ลบในหน้าเว็บไม่ได้ */
  managed_by_env: boolean;
  created_at: string | null;
  updated_at: string | null;
}

/** ผลการซิงค์รายชื่อ (POST /api-connections/{id}/sync, last_sync_result) */
export interface SyncResult {
  ok: boolean;
  error?: string;
  fetched: number;
  created: number;
  updated: number;
  disabled: number;
  reactivated: number;
  missing: number;
  skipped: number;
}

/** POST /api-connections/{id}/test */
export type ApiConnectionTest =
  | { ok: true; profile: { external_id: string; name: string; email: string | null; role_code: string | null; role: "manager" | "viewer" }; token_expires_in: number; has_refresh_token: boolean }
  | { ok: false; kind: string; message: string };

/** GET /audit-logs */
export interface AuditLog {
  /** สาขาของผู้ทำ */
  branch_name?: string | null;
  id: number;
  actor_id: number | null;
  actor_name: string | null;
  action: string;
  subject_type: string;
  subject_id: string | null;
  subject_name: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  ip: string | null;
  /** User-Agent ของผู้ทำ (ลงท้าย " [pwa]" = เปิดจากแอปที่ติดตั้ง) — แถวก่อนมีคอลัมน์นี้ = null */
  user_agent?: string | null;
  created_at: string;
}

/** GET /kpi/month — แถวในชีต KPI รายเดือน (ticket = ใบแจ้งงานที่รับแล้ว, work = กรอกเอง, holiday = วันหยุด) */
export interface KpiSheetRow {
  key: string;
  kind: "ticket" | "work" | "holiday";
  entry_id: number | null;
  ticket: { id: string; ticket_no: string; status: TicketStatus } | null;
  /** แถวของใบงานหลายวัน: วันที่เท่าไรจากทั้งหมด */
  day: { index: number; count: number } | null;
  work_date: string;
  requester: string | null;
  branch: string | null;
  service_type: string | null;
  details: string;
  assignee: string | null;
  solution: string | null;
  complexity: number;
  mark: number;
  completed_date: string | null;
  can_edit: boolean;
}

export interface KpiMonth {
  data: KpiSheetRow[];
  totals: { complexity: number; mark: number; rows: number };
  user: { id: number; name: string };
  month: string;
  service_types: { name: string; description: string }[];
  service_type_note: string;
  complexity_values: { value: number; mark: number }[];
}

/* ---------------------------------------------------------------- ปฏิทิน / การลา / วันหยุดบริษัท */

export const LEAVE_TYPES = ["sick", "personal", "vacation", "other"] as const;
/** โควตารายคนแก้ได้เฉพาะลาพักร้อน / ลาอื่นๆ (ลาป่วย / ลากิจ = ค่ามาตรฐานเท่ากันทุกคน) — ตรงกับ QUOTA_OVERRIDE_TYPES ของ API */
export const QUOTA_OVERRIDE_TYPES = ["vacation", "other"] as const;
export type LeaveType = (typeof LEAVE_TYPES)[number];
export const LEAVE_UNITS = ["full", "half_am", "half_pm", "hours"] as const;
export type LeaveUnit = (typeof LEAVE_UNITS)[number];
export const LEAVE_STATUSES = ["pending", "approved", "rejected", "cancelled"] as const;
export type LeaveStatus = (typeof LEAVE_STATUSES)[number];
/** แคบ → กว้าง: เฉพาะตัวเอง / แผนก / สาขา / ทั้งหมด */
export const CALENDAR_SCOPES = ["self", "department", "branch", "all"] as const;
export type CalendarScope = (typeof CALENDAR_SCOPES)[number];

export interface CalendarItem {
  id: string;
  kind: "leave" | "onsite" | "event" | "holiday";
  title: string;
  start: string;
  end: string;
  user: { id: number; name: string } | null;
  status?: LeaveStatus;
  leave?: { id: string; type: LeaveType; unit: LeaveUnit; start_time: string | null; end_time: string | null; days: number };
  ticket?: { id: string; ticket_no: string } | null;
  /** กิจกรรมที่ไม่รวมเสาร์-อาทิตย์: แถบนี้เป็นช่วงหนึ่ง — range = ช่วงวันเต็มของกิจกรรม */
  skip_weekends?: boolean;
  range?: { start: string; end: string };
  note?: string | null;
  all_company?: boolean;
  event_id?: number;
  can_edit?: boolean;
}

export interface CalendarMeta {
  max_scope: CalendarScope;
  scopes: CalendarScope[];
  can_manage: boolean;
  feed_token: string | null;
}

export interface LeaveBalance {
  type: LeaveType;
  quota: number | null;
  approved: number;
  pending: number;
  remaining: number | null;
}

export interface LeaveRequest {
  id: string;
  user: { id: number; name: string; department: string | null; branch: string | null };
  leave_type: LeaveType;
  unit: LeaveUnit;
  start_on: string;
  end_on: string;
  start_time: string | null;
  end_time: string | null;
  days: number;
  reason: string | null;
  approver: { id: number; name: string } | null;
  status: LeaveStatus;
  decided_at: string | null;
  decision_note: string | null;
  created_at: string | null;
  files: { id: number; name: string; mime: string | null; size: number | null }[];
  can_decide: boolean;
  can_cancel: boolean;
}

export interface LeaveOptions {
  types: LeaveType[];
  units: LeaveUnit[];
  approvers: { id: number; name: string }[];
  default_approver_id: number | null;
  /** org = ตำแหน่งสูงกว่าในแผนก/ฝ่ายเดียวกัน, route = ตามสายอนุมัติ */
  approver_source: "org" | "route";
  sick_cert_days: number;
  work_days: number[];
  balance: LeaveBalance[];
}

export interface LeaveSettings {
  quotas: Record<LeaveType, number | null>;
  sick_cert_days: number;
  work_days: number[];
}

export interface CompanyHoliday {
  id: number;
  date: string;
  name: string;
  calendar_id: number | null;
}

/** ไฟล์ประกาศวันหยุด (รูป / PDF) ของชุดปฏิทิน + ปี — ทุกคนกดดูได้ */
export interface HolidayAnnouncement {
  id: number;
  calendar_id: number;
  year: number;
  name: string;
  mime: string;
  size: number;
  uploaded_by: string | null;
  created_at: string | null;
}

/** ปฏิทินวันหยุดแต่ละชุด (เช่น กรุงเทพ / สาขา) — สาขาเลือกใช้ 1 ชุด, ไม่เลือก = ชุดตั้งต้น */
export interface HolidayCalendar {
  id: number;
  name: string;
  is_default: boolean;
  branches: { id: number; code: string; name: string }[];
}

/** ช่วงวันไปทำงานหน้างานของใบแจ้งงาน */
export interface TicketOnsite {
  id: number;
  start_on: string;
  end_on: string;
  note: string | null;
}

/* ---------------------------------------------------------------- ห้องประชุม */

/** แถวจำนวนที่นั่ง (เช่น ที่นั่งหลัก / ที่นั่งสำรอง) */
export interface MeetingSeat {
  label: string;
  count: number;
}

/** GET /meeting-rooms — รูป ≤ 4 รูป (is_primary = รูปหลัก) เปิดผ่าน /files/meeting-rooms/{id}/images/{imageId} */
export interface MeetingRoom {
  id: number;
  name: string;
  branch: { id: number; name: string } | null;
  location: string | null;
  room_no: string | null;
  description: string | null;
  seats: MeetingSeat[];
  capacity: number;
  is_active: boolean;
  sort_order: number;
  images: { id: number; is_primary: boolean }[];
  bookings_count?: number;
  /** จัดการห้องนี้ได้ (meeting.rooms + สาขาในขอบเขต) */
  can_manage?: boolean;
}

/** GET /meeting-bookings — วันเดียว + ช่วงเวลา "HH:MM" */
export interface MeetingBooking {
  id: string;
  room: { id: number; name: string };
  user: { id: number; name: string };
  department: string | null;
  title: string;
  attendees: number;
  purpose: string | null;
  equipment: string[];
  note: string | null;
  date: string;
  /** วันสุดท้าย (จองหลายวัน — ช่วงเวลาเดียวกันทุกวัน; วันเดียว = date) */
  end_date: string;
  start_time: string;
  end_time: string;
  status: "confirmed" | "cancelled";
  is_over: boolean;
  cancelled_at: string | null;
  created_at: string | null;
  updated_at: string | null;
  /** การจอง ZOOM ที่จองพร้อมห้องนี้ */
  zoom: { id: string; status: string } | null;
  can_edit: boolean;
  can_cancel: boolean;
  can_delete: boolean;
}

/* ---------------------------------------------------------------- จองรถ */

/** GET /vehicles — mileage = เลขไมล์ล่าสุด, รูปเปิดผ่าน /files/vehicles/{id}/images/{imageId} */
export interface Vehicle {
  id: number;
  name: string;
  plate_no: string | null;
  branch: { id: number; name: string } | null;
  seats: number;
  parking: string | null;
  description: string | null;
  mileage: number | null;
  is_active: boolean;
  sort_order: number;
  images: { id: number; is_primary: boolean }[];
  bookings_count?: number;
  /** ประเภทรถ / เชื้อเพลิง (ข้อมูล Drop Down vehicle_type / vehicle_fuel) */
  vehicle_type: string | null;
  fuel_type: string | null;
  /** จัดการรถคันนี้ได้ (vehicle.manage + สาขาในขอบเขต) */
  can_manage?: boolean;
  /** การจองที่ยังไม่จบ (GET /vehicles/:id ของผู้จัดการ — เตือนก่อนย้ายสาขา) */
  upcoming_bookings?: number;
}

/** GET /vehicle-bookings — หลายวันได้ (start_on + start_time ถึง end_on + end_time), vehicle = null คือรอผู้จัดคิวรถเลือกรถ */
/** จอง ZOOM (routes/zoom.ts) — ลิงก์ประชุมเห็นเฉพาะผู้จอง + ฝ่าย IT (zoom.manage) */
export interface ZoomBooking {
  id: string;
  title: string;
  details: string | null;
  user: { id: number; name: string };
  department: string | null;
  start_on: string;
  start_time: string;
  end_on: string;
  end_time: string;
  status: "pending" | "accepted" | "needs_change" | "confirmed" | "rejected" | "cancelled";
  is_over: boolean;
  assignee: { id: number; name: string } | null;
  accepted_at: string | null;
  meeting_link: string | null;
  /** ข้อความเชิญเต็มจาก ZOOM ที่ฝ่าย IT วาง */
  link_note: string | null;
  meeting_topic: string | null;
  meeting_id: string | null;
  passcode: string | null;
  /** บัญชี ZOOM ที่ฝ่าย IT ใช้ — ปฏิทินแสดงสีตามบัญชี */
  zoom_account: string | null;
  confirmed_by: string | null;
  confirmed_at: string | null;
  reject_reason: string | null;
  rejected_by: string | null;
  rejected_at: string | null;
  cancelled_at: string | null;
  ticket: { id: string; ticket_no: string; status: string } | null;
  /** ผู้จัดการ IT อนุมัติแล้ว: ชื่อ + ลายเซ็นที่ประทับลงใบงาน */
  head_approval: { name: string; at: string | null; signature_url: string | null } | null;
  /** จองมาพร้อมการจองห้องประชุม */
  from_meeting: boolean;
  created_at: string | null;
  updated_at: string | null;
  can_edit: boolean;
  can_cancel: boolean;
  can_acknowledge: boolean;
  /** ผู้จองกด "รับลิงก์ / คัดลอกข้อความเชิญ" ได้ (หลังฝ่าย IT ส่งลิงก์) */
  can_receive_link?: boolean;
  /** ผู้จองรับลิงก์แล้วเมื่อ (แก้ลิงก์ = ล้าง) */
  link_received_at?: string | null;
  can_accept: boolean;
  can_link: boolean;
  can_busy: boolean;
}

/** คนขับรถ (routes/vehicles.ts) — busy = ติดงานช่วงเวลาของการจองที่ถาม (?booking=) */
export interface VehicleDriver {
  id: number;
  name: string;
  nickname: string | null;
  branch: { id: number; name: string } | null;
  is_active: boolean;
  sort_order: number;
  bookings_count?: number;
  busy?: boolean;
  can_manage?: boolean;
}

export interface VehicleBooking {
  id: string;
  /** mileage = เลขไมล์ล่าสุดของคัน (เลขไมล์เริ่มต้นตอนบันทึก) */
  vehicle: { id: number; name: string; plate_no: string | null; mileage?: number | null } | null;
  /** สาขาที่ขอใช้รถ (ยังไม่ระบุรถ = ผู้จัดคิวของสาขานี้เลือกรถ) */
  branch: { id: number; name: string } | null;
  user: { id: number; name: string };
  department: string | null;
  details: string;
  passengers: number;
  purpose: string | null;
  extras: string[];
  note: string | null;
  start_on: string;
  start_time: string;
  end_on: string;
  end_time: string;
  start_mileage: number | null;
  end_mileage: number | null;
  /** pending = รอผู้จัดคิวรถอนุมัติ, rejected = ไม่อนุมัติ (reject_reason) */
  status: "pending" | "confirmed" | "rejected" | "cancelled";
  is_over: boolean;
  assigned_by: string | null;
  assigned_at: string | null;
  approved_by: string | null;
  approved_at: string | null;
  rejected_by: string | null;
  rejected_at: string | null;
  reject_reason: string | null;
  /** ผู้จองขอคนขับ (เลือกเพิ่มเติม "คนขับรถ") / คนขับที่ผู้จัดคิวเลือก */
  needs_driver: boolean;
  driver: { id: number; name: string; nickname: string | null } | null;
  /** ผู้ยกเลิก + เหตุผล (ผู้จัดคิวยกเลิกแทนผู้จอง) */
  cancelled_by: string | null;
  cancel_reason: string | null;
  /** ผู้จัดคิวยกเลิกการจองของคนอื่น = ต้องระบุเหตุผล */
  cancel_needs_reason: boolean;
  cancelled_at: string | null;
  created_at: string | null;
  updated_at: string | null;
  can_edit: boolean;
  can_cancel: boolean;
  can_delete: boolean;
  can_mileage: boolean;
  can_assign: boolean;
  /** ผู้จัดคิวรถของสาขานั้น — อนุมัติ / ไม่อนุมัติการจองที่รออนุมัติ */
  can_approve: boolean;
  /** ผู้จองเปลี่ยนรถได้ก่อนอนุมัติเท่านั้น (ผู้จัดคิวได้เสมอ) */
  can_change_vehicle: boolean;
  /** ถึงเวลาใช้รถแล้วแต่ผู้จองยังไม่คืนรถ (บันทึกเลขไมล์สิ้นสุด) */
  mileage_due: boolean;
  /** คืนรถ = บันทึกเลขไมล์สิ้นสุด (POST /vehicle-bookings/{id}/return) */
  returned_at: string | null;
  returned_by: string | null;
  can_return: boolean;
  /** อนุมัติแล้ว + เลยเวลาสิ้นสุด + ยังไม่คืนรถ = แถบแดงในปฏิทินถึงวันนี้ */
  is_overdue: boolean;
}

/** GET /vehicles/{id}/mileage — ประวัติเลขไมล์จากการจอง */
export interface VehicleMileageEntry {
  booking_id: string;
  start_on: string;
  start_time: string;
  end_on: string;
  end_time: string;
  start_mileage: number | null;
  end_mileage: number | null;
  distance: number | null;
  user_name: string;
  details: string;
}

/** ขอบเขตห้องประชุม / รถ ตามสาขา (GET /booking-scope/me) — branch = เฉพาะสาขาตัวเอง + ของที่ใช้ร่วมกัน */
export type BookingScope = "branch" | "all";
export type BookingKind = "meeting" | "vehicle";
export interface BookingScopeMeta {
  scope: BookingScope;
  /** สาขาของผู้ใช้ */
  branch_id: number | null;
  /** สาขาที่เลือกดูได้ (ขอบเขต all) */
  branches: { id: number; name: string }[];
}

/** GET /vehicles/:id/transfers — ประวัติการย้ายสาขา (null = ใช้ร่วมกันทุกสาขา) */
export interface VehicleTransfer {
  id: number;
  from: { id: number; name: string } | null;
  to: { id: number; name: string } | null;
  note: string | null;
  user_name: string;
  created_at: string | null;
}

/** ตัวเลือกสาขาในฟอร์มเพิ่มห้อง / รถ */
export interface BranchChoices {
  branches: { id: number; name: string }[];
  /** เลือก "ใช้ร่วมกันทุกสาขา" ได้ (ขอบเขต all) */
  allowShared: boolean;
  /** ค่าตั้งต้นตอนเพิ่ม = สาขาของผู้เพิ่ม */
  defaultId: number | null;
}

/** ยืมอุปกรณ์ IT — อุปกรณ์ = สินทรัพย์ที่เจ้าหน้าที่ IT ถือครอง (GET /loan-devices) */
export interface LoanDevice {
  id: number;
  asset_tag: string;
  name: string;
  category: string;
  brand: string | null;
  model: string | null;
  custodian: string | null;
  /** ยืมอยู่ตอนนี้ (ยังไม่คืน) */
  on_loan: { user: string; end_on: string; end_time: string; is_overdue: boolean; returning?: boolean } | null;
  /** ช่วงที่ติดยืม / จองไว้ (ตั้งแต่วันนี้) */
  busy?: { id: string; user: string; status: LoanStatus; start_on: string; start_time: string; end_on: string; end_time: string }[];
}

export type LoanStatus = "reserved" | "on_loan" | "return_requested" | "returned" | "cancelled";

/** อุปกรณ์เสริมที่ให้ยืมพร้อมเครื่อง (LOAN_ACCESSORIES ใน express/src/routes/loans.ts) */
export const LOAN_ACCESSORIES = ["wireless_mouse", "wired_mouse", "keyboard", "charger", "wifi_usb", "bag"] as const;
export type LoanAccessory = (typeof LOAN_ACCESSORIES)[number];

/** GET /loans — ขอยืม (reserved) → รับเครื่องแล้ว (on_loan) → รอยืนยันคืน (return_requested) → คืนแล้ว (returned) / ยกเลิก (cancelled) */
export interface Loan {
  id: string;
  /** null = เจ้าหน้าที่ IT ยังไม่เลือกเครื่อง */
  asset: { id: number; asset_tag: string; name: string; category: string } | null;
  accessories: LoanAccessory[];
  returned_accessories: LoanAccessory[];
  photos: { id: number; stage: "hand_out" | "return" }[];
  return_requested_at: string | null;
  can_request_return: boolean;
  user: { id: number; name: string };
  department: string | null;
  purpose: string;
  note: string | null;
  start_on: string;
  start_time: string;
  end_on: string;
  end_time: string;
  status: LoanStatus;
  is_overdue: boolean;
  handed_out_at: string | null;
  handed_out_by: string | null;
  returned_at: string | null;
  returned_by: string | null;
  return_note: string | null;
  cancelled_at: string | null;
  created_at: string | null;
  can_edit: boolean;
  can_cancel: boolean;
  can_hand_out: boolean;
  can_return: boolean;
}

/** ยืม VPN (GET /vpn-loans/mine, /vpn-loans/manage) — บัญชีจากคลังบัญชีหมวด VPN */
/** pending_approval = มอบบัญชีแล้ว รอผู้จัดการฝ่าย IT อนุมัติ */
export type VpnLoanStatus = "requested" | "pending_approval" | "active" | "renewal_requested" | "cancel_requested" | "ended" | "rejected" | "cancelled";

export interface VpnLoan {
  id: string;
  user: { id: number; name: string };
  department: string | null;
  purpose: string;
  requested_from: string | null;
  requested_until: string | null;
  status: VpnLoanStatus;
  account: { id: number; title: string; username: string | null; url: string | null } | null;
  assigned_by: string | null;
  assigned_at: string | null;
  start_on: string | null;
  expires_on: string | null;
  notify_days_before: number;
  /** วันที่เหลือ (0 = หมดวันนี้, ติดลบ = หมดแล้ว) — เฉพาะที่ถือบัญชีอยู่ */
  days_left: number | null;
  is_expired: boolean;
  is_expiring: boolean;
  renew_until: string | null;
  choice_reason: string | null;
  choice_at: string | null;
  ticket: { id: string; ticket_no: string; status: string } | null;
  ended_at: string | null;
  ended_by: string | null;
  end_note: string | null;
  created_at: string | null;
  approved_by: string | null;
  approved_at: string | null;
  /** ผู้ขอกด "ได้รับแล้ว" (ปิดใบแจ้งงาน) */
  received_at: string | null;
  /** เจ้าหน้าที่ IT เรียกคืนรหัสแล้ว */
  revoked_at: string | null;
  can_cancel: boolean;
  can_receive: boolean;
  can_choose: boolean;
  can_reveal: boolean;
  can_assign: boolean;
  can_approve: boolean;
  can_revoke: boolean;
  can_reject: boolean;
  can_edit: boolean;
  can_end: boolean;
}

/** GET /vpn-accounts — บัญชี VPN ในคลังบัญชี + ผู้ที่ใช้อยู่ */
export interface VpnAccount {
  id: number;
  title: string;
  username: string | null;
  expires_at: string | null;
  holder: string | null;
  holder_until: string | null;
}

/* ---------------- ตรวจสอบสิทธิ์ (/access-review) ---------------- */

/** ผู้ให้ / เวลาให้ / วันหมดอายุของการมอบรายคน */
interface AccessGrantMeta {
  expires_on: string | null;
  /** เลยวันหมดอายุแล้ว (มีผลเมื่อเปิดสวิตช์วันหมดอายุของสิทธิ์) */
  expired: boolean;
  granted_by: { id: number; name: string } | null;
  granted_at: string | null;
}

export interface GroupMember extends AccessGrantMeta {
  user: { id: number; name: string; email: string | null; role: Role; department: string | null; branch: string | null; is_active: boolean };
  can_edit: boolean;
}

/** GET /permission-groups/{key}/members */
export interface GroupMembersView {
  group: { key: string; name_th: string; name_en: string; is_system: boolean };
  members: GroupMember[];
  /** ผู้ที่อยู่กลุ่มนี้ตามตำแหน่ง (กลุ่มตามตำแหน่ง — อ่านอย่างเดียว) */
  role_members: { id: number; name: string; email: string | null; department: string | null; branch: string | null }[];
  can_manage: boolean;
  user_options: { id: number; name: string }[];
  expiry_enabled: boolean;
}

/** GET /access-exceptions — กลุ่มที่มอบเพิ่ม (group) / อนุญาต (allow) / ไม่อนุญาต (deny) รายคน */
export interface AccessException extends AccessGrantMeta {
  kind: "group" | "allow" | "deny";
  key: string;
  name_th: string;
  name_en: string;
  user: { id: number; name: string; email: string | null; role: Role; department: string | null; is_active: boolean };
  can_revoke: boolean;
}

/** นโยบายการใช้งานระบบที่ผู้ใช้ต้องยอมรับ (GET /policy — app_settings.system_policy + policy_groups) */
export interface PolicySection {
  title: string;
  body: string;
}
export type PolicyDisplay = "after_login" | "login";
export interface PolicyFile {
  id: number;
  name: string;
  mime: string;
  size: number;
  url: string;
}
/** หลายเรื่องที่ต้องยอมรับ: all = ครบทุกเรื่องในวันเดียว / daily = วันละ 1 เรื่องตามลำดับ */
export type PolicyPace = "all" | "daily";
/** ฉบับที่แสดงให้ผู้ใช้ของเรื่องหนึ่ง (GET /policy → data.items เรียงตามลำดับที่ให้ยอมรับ) */
export interface PolicyItem {
  group_id: number;
  version: number;
  title: string;
  sections: PolicySection[];
  updated_at: string | null;
  /** ไฟล์แนบท้ายประกาศ */
  files: PolicyFile[];
  /** วันเวลาที่ฉันยอมรับฉบับนี้ (null = ยังไม่ยอมรับ) */
  accepted_at: string | null;
  /** ฉบับที่ประกาศใช้ก่อนหน้าของเรื่องเดียวกัน — ไว้ดูย้อนหลังและเทียบหัวข้อที่เปลี่ยน */
  previous: PolicyPrevious | null;
}
export interface SystemPolicy {
  enabled: boolean;
  /** ให้ยอมรับที่ไหน: after_login = หน้ายอมรับหลังเข้าสู่ระบบ / login = ติ๊กยอมรับในหน้า login */
  display: PolicyDisplay;
  pace: PolicyPace;
  items: PolicyItem[];
}
/** GET /policy */
export interface PolicyOverview {
  data: SystemPolicy;
  /** เปิดใช้ + มีเรื่องที่แสดงอยู่ */
  active: boolean;
  /** ฉบับที่ต้องยอมรับตอนนี้ตามลำดับ (ว่าง = ใช้งานได้) */
  required: number[];
}
/** GET /policy/documents/{user} — เอกสารการยอมรับนโยบายของผู้ใช้ */
export interface PolicyDocument {
  user: { id: number; name: string; email: string | null; job_title: string | null; department: string | null; branch: string | null };
  version: number;
  title: string;
  sections: PolicySection[];
  /** null = ยังไม่เคยยอมรับ (แสดงฉบับปัจจุบัน ยังไม่มีตราชื่อ) */
  accepted_at: string | null;
  ip: string | null;
  /** ชื่อ-สกุลที่ประทับตอนยอมรับ */
  name_stamp: string | null;
  /** สำเนาลายเซ็น — null = ผู้ใช้ยังไม่มีลายเซ็น (เติมให้เองเมื่ออัปโหลด) */
  signature_url: string | null;
}
/** GET /policy/versions/{v}/acceptances */
export interface PolicyAcceptance {
  user: { id: number; name: string; email: string | null; type: "LOCAL" | "API"; branch: string | null; department: string | null; job_title: string | null };
  accepted_at: string | null;
  ip: string | null;
  /** ชื่อ-สกุลที่ประทับตอนยอมรับ */
  name_stamp: string | null;
}
export interface PolicyAcceptanceList {
  data: PolicyAcceptance[];
  version: number;
  title: string;
  accepted: number;
  total: number;
}
/** GET /policy/versions — นโยบายแต่ละฉบับ */
export interface PolicyVersion {
  version: number;
  /** เรื่องของนโยบาย — ฉบับที่คัดลอกมาอยู่เรื่องเดียวกัน */
  group_id: number;
  title: string;
  sections: PolicySection[];
  /** ฉบับที่แสดงให้ผู้ใช้ */
  is_default: boolean;
  /** เคยแสดงให้ผู้ใช้แล้ว (null = ร่าง) */
  published_at: string | null;
  created_at: string | null;
  updated_at: string | null;
  created_by: string | null;
  accepted: number;
  /** มีผู้ยอมรับแล้ว = แก้เนื้อหาและไฟล์แนบไม่ได้ */
  locked: boolean;
  files: PolicyFile[];
}
/** GET /policy/versions → groups — เรื่องของนโยบาย เรียงตามลำดับที่ให้ยอมรับ */
export interface PolicyGroup {
  id: number;
  sort_order: number;
  /** ฉบับที่แสดงให้ผู้ใช้ (null = ไม่แสดง) */
  current_version: number | null;
}
/** ฉบับที่ประกาศใช้ก่อนหน้าฉบับที่แสดงอยู่ (เรื่องเดียวกัน) */
export interface PolicyPrevious {
  version: number;
  title: string;
  sections: PolicySection[];
  published_at: string | null;
  files: PolicyFile[];
}
/** GET /policy/others — นโยบายอื่นๆ (เอกสารให้เปิดอ่าน) */
export interface OtherPolicy {
  id: number;
  title: string;
  description: string | null;
  /** หัวข้อ + รายละเอียด เหมือนนโยบายที่ต้องยอมรับ */
  sections: PolicySection[];
  sort_order: number;
  is_active: boolean;
  updated_at: string | null;
  files: PolicyFile[];
}

/** คลังความรู้ (GET /knowledge) — ขั้นตอนการแก้ไข = sections แบบนโยบาย, กลุ่มของปัญหา = ข้อมูล Drop Down knowledge_group */
export interface KnowledgeArticle {
  id: number;
  title: string;
  group_name: string | null;
  symptom: string | null;
  sections: PolicySection[];
  created_by: string | null;
  updated_by: string | null;
  created_at: string | null;
  updated_at: string | null;
  files: PolicyFile[];
}

/** ลำดับงานใบคำขอสิทธิ์พนักงานใหม่ */
export const ONBOARDING_STATUSES = ["submitted", "sent_to_it", "in_progress", "it_done", "completed"] as const;
export type OnboardingStatus = (typeof ONBOARDING_STATUSES)[number];

/** ช่องติ๊กข้อ 2 ของแบบฟอร์ม FM-HRM-03 ตามลำดับในกระดาษ */
export const ONBOARDING_ACCESS_KEYS = ["user_network", "intranet", "internet", "copier", "phone", "lan", "file_server"] as const;
export type OnboardingAccessKey = (typeof ONBOARDING_ACCESS_KEYS)[number];

/** แถวในตารางข้อ 3 (อุปกรณ์สำนักงาน เครื่องมือ เครื่องใช้) */
export interface OnboardingItem {
  name: string | null;
  asset_no: string | null;
  quantity: number | null;
  cost: number | null;
  usage: "shared" | "position" | null;
  note: "add" | "existing" | null;
}

/** สิทธิ์พนักงานใหม่ (GET /onboarding) — ใบคำขออุปกรณ์สำนักงานและสิทธิ์การเข้าถึงข้อมูลในระบบ เลขที่ FM-HRM-03-YYYY-NNNNN */
export interface OnboardingRequest {
  id: number;
  doc_no: string;
  employee_name: string;
  /** ชื่อ - สกุลภาษาอังกฤษ — แบบฟอร์มพิมพ์แสดงเหนือชื่อภาษาไทย */
  employee_name_en: string | null;
  position: string | null;
  department: string | null;
  branch: { id: number; name: string } | null;
  phone: string | null;
  work_start_date: string | null;
  access: { checks: Record<OnboardingAccessKey, boolean>; other: string | null; programs: (string | null)[] };
  items: OnboardingItem[];
  it_signed_on: string | null;
  dept_signed_on: string | null;
  hr_signed_on: string | null;
  receiver_signed_on: string | null;
  /** ใบแจ้งงานของใบเดิม (ก่อนเปลี่ยนเป็นทำในหน้านี้) — ใบใหม่ = null */
  ticket: { id: string; ticket_no: string; status: TicketStatus } | null;
  /** submitted = รอฝ่ายบุคคล, sent_to_it = รอฝ่าย IT รับงาน, in_progress = ฝ่าย IT ดำเนินการ, it_done = รอฝ่ายบุคคลรับงาน, completed = เสร็จสิ้น */
  status: OnboardingStatus;
  sent_by: string | null;
  sent_at: string | null;
  completed_at: string | null;
  /** ฝ่าย IT ผู้รับงาน (ได้แถว KPI เมื่อฝ่ายบุคคลรับงาน) */
  assignee: { id: number; name: string; job_title: string | null } | null;
  accepted_at: string | null;
  it_done_at: string | null;
  /** จำนวนแถวข้อมูลบัญชี — รายละเอียดเปิดดูด้วยรหัสเปิดดู (POST /credentials/reveal) */
  credentials_count: number;
  /** ผู้ใช้ IT-System ที่สร้างจากใบนี้ */
  created_user: { id: number; name: string } | null;
  kpi_recorded: boolean;
  can_edit: boolean;
  can_delete: boolean;
  /** ฝ่ายบุคคลส่งฝ่าย IT ได้ */
  can_send: boolean;
  /** ฝ่าย IT รับงานได้ */
  can_accept: boolean;
  /** ฝ่าย IT บันทึกข้อมูลบัญชีได้ */
  can_record: boolean;
  can_it_done: boolean;
  /** ฝ่ายบุคคลกดรับงานได้ (ฝ่าย IT แจ้งเสร็จแล้ว) */
  can_acknowledge: boolean;
  can_reveal: boolean;
  can_create_user: boolean;
  created_by: string | null;
  updated_by: string | null;
  created_at: string | null;
  updated_at: string | null;
}

/** แถวข้อมูลบัญชีที่ส่งกลับผู้แจ้ง — แถวแรก IT-System */
export interface OnboardingCredential {
  system: string;
  host: string | null;
  username: string | null;
  password: string | null;
  note: string | null;
}

/** ผลเปิดดูข้อมูลบัญชี (POST /onboarding/{id}/credentials/reveal) */
export interface OnboardingReveal {
  employee_name: string;
  employee_name_en: string | null;
  rows: OnboardingCredential[];
  it_staff: { name: string; job_title: string | null } | null;
}

/** การซิงค์ Fixed Assets จาก STEC SyteLine (GET /fixed-assets/settings) — ความลับอยู่ใน .env ของ API ไม่ส่งมา */
export interface FixedAssetSyncSettings {
  enabled: boolean;
  sites: string[];
  departments: string[];
  classes: string[];
  include_inactive: boolean;
  time: string;
  paths: { info: string };
  ready: boolean;
  connection: { configured: boolean; host: string | null; username: string | null; has_password: boolean };
  /** รหัสแผนก / หมวดที่พบในต้นทางรอบซิงค์ล่าสุด (รหัส → จำนวนรายการ) — null = ยังไม่เคยซิงค์สำเร็จ */
  source_codes: { at: string; departments: Record<string, number>; classes: Record<string, number> } | null;
  /** จำนวนข้อมูลที่ซิงค์แล้ว / ที่ผูกกับสินทรัพย์ในระบบแล้ว */
  synced: { total: number; linked: number };
}

export interface FixedAssetSyncSiteStats {
  fetched: number;
  inserted: number;
  updated: number;
  unchanged: number;
  missing: number;
  error?: string;
}

export interface FixedAssetSyncRun {
  id: number;
  trigger: "schedule" | "manual";
  status: "running" | "ok" | "partial" | "failed";
  stats: (Record<string, FixedAssetSyncSiteStats> & { _linked?: number }) | null;
  error: string | null;
  started_at: string;
  finished_at: string | null;
  triggered_by: string | null;
}

/** ผลดูก่อน / ผลผูกตามเลขที่ทรัพย์สิน (GET|POST /fixed-assets/auto-link) */
export interface FixedAssetAutoLink {
  total: number;
  by_rule: { number: number; old_number: number };
  /** เลขตรงสินทรัพย์มากกว่า 1 เครื่อง = ข้าม (ผูกด้วยมือ) */
  conflicts: number;
  /** ที่ผูกอยู่ตอนนี้ / ในนั้นผูกด้วยมือ (มีใน GET เท่านั้น) */
  linked?: number;
  manual?: number;
}

export interface FixedAssetConnectionTest {
  health: boolean;
  login: boolean;
  app_ids: number[] | null;
  error: string | null;
  status: number | null;
}

/** Fixed Asset จาก SyteLine (GET /fixed-assets) — สำเนาอ่านอย่างเดียว */
export interface FixedAsset {
  id: number;
  site: string;
  site_name: string | null;
  branch: { id: number; name: string | null } | null;
  fanum: string;
  description: string | null;
  fa_class: string | null;
  fa_dept: string | null;
  class_dept_desc: string | null;
  fa_type: string | null;
  fa_status: string | null;
  fa_location: string | null;
  acquired_on: string | null;
  depr_start_on: string | null;
  disposed_on: string | null;
  acq_cost: number | null;
  accum_depr: number | null;
  nbv: number | null;
  salvage: number | null;
  depr_method: string | null;
  depr_rate: number | null;
  useful_life: number | null;
  as_of: string;
  missing_since: string | null;
  first_synced_at: string;
  synced_at: string;
  changed_at: string | null;
  link_source: "auto" | "manual" | null;
  linked_by: string | null;
  /** จาก Fixed assets info (ข้อ 3.27) */
  end_user: string | null;
  serial: string | null;
  /** recorddate ของ SyteLine (YYYY-MM-DD) */
  record_date: string | null;
  mfg: string | null;
  asset: { id: string; asset_tag: string; cpu_tag: string | null; name: string | null; status: string | null } | null;
}

export type FixedAssetTab = "all" | "unlinked" | "disposed_active" | "missing";

export interface FixedAssetList {
  data: FixedAsset[];
  meta: {
    current_page: number;
    last_page: number;
    total: number;
    from: number | null;
    to: number | null;
    counts: { unlinked: number; disposed_active: number; missing: number };
    options: { sites: string[]; classes: string[]; departments: string[]; statuses: string[] };
    last_sync: { status: string; started_at: string; finished_at: string | null } | null;
    can_link: boolean;
  };
}

export interface FixedAssetAssetOption {
  id: string;
  asset_tag: string;
  cpu_tag: string | null;
  name: string;
  status: string;
}

/** ผู้รับที่ผู้ส่งเลือก (ไว้แสดงผล — ผู้รับจริงคำนวณที่ API ตอนส่ง) */
export interface MessageAudience {
  users: { id: number; name: string }[];
  departments: string[];
  divisions: string[];
  branches: { id: number; name: string }[];
  groups: { key: string; name_th: string; name_en: string }[];
}

/** แถวในกล่องข้อความ (1 แถวต่อเรื่อง) — GET /messages */
export interface MessageThreadSummary {
  id: string;
  subject: string | null;
  sender: { id: number; name: string } | null;
  last: { id: string; sender: { id: number; name: string } | null; body: string; preview: string; created_at: string | null };
  unread: number;
  audience: MessageAudience | null;
  recipient_count: number | null;
  read_count: number | null;
}

/** ทั้งเรื่อง — GET /messages/{uuid} */
export interface MessageThread {
  id: string;
  subject: string | null;
  audience: MessageAudience | null;
  messages: {
    id: string;
    sender: { id: number; name: string } | null;
    body: string;
    created_at: string | null;
    mine: boolean;
    can_reply: boolean;
    recipients: { id: number; name: string; read_at: string | null }[] | null;
    recipient_count: number | null;
  }[];
}

/** ตัวเลือกผู้รับแบบกลุ่ม (messages.broadcast) — GET /messages/options */
export interface MessageOptions {
  departments: { name: string; count: number }[];
  divisions: { name: string; count: number }[];
  branches: { id: number; name: string; count: number }[];
  groups: { key: string; name: string; count: number }[];
}
