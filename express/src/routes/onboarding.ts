import { Router, type Request } from "express";
import { randomBytes } from "node:crypto";
import { exec, first, insert, likeEscape, lockNamed, select, transaction, update } from "../db.js";
import { config } from "../config.js";
import { authorize, HttpError, notFound, ValidationError } from "../lib/errors.js";
import { decryptString, encryptString } from "../lib/laravel-crypt.js";
import { dateOnly, iso, nowDb } from "../lib/time.js";
import { trans } from "../lib/i18n.js";
import { exists, makeHash, validate, verifyHash } from "../lib/validator.js";
import { me } from "../http.js";
import { can, type UserRow } from "../models/user.js";
import { audit } from "../services/audit.js";
import { completeOnboarding, notifyOnboarding, ONBOARDING_STATUSES, onboardingCounts } from "../services/onboarding-workflow.js";
import { assertCanReveal } from "../services/secret-guard.js";
import { createUserFromInput } from "./users.js";

/**
 * สิทธิ์พนักงานใหม่ — ใบคำขออุปกรณ์สำนักงานและสิทธิ์การเข้าถึงข้อมูลในระบบ (แบบฟอร์มกระดาษ FM-HRM-03)
 * เก็บตามช่องของแบบฟอร์ม: 1. ข้อมูลพนักงาน (+ ชื่อภาษาอังกฤษ) / 2. สิทธิ์การเข้าถึง (access — โปรแกรมสำเร็จรูปช่องแรก = IT-System บังคับ)
 *   / 3. อุปกรณ์สำนักงาน (items) / วันที่ช่องลงนาม
 * ลำดับงาน (services/onboarding-workflow.ts) — ทำในหน้านี้ทั้งหมด ไม่เปิดใบแจ้งงาน:
 *   ผู้แจ้งบันทึก (submitted) → ฝ่ายบุคคลตรวจ/แก้/ส่งฝ่าย IT (sent_to_it) → ฝ่าย IT รับงาน (in_progress) + บันทึกข้อมูลบัญชี
 *   → ฝ่าย IT แจ้งเสร็จ (it_done) → ฝ่ายบุคคลรับงาน (completed + แถว KPI ของผู้รับงาน) → แจ้งผู้แจ้ง
 * ข้อมูลบัญชีที่ส่งกลับผู้แจ้ง = แถว { system, host, username, password, note } (แถวแรก IT-System บังคับ) เข้ารหัส APP_KEY
 *   เปิดดูด้วยรหัสเปิดดู (≥ 4 ตัว, bcrypt) ที่ฝ่าย IT ตั้ง — ผิด 5 ครั้ง = ล็อก 15 นาที, audit ทุกครั้ง
 * สิทธิ์: onboarding.create = แจ้ง + เห็นใบของตัวเอง, onboarding.view = เห็นทุกใบ, onboarding.manage = ฝ่ายบุคคล, onboarding.it = ฝ่าย IT
 *   GET    /onboarding?search=&status=    meta.counts = งานรอฉัน (onboardingCounts — ตัวเลขแท็บ / เมนู)
 *   GET    /onboarding/{id}
 *   POST   /onboarding                    เลขที่ FM-HRM-03-YYYY-NNNNN (เริ่ม 00001 ใหม่ทุกปี)
 *   PUT    /onboarding/{id}
 *   DELETE /onboarding/{id}               soft delete (เลขที่เดิมไม่นำกลับมาใช้)
 *   POST   /onboarding/{id}/send          ฝ่ายบุคคลส่งฝ่าย IT
 *   POST   /onboarding/{id}/accept        ฝ่าย IT รับงาน
 *   PUT    /onboarding/{id}/credentials   ฝ่าย IT บันทึกแถวข้อมูลบัญชี + รหัสเปิดดู { rows[], view_password? }
 *   POST   /onboarding/{id}/credentials/reveal { password }  เปิดดูข้อมูลบัญชี (ผู้แจ้ง / ฝ่ายบุคคล / ฝ่าย IT / ผู้ดูทั้งหมด)
 *   POST   /onboarding/{id}/it-done       ฝ่าย IT แจ้งเสร็จ
 *   POST   /onboarding/{id}/acknowledge   ฝ่ายบุคคลรับงาน → completed + KPI
 *   POST   /onboarding/{id}/create-user { email, role? }  สร้างผู้ใช้ IT-System จากแถว IT-System (users.create — กติกาเดียวกับ POST /users)
 */
export const onboardingRoutes = Router();

/** รหัสแบบฟอร์ม — ส่วนหน้าของเลขที่เอกสาร (รูปแบบเดียวกับ FM-ITR-01 ของใบแจ้งงาน) */
export const ONBOARDING_NO_PREFIX = "FM-HRM-03";
/** ช่องติ๊กข้อ 2 ตามลำดับในแบบฟอร์ม (คอลัมน์ซ้าย → ขวา) */
export const ACCESS_KEYS = ["user_network", "intranet", "internet", "copier", "phone", "lan", "file_server"] as const;
export const PROGRAM_SLOTS = 3;
/** โปรแกรมสำเร็จรูปที่บังคับ (ช่องแรก) + ระบบแถวแรกของข้อมูลบัญชี */
export const IT_SYSTEM = "IT-System";
export const MAX_ITEMS = 20;
export const MAX_CREDENTIALS = 20;
const USAGES = ["shared", "position"] as const;
const NOTES = ["add", "existing"] as const;
const VIEW_MAX_FAILURES = 5;
const VIEW_LOCK_MINUTES = 15;

interface Row {
  id: number;
  doc_no: string;
  status: string;
  employee_name: string;
  employee_name_en: string | null;
  position: string | null;
  department: string | null;
  branch_id: number | null;
  branch_name: string | null;
  phone: string | null;
  work_start_date: string | null;
  access: unknown;
  items: unknown;
  it_signed_on: string | null;
  dept_signed_on: string | null;
  hr_signed_on: string | null;
  receiver_signed_on: string | null;
  ticket_id: number | null;
  ticket_uuid: string | null;
  ticket_no: string | null;
  ticket_status: string | null;
  sent_by_name: string | null;
  sent_at: string | null;
  completed_at: string | null;
  assignee_id: number | null;
  assignee_name: string | null;
  assignee_job_title: string | null;
  accepted_at: string | null;
  it_done_at: string | null;
  credentials: string | null;
  view_password: string | null;
  view_failures: number;
  view_locked_until: string | null;
  created_user_id: number | null;
  created_user_name: string | null;
  kpi_entry_id: number | null;
  created_by: number | null;
  created_at: string | null;
  updated_at: string | null;
  created_by_name: string | null;
  updated_by_name: string | null;
}

interface Access {
  checks: Record<(typeof ACCESS_KEYS)[number], boolean>;
  other: string | null;
  programs: (string | null)[];
}
interface Item {
  name: string | null;
  asset_no: string | null;
  quantity: number | null;
  cost: number | null;
  usage: (typeof USAGES)[number] | null;
  note: (typeof NOTES)[number] | null;
}
/** แถวข้อมูลบัญชีที่ส่งกลับผู้แจ้ง เช่น File Server (192.168.0.248) / Username / Password / (Change password next log on) */
interface Credential {
  system: string;
  host: string | null;
  username: string | null;
  password: string | null;
  note: string | null;
}

const manages = (req: Request) => can(me(req), "onboarding.manage");
const views = (req: Request) => manages(req) || can(me(req), "onboarding.view");
const creates = (req: Request) => manages(req) || can(me(req), "onboarding.create");
const itStaff = (req: Request) => can(me(req), "onboarding.it");
/** เปิดหน้า/รายการได้: ผู้แจ้ง (ใบของตัวเอง) / ผู้ดูทั้งหมด / ฝ่ายบุคคล / ฝ่าย IT (ใบที่ส่งถึง IT แล้ว) */
const enters = (req: Request) => views(req) || creates(req) || itStaff(req);
const isOwner = (r: Row, u: UserRow) => r.created_by !== null && Number(r.created_by) === Number(u.id);
const AT_IT = ["sent_to_it", "in_progress", "it_done", "completed"];

/** ปุ่มตามขั้น */
function flags(r: Row, u: UserRow) {
  const hr = can(u, "onboarding.manage");
  const it = can(u, "onboarding.it");
  const ownDraft = isOwner(r, u) && r.status === "submitted" && can(u, "onboarding.create");
  const mine = r.assignee_id !== null && Number(r.assignee_id) === Number(u.id);
  const hasCreds = Boolean(r.credentials);
  // ฝ่าย IT ผู้รับงาน (หรือผู้มีสิทธิ์ IT คนอื่นเมื่อยังไม่มีผู้รับ) บันทึกข้อมูลบัญชีได้จนกว่าฝ่ายบุคคลรับงาน
  const record = it && (r.status === "in_progress" || r.status === "it_done") && (mine || !r.assignee_id);
  return {
    can_edit: (hr && r.status !== "completed") || ownDraft,
    can_delete: (hr && r.status !== "completed") || ownDraft,
    can_send: hr && r.status === "submitted",
    can_accept: it && r.status === "sent_to_it" && !r.ticket_id,
    can_record: record,
    can_it_done: record && r.status === "in_progress" && hasCreds,
    can_acknowledge: hr && r.status === "it_done",
    can_reveal: hasCreds && (isOwner(r, u) || hr || it || can(u, "onboarding.view")),
    can_create_user: hasCreds && !r.created_user_id && can(u, "users.create") && (it || hr) && r.status !== "submitted",
  };
}

const SELECT = `SELECT o.*, b.name AS branch_name, cu.name AS created_by_name, uu.name AS updated_by_name, su.name AS sent_by_name,
    au.name AS assignee_name, au.job_title AS assignee_job_title, nu.name AS created_user_name,
    t.uuid AS ticket_uuid, t.ticket_no, t.status AS ticket_status
  FROM onboarding_requests o
  LEFT JOIN it_tickets t ON t.id = o.ticket_id
  LEFT JOIN branches b ON b.id = o.branch_id
  LEFT JOIN users cu ON cu.id = o.created_by
  LEFT JOIN users uu ON uu.id = o.updated_by
  LEFT JOIN users su ON su.id = o.sent_by
  LEFT JOIN users au ON au.id = o.assignee_id
  LEFT JOIN users nu ON nu.id = o.created_user_id`;

const parse = (v: unknown): unknown => (typeof v === "string" ? JSON.parse(v) : v);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v.trim() : null);
const num = (v: unknown): number | null => (v === null || v === undefined || v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : null);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : v && typeof v === "object" ? Object.values(v) : []);

function accessOf(v: unknown): Access {
  const a = (parse(v) ?? {}) as Record<string, unknown>;
  const checks = Object.fromEntries(ACCESS_KEYS.map((k) => [k, Boolean((a.checks as Record<string, unknown> | undefined)?.[k])])) as Access["checks"];
  const programs = Array.isArray(a.programs) ? a.programs : [];
  return { checks, other: str(a.other), programs: Array.from({ length: PROGRAM_SLOTS }, (_, i) => str(programs[i])) };
}

/** โปรแกรมสำเร็จรูปช่องแรก = IT-System เสมอ (ใช้งานโปรแกรมนี้ทุกคน) — ช่องที่เหลือตามที่กรอก ไม่ซ้ำ IT-System */
function withItSystem(a: Access): Access {
  const rest = a.programs.filter((p): p is string => Boolean(p) && p!.toLowerCase() !== IT_SYSTEM.toLowerCase()).slice(0, PROGRAM_SLOTS - 1);
  return { ...a, programs: [IT_SYSTEM, ...rest, ...Array(PROGRAM_SLOTS - 1 - rest.length).fill(null)] };
}

function itemsOf(v: unknown): Item[] {
  const rows = parse(v);
  return (Array.isArray(rows) ? rows : []).map((r: Record<string, unknown>) => ({
    name: str(r.name),
    asset_no: str(r.asset_no),
    quantity: num(r.quantity),
    cost: num(r.cost),
    usage: USAGES.includes(r.usage as never) ? (r.usage as Item["usage"]) : null,
    note: NOTES.includes(r.note as never) ? (r.note as Item["note"]) : null,
  }));
}

const credentialsOf = (r: Row): Credential[] => (r.credentials ? (JSON.parse(decryptString(r.credentials)) as Credential[]) : []);

const json = (r: Row, u: UserRow) => ({
  id: Number(r.id),
  doc_no: r.doc_no,
  status: r.status,
  sent_by: r.sent_by_name,
  sent_at: iso(r.sent_at),
  completed_at: iso(r.completed_at),
  assignee: r.assignee_id ? { id: Number(r.assignee_id), name: r.assignee_name ?? "", job_title: r.assignee_job_title } : null,
  accepted_at: iso(r.accepted_at),
  it_done_at: iso(r.it_done_at),
  // ข้อมูลบัญชีส่งเฉพาะจำนวนแถว + ชื่อระบบ — รายละเอียดต้องเปิดด้วยรหัสเปิดดู
  credentials_count: r.credentials ? credentialsOf(r).length : 0,
  created_user: r.created_user_id ? { id: Number(r.created_user_id), name: r.created_user_name ?? "" } : null,
  kpi_recorded: Boolean(r.kpi_entry_id),
  ...flags(r, u),
  employee_name: r.employee_name,
  employee_name_en: r.employee_name_en,
  position: r.position,
  department: r.department,
  branch: r.branch_id ? { id: Number(r.branch_id), name: r.branch_name ?? "" } : null,
  phone: r.phone,
  work_start_date: dateOnly(r.work_start_date),
  access: accessOf(r.access),
  items: itemsOf(r.items),
  it_signed_on: dateOnly(r.it_signed_on),
  dept_signed_on: dateOnly(r.dept_signed_on),
  hr_signed_on: dateOnly(r.hr_signed_on),
  receiver_signed_on: dateOnly(r.receiver_signed_on),
  // ใบเดิมที่เคยเปิดใบแจ้งงาน (ก่อนเปลี่ยนเป็นทำในหน้านี้)
  ticket: r.ticket_id && r.ticket_uuid ? { id: r.ticket_uuid, ticket_no: r.ticket_no, status: r.ticket_status } : null,
  created_by: r.created_by_name,
  updated_by: r.updated_by_name,
  created_at: iso(r.created_at),
  updated_at: iso(r.updated_at ?? r.created_at),
});

/** ใบคำขอตาม id — ผู้แจ้งเห็นเฉพาะใบของตัวเอง, ฝ่าย IT เห็นใบที่ส่งถึง IT แล้ว (ใบอื่น = 404) */
async function findRow(req: Request): Promise<Row> {
  const row = /^\d+$/.test(String(req.params.id)) ? await first<Row>(`${SELECT} WHERE o.id = ? AND o.deleted_at IS NULL`, [Number(req.params.id)]) : null;
  const u = me(req);
  if (!row || !(views(req) || (creates(req) && isOwner(row, u)) || (itStaff(req) && AT_IT.includes(row.status)))) throw notFound();
  return row;
}

const reload = async (req: Request, id: number) => json((await first<Row>(`${SELECT} WHERE o.id = ?`, [id]))!, me(req));
const wrongStatus = (req: Request) => new ValidationError({ status: [trans(req.locale, "eam.onboarding.wrong_status")] });
const notice = (r: Row) => ({ id: Number(r.id), doc_no: r.doc_no, employee_name: r.employee_name, created_by: r.created_by });

/** เลขที่เอกสารถัดไป FM-HRM-03-YYYY-NNNNN — เรียกภายใน transaction (ล็อกตามชื่อกันเลขซ้ำ), นับรวมใบที่ลบแล้ว */
async function nextDocNo(): Promise<string> {
  const prefix = `${ONBOARDING_NO_PREFIX}-${new Date().getUTCFullYear()}-`;
  await lockNamed("onboarding_requests.doc_no");
  const last = await first<{ doc_no: string }>("SELECT doc_no FROM onboarding_requests WHERE doc_no LIKE ? ORDER BY doc_no DESC LIMIT 1", [`${likeEscape(prefix)}%`]);
  const seq = last ? Number(last.doc_no.slice(prefix.length)) || 0 : 0;
  return prefix + String(seq + 1).padStart(5, "0");
}

onboardingRoutes.get("/onboarding", async (req, res) => {
  authorize(enters(req));
  const u = me(req);
  const where = ["o.deleted_at IS NULL"];
  const params: unknown[] = [];
  // ผู้แจ้ง = ใบของตัวเอง, ฝ่าย IT = + ใบที่ส่งถึง IT แล้ว
  if (!views(req)) {
    const parts: string[] = [];
    if (creates(req)) {
      parts.push("o.created_by = ?");
      params.push(u.id);
    }
    if (itStaff(req)) parts.push(`o.status IN ('${AT_IT.join("','")}')`);
    where.push(`(${parts.join(" OR ")})`);
  }
  const status = typeof req.query.status === "string" && (ONBOARDING_STATUSES as readonly string[]).includes(req.query.status) ? req.query.status : null;
  if (status) {
    where.push("o.status = ?");
    params.push(status);
  }
  // แยกคำด้วยช่องว่าง — ทุกคำต้องพบที่เลขที่ / ชื่อ / ตำแหน่ง / แผนก / สาขา / รายการสินทรัพย์
  const words = (typeof req.query.search === "string" ? req.query.search : "").trim().split(/\s+/).filter(Boolean).slice(0, 8);
  for (const w of words) {
    const like = `%${likeEscape(w)}%`;
    where.push("(o.doc_no LIKE ? OR o.employee_name LIKE ? OR o.employee_name_en LIKE ? OR o.position LIKE ? OR o.department LIKE ? OR b.name LIKE ? OR CAST(o.items AS CHAR) LIKE ?)");
    params.push(like, like, like, like, like, like, like);
  }
  const rows = await select<Row>(`${SELECT} WHERE ${where.join(" AND ")} ORDER BY o.id DESC LIMIT 500`, params);
  res.json({ data: rows.map((r) => json(r, u)), meta: { can_manage: manages(req), can_create: creates(req), can_it: itStaff(req), counts: await onboardingCounts(u) } });
});

onboardingRoutes.get("/onboarding/:id", async (req, res) => {
  authorize(enters(req));
  res.json({ data: json(await findRow(req), me(req)), meta: { can_manage: manages(req) } });
});

const validated = (req: Request) =>
  validate(
    req.input,
    {
      employee_name: ["required", "string", "max:200"],
      employee_name_en: ["nullable", "string", "max:200"],
      position: ["nullable", "string", "max:150"],
      department: ["nullable", "string", "max:150"],
      branch_id: ["nullable", "integer", exists("branches")],
      phone: ["nullable", "string", "max:50"],
      work_start_date: ["nullable", "date"],
      access: ["nullable", "array"],
      ...Object.fromEntries(ACCESS_KEYS.map((k) => [`access.checks.${k}`, ["nullable", "boolean"]])),
      "access.other": ["nullable", "string", "max:200"],
      "access.programs": ["nullable", "array", `max:${PROGRAM_SLOTS}`],
      "access.programs.*": ["nullable", "string", "max:100"],
      items: ["nullable", "array", `max:${MAX_ITEMS}`],
      "items.*.name": ["nullable", "string", "max:200"],
      "items.*.asset_no": ["nullable", "string", "max:100"],
      "items.*.quantity": ["nullable", "integer", "min:1", "max:9999"],
      "items.*.cost": ["nullable", "numeric", "min:0", "max:999999999"],
      "items.*.usage": ["nullable", `in:${USAGES.join(",")}`],
      "items.*.note": ["nullable", `in:${NOTES.join(",")}`],
      it_signed_on: ["nullable", "date"],
      dept_signed_on: ["nullable", "date"],
      hr_signed_on: ["nullable", "date"],
      receiver_signed_on: ["nullable", "date"],
    },
    { locale: req.locale },
  );

const values = (data: Record<string, unknown>) => ({
  employee_name: String(data.employee_name).trim(),
  employee_name_en: str(data.employee_name_en),
  position: str(data.position),
  department: str(data.department),
  branch_id: num(data.branch_id),
  phone: str(data.phone),
  work_start_date: str(data.work_start_date),
  access: JSON.stringify(withItSystem(accessOf(data.access ?? {}))),
  // ข้อ 3 ไม่บังคับกรอก — แถวที่ว่างทุกช่องไม่เก็บ
  items: JSON.stringify(itemsOf(list(data.items)).filter((i) => i.name || i.asset_no || i.quantity !== null || i.cost !== null || i.usage || i.note)),
  it_signed_on: str(data.it_signed_on),
  dept_signed_on: str(data.dept_signed_on),
  hr_signed_on: str(data.hr_signed_on),
  receiver_signed_on: str(data.receiver_signed_on),
  updated_at: nowDb(),
});

onboardingRoutes.post("/onboarding", async (req, res) => {
  authorize(creates(req));
  const u = me(req);
  const data = await validated(req);
  const v = values(data);
  const { id, docNo } = await transaction(async () => {
    const no = await nextDocNo();
    return { id: await insert("onboarding_requests", { ...v, doc_no: no, status: "submitted", created_by: u.id, updated_by: u.id, created_at: nowDb() }), docNo: no };
  });
  await audit(req, { action: "onboarding.created", subjectType: "onboarding_request", subjectId: id, after: { doc_no: docNo, employee_name: v.employee_name } });
  // ขั้น 1 → ฝ่ายบุคคล
  await notifyOnboarding({ id, doc_no: docNo, employee_name: v.employee_name, created_by: u.id }, "submitted", { id: u.id, name: u.name });
  res.status(201).json({ data: await reload(req, id) });
});

onboardingRoutes.put("/onboarding/:id", async (req, res) => {
  authorize(enters(req));
  const row = await findRow(req);
  authorize(flags(row, me(req)).can_edit);
  const data = await validated(req);
  const v = values(data);
  await update("onboarding_requests", { ...v, updated_by: me(req).id }, "id = ?", [row.id]);
  await audit(req, { action: "onboarding.updated", subjectType: "onboarding_request", subjectId: Number(row.id), before: { employee_name: row.employee_name }, after: { doc_no: row.doc_no, employee_name: v.employee_name } });
  res.json({ data: await reload(req, Number(row.id)) });
});

onboardingRoutes.delete("/onboarding/:id", async (req, res) => {
  authorize(enters(req));
  const row = await findRow(req);
  authorize(flags(row, me(req)).can_delete);
  await update("onboarding_requests", { deleted_at: nowDb(), updated_by: me(req).id }, "id = ?", [row.id]);
  await audit(req, { action: "onboarding.deleted", subjectType: "onboarding_request", subjectId: Number(row.id), before: { doc_no: row.doc_no, employee_name: row.employee_name } });
  res.status(204).end();
});

/** ขั้น 2: ฝ่ายบุคคลส่งฝ่าย IT → แจ้งฝ่าย IT + ผู้แจ้ง */
onboardingRoutes.post("/onboarding/:id/send", async (req, res) => {
  authorize(manages(req));
  const row = await findRow(req);
  if (row.status !== "submitted") throw new ValidationError({ status: [trans(req.locale, "eam.onboarding.already_sent")] });
  const u = me(req);
  const now = nowDb();
  await update("onboarding_requests", { status: "sent_to_it", sent_by: u.id, sent_at: now, updated_at: now }, "id = ? AND status = 'submitted'", [row.id]);
  await audit(req, { action: "onboarding.sent", subjectType: "onboarding_request", subjectId: Number(row.id), after: { doc_no: row.doc_no } });
  await notifyOnboarding(notice(row), "sent_it", { id: u.id, name: u.name });
  await notifyOnboarding(notice(row), "sent", { id: u.id, name: u.name });
  res.json({ data: await reload(req, Number(row.id)) });
});

/** ขั้น 3: ฝ่าย IT รับงาน */
onboardingRoutes.post("/onboarding/:id/accept", async (req, res) => {
  authorize(itStaff(req));
  const row = await findRow(req);
  if (!flags(row, me(req)).can_accept) throw wrongStatus(req);
  const now = nowDb();
  await update("onboarding_requests", { status: "in_progress", assignee_id: me(req).id, accepted_at: now, updated_at: now }, "id = ? AND status = 'sent_to_it'", [row.id]);
  await audit(req, { action: "onboarding.accepted", subjectType: "onboarding_request", subjectId: Number(row.id), after: { doc_no: row.doc_no } });
  res.json({ data: await reload(req, Number(row.id)) });
});

/** ขั้น 3: ฝ่าย IT บันทึกแถวข้อมูลบัญชี (แถวแรก IT-System บังคับ) + รหัสเปิดดู (ครั้งแรกบังคับ, ครั้งต่อไปไม่ส่ง = คงเดิม) */
onboardingRoutes.put("/onboarding/:id/credentials", async (req, res) => {
  authorize(itStaff(req));
  const row = await findRow(req);
  if (!flags(row, me(req)).can_record) throw wrongStatus(req);
  const data = await validate(
    req.input,
    {
      rows: ["required", "array", "min:1", `max:${MAX_CREDENTIALS}`],
      "rows.*.system": ["required", "string", "max:100"],
      "rows.*.host": ["nullable", "string", "max:200"],
      "rows.*.username": ["nullable", "string", "max:200"],
      "rows.*.password": ["nullable", "string", "max:200"],
      "rows.*.note": ["nullable", "string", "max:300"],
      view_password: [row.view_password ? "nullable" : "required", "string", "min:4", "max:100"],
    },
    { locale: req.locale },
  );
  const rows: Credential[] = list(data.rows).map((r) => {
    const x = r as Record<string, unknown>;
    return { system: String(x.system).trim(), host: str(x.host), username: str(x.username), password: typeof x.password === "string" && x.password !== "" ? x.password : null, note: str(x.note) };
  });
  // แถวแรก = IT-System พร้อมชื่อผู้ใช้ + รหัสผ่าน (ผู้ใช้ทุกคนต้องเข้าโปรแกรมนี้)
  if (rows[0].system.toLowerCase() !== IT_SYSTEM.toLowerCase() || !rows[0].username || !rows[0].password) {
    throw new ValidationError({ "rows.0.system": [trans(req.locale, "eam.onboarding.it_system_required")] });
  }
  rows[0].system = IT_SYSTEM;
  const viewPassword = str(data.view_password);
  await update(
    "onboarding_requests",
    {
      credentials: encryptString(JSON.stringify(rows)),
      ...(viewPassword ? { view_password: makeHash(viewPassword, config.bcryptRounds), view_failures: 0, view_locked_until: null } : {}),
      // ยังไม่มีผู้รับงาน (เช่น ผู้มีสิทธิ์ IT อีกคนบันทึก) = ผู้บันทึกเป็นผู้รับงาน
      ...(row.assignee_id ? {} : { assignee_id: me(req).id, accepted_at: nowDb() }),
      updated_at: nowDb(),
    },
    "id = ?",
    [row.id],
  );
  // ไม่เก็บรหัสผ่านใน audit — เก็บแค่ชื่อระบบ
  await audit(req, { action: "onboarding.credentials_saved", subjectType: "onboarding_request", subjectId: Number(row.id), after: { systems: rows.map((r) => r.system), view_password_changed: Boolean(viewPassword) } });
  res.json({ data: await reload(req, Number(row.id)) });
});

/** เปิดดูข้อมูลบัญชีด้วยรหัสเปิดดู — ผิดครบ 5 ครั้ง = ล็อก 15 นาที, audit ทุกครั้ง */
onboardingRoutes.post("/onboarding/:id/credentials/reveal", async (req, res) => {
  authorize(enters(req));
  const row = await findRow(req);
  const u = me(req);
  if (!flags(row, u).can_reveal || !row.view_password) throw new ValidationError({ password: [trans(req.locale, "eam.onboarding.no_credentials")] });
  // ข้อจำกัด IP ตามการตั้งค่าเปิดดูข้อมูลลับ (ใช้รหัสเปิดดูแทนการยืนยันตัวตนซ้ำ)
  await assertCanReveal(req, { reauth: false });
  if (row.view_locked_until && new Date(`${row.view_locked_until.replace(" ", "T")}Z`) > new Date()) {
    throw new HttpError(429, trans(req.locale, "eam.onboarding.view_locked", { time: row.view_locked_until.slice(11, 16) }));
  }
  const data = await validate(req.input, { password: ["required", "string", "max:100"] }, { locale: req.locale });
  if (!verifyHash(String(data.password), row.view_password)) {
    const failures = Number(row.view_failures ?? 0) + 1;
    const lock = failures >= VIEW_MAX_FAILURES;
    await exec(
      `UPDATE onboarding_requests SET view_failures = ?, view_locked_until = ${lock ? `DATE_ADD(UTC_TIMESTAMP(), INTERVAL ${VIEW_LOCK_MINUTES} MINUTE)` : "view_locked_until"} WHERE id = ?`,
      [lock ? 0 : failures, row.id],
    );
    await audit(req, { action: "onboarding.credentials_reveal_failed", subjectType: "onboarding_request", subjectId: Number(row.id), after: { doc_no: row.doc_no, locked: lock } });
    throw new ValidationError({ password: [trans(req.locale, "eam.onboarding.view_password_wrong")] });
  }
  if (row.view_failures) await update("onboarding_requests", { view_failures: 0 }, "id = ?", [row.id]);
  await audit(req, { action: "onboarding.credentials_revealed", subjectType: "onboarding_request", subjectId: Number(row.id), after: { doc_no: row.doc_no } });
  res.json({
    data: {
      employee_name: row.employee_name,
      employee_name_en: row.employee_name_en,
      rows: credentialsOf(row),
      it_staff: row.assignee_id ? { name: row.assignee_name ?? "", job_title: row.assignee_job_title } : null,
    },
  });
});

/** ขั้น 4: ฝ่าย IT แจ้งเสร็จ → แจ้งฝ่ายบุคคล */
onboardingRoutes.post("/onboarding/:id/it-done", async (req, res) => {
  authorize(itStaff(req));
  const row = await findRow(req);
  if (!flags(row, me(req)).can_it_done) throw wrongStatus(req);
  const now = nowDb();
  await update("onboarding_requests", { status: "it_done", it_done_at: now, updated_at: now }, "id = ? AND status = 'in_progress'", [row.id]);
  await audit(req, { action: "onboarding.it_done", subjectType: "onboarding_request", subjectId: Number(row.id), after: { doc_no: row.doc_no } });
  const u = me(req);
  await notifyOnboarding(notice(row), "it_done", { id: u.id, name: u.name });
  res.json({ data: await reload(req, Number(row.id)) });
});

/** ขั้น 5: ฝ่ายบุคคลรับงาน → completed + แถว KPI ของผู้รับงาน + แจ้งผู้แจ้ง */
onboardingRoutes.post("/onboarding/:id/acknowledge", async (req, res) => {
  authorize(manages(req));
  const row = await findRow(req);
  if (!flags(row, me(req)).can_acknowledge) throw wrongStatus(req);
  const u = me(req);
  await completeOnboarding(
    { ...notice(row), assignee_id: row.assignee_id ? Number(row.assignee_id) : null, it_done_at: row.it_done_at, branch_name: row.branch_name, requester_name: row.created_by_name },
    { id: u.id, name: u.name },
  );
  await audit(req, { action: "onboarding.completed", subjectType: "onboarding_request", subjectId: Number(row.id), after: { doc_no: row.doc_no, assignee_id: row.assignee_id } });
  res.json({ data: await reload(req, Number(row.id)) });
});

/** สร้างผู้ใช้ IT-System จากแถว IT-System (ชื่อผู้ใช้ + รหัสผ่าน) + ข้อมูลพนักงาน — กติกาเดียวกับ POST /users (บังคับเปลี่ยนรหัสผ่านเมื่อเข้าระบบ) */
onboardingRoutes.post("/onboarding/:id/create-user", async (req, res) => {
  authorize(itStaff(req) || manages(req));
  const row = await findRow(req);
  if (!row.credentials) throw new ValidationError({ email: [trans(req.locale, "eam.onboarding.no_credentials")] });
  if (row.created_user_id) throw new ValidationError({ email: [trans(req.locale, "eam.onboarding.user_exists")] });
  const it = credentialsOf(row)[0];
  const input = req.input as Record<string, unknown>;
  req.input = {
    name: row.employee_name,
    email: input.email,
    username: it.username,
    password: it.password,
    password_confirmation: it.password,
    role: typeof input.role === "string" && input.role ? input.role : "viewer",
    job_title: row.position,
    department: row.department,
    ...(row.branch_id ? { branch_id: Number(row.branch_id) } : {}),
    must_change_password: true,
    is_active: true,
  };
  const userId = await createUserFromInput(req);
  await update("onboarding_requests", { created_user_id: userId, updated_at: nowDb() }, "id = ?", [row.id]);
  await audit(req, { action: "onboarding.user_created", subjectType: "onboarding_request", subjectId: Number(row.id), after: { doc_no: row.doc_no, user_id: userId } });
  res.status(201).json({ data: await reload(req, Number(row.id)) });
});

/** สุ่มรหัสเปิดดู 8 ตัว (ไม่มีตัวที่สับสน 0/O/1/l) — หน้าเว็บสุ่มเองได้ด้วย endpoint นี้ไม่จำเป็น */
export const randomViewPassword = () => {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  return Array.from(randomBytes(8), (b) => chars[b % chars.length]).join("");
};
