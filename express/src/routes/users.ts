import { normalizeIp } from "../lib/client.js";
import { Router, type Request } from "express";
import { config } from "../config.js";
import { exec, first, insert, likeEscape, scalar, select, transaction, update } from "../db.js";
import { authorize, forbidden, notFound, ValidationError } from "../lib/errors.js";
import { trans } from "../lib/i18n.js";
import { iso, nowDb } from "../lib/time.js";
import { activePolicies } from "../services/system-policy.js";
import { deleteUserTokens } from "../lib/tokens.js";
import { bool, exists, int, makeHash, notIn, password, unique, validate, regex } from "../lib/validator.js";
import { me, pageParam, paginated, simplePaginated } from "../http.js";
import { can, findUser, hasHistory, isSuperAdmin, ROLES, type UserRow } from "../models/user.js";
import { deactivateSignature } from "../services/signatures.js";
import { disableTwoFactor, twoFactorRequiredFor } from "../services/two-factor.js";
import { grantError, groupKeys, lastLocalSuperAdmin, notifyAccessChange, roleChangeError } from "../services/access-control.js";
import { audit } from "../services/audit.js";
import { canFor, scopeOf, scopeWhere } from "../services/manage-scope.js";
import { inactiveLockStatus, loginLockedMinutes, passwordChangedNow, passwordSetByAdmin } from "../services/password-policy.js";
import { userResource } from "../resources.js";

/** UserController — ตัวเลือกผู้ถือครอง (admin/manager) และจัดการผู้ใช้ (users.create / update / delete) */
export const userRoutes = Router();

/** จัดการผู้ใช้ได้ (หน้าจัดการ / ดูรายละเอียด) */
const editsUsers = (u: UserRow) => can(u, "users.create") || can(u, "users.update") || can(u, "users.delete");
/** สิทธิ์จัดการผู้ใช้ — ขอบเขตตามสาขาต่อกลุ่ม (services/manage-scope.ts) */
const USER_KEYS = ["users.update", "users.create", "users.delete"] as const;

/** เงื่อนไข SQL ผู้ใช้ที่จัดการได้ (กว้างสุดของ users.create / update / delete ที่มี) */
async function manageableWhere(actor: UserRow): Promise<{ sql: string; params: unknown[] }> {
  const parts = await Promise.all(USER_KEYS.map((k) => scopeWhere(actor, k, "u.branch_id")));
  return parts.find((p) => p.sql === "1 = 1") ?? parts.find((p) => p.sql !== "1 = 0") ?? { sql: "1 = 0", params: [] };
}

/** ผู้ใช้นี้อยู่ในขอบเขตการจัดการ (สาขา) ของสิทธิ์ key — ไม่อยู่ = 404 (เหมือนไม่มีผู้ใช้นี้) */
async function assertInScope(actor: UserRow, target: UserRow, key: (typeof USER_KEYS)[number]) {
  if (actor.id !== target.id && !(await canFor(actor, key, target.branch_id))) throw notFound();
}

/** แก้บัญชีผู้ดูแลระบบ (super_admin) ได้เฉพาะผู้ดูแลระบบ */
const superAdminTarget = (actor: UserRow, target: UserRow) => target.id !== actor.id && target.role === "super_admin" && !isSuperAdmin(actor);

const ORG_FIELDS = ["job_title", "branch_id", "department", "division", "supervisor_id", "is_it_staff", "is_it_head", "is_it_manager", "approval_route_id"] as const;

/** branch + supervisor + จำนวนสินทรัพย์ที่ถือครอง (ไม่นับที่ถูกลบ) */
const MANAGED_SELECT = `u.*, (SELECT MAX(pa.version) FROM policy_acceptances pa WHERE pa.user_id = u.id) AS policy_version,
  (SELECT pa.accepted_at FROM policy_acceptances pa WHERE pa.user_id = u.id ORDER BY pa.version DESC LIMIT 1) AS policy_accepted_at, b.id AS b_id, b.name AS b_name, s.id AS s_id, s.name AS s_name,
  (SELECT COUNT(*) FROM assets a WHERE a.custodian_id = u.id AND a.deleted_at IS NULL) AS custodian_assets_count,
  (SELECT us.id FROM user_signatures us WHERE us.user_id = u.id AND us.is_active = true LIMIT 1) AS active_signature_id`;
const MANAGED_JOINS = `LEFT JOIN branches b ON b.id = u.branch_id AND b.deleted_at IS NULL
  LEFT JOIN users s ON s.id = u.supervisor_id`;

type ManagedRow = UserRow & { b_id: number | null; b_name: string; s_id: number | null; s_name: string; custodian_assets_count: number; active_signature_id: number | null; policy_version: number | null; policy_accepted_at: string | null };

const managed = (r: ManagedRow, viewerId?: number) =>
  userResource(r, {
    branch: r.b_id ? { id: r.b_id, name: r.b_name } : null,
    supervisor: r.s_id ? { id: r.s_id, name: r.s_name } : null,
    custodian_assets_count: Number(r.custodian_assets_count),
    signature_id: r.active_signature_id === null ? null : Number(r.active_signature_id),
  }, viewerId);

async function loadManaged(id: number): Promise<ManagedRow> {
  const row = await first<ManagedRow>(`SELECT ${MANAGED_SELECT} FROM users u ${MANAGED_JOINS} WHERE u.id = ?`, [id]);
  if (!row) throw notFound();
  return row;
}

function searchWhere(term: unknown): { sql: string; params: unknown[] } {
  const t = String(term ?? "").trim();
  if (!t) return { sql: "1 = 1", params: [] };
  const esc = likeEscape(t);
  return { sql: "(u.name LIKE ? OR u.email LIKE ? OR u.username LIKE ?)", params: [`%${esc}%`, `${esc}%`, `${esc}%`] };
}

const routeUser = async (req: Request): Promise<UserRow> => {
  const id = /^\d+$/.test(String(req.params.id)) ? Number(req.params.id) : NaN;
  const user = Number.isNaN(id) ? null : await findUser(id);
  if (!user) throw notFound();
  return user;
};

/**
 * GET /users?search=&per_page=20 — ผู้ใช้ที่ active สำหรับเลือกผู้ถือครอง (simplePaginate)
 * GET /users?manage=1&search=&role=&status=active|inactive&page= — หน้าจัดการผู้ใช้ (admin)
 */
userRoutes.get("/users", async (req, res) => {
  const u = me(req);
  const page = pageParam(req);

  if (bool(req.query.manage)) {
    authorize(editsUsers(u));
    const f = await validate(
      req.input,
      {
        search: ["nullable", "string", "max:100"],
        role: ["nullable", `in:${ROLES.join(",")}`],
        status: ["nullable", "in:active,inactive"],
        per_page: ["nullable", "integer", "min:1", "max:100"],
      },
      { locale: req.locale },
    );
    const perPage = int(f.per_page) ?? 25;
    const s = searchWhere(f.search);
    const where = [s.sql];
    const params = [...s.params];
    if (f.role) (where.push("u.role = ?"), params.push(f.role));
    if (f.status) (where.push("u.is_active = ?"), params.push(f.status === "active"));
    // HR / ผู้ดูแลประจำสาขา (ขอบเขตสาขาตัวเอง) เห็นเฉพาะผู้ใช้ในสาขาตัวเอง
    const scope = await manageableWhere(u);
    where.push(scope.sql);
    params.push(...scope.params);
    const whereSql = where.join(" AND ");

    const total = Number(await scalar(`SELECT COUNT(*) FROM users u WHERE ${whereSql}`, params));
    const rows = await select<ManagedRow>(
      `SELECT ${MANAGED_SELECT} FROM users u ${MANAGED_JOINS} WHERE ${whereSql} ORDER BY u.name, u.id LIMIT ? OFFSET ?`,
      [...params, perPage, (page - 1) * perPage],
    );
    // การยอมรับนโยบายของแต่ละคน (คอลัมน์หน้าผู้ใช้ — กดเปิดเอกสารได้)
    // accepted = ยอมรับครบทุกเรื่องที่แสดงอยู่, outdated = ยังไม่ครบ (ยอมรับฉบับเก่า / ยังเหลือบางเรื่อง)
    const active = (await activePolicies()).map((a) => a.version);
    const acceptedRows =
      active.length && rows.length
        ? await select<{ user_id: number; n: number }>("SELECT user_id, COUNT(*) AS n FROM policy_acceptances WHERE user_id IN (?) AND version IN (?) GROUP BY user_id", [rows.map((r) => r.id), active])
        : [];
    const acceptedCount = new Map(acceptedRows.map((a) => [Number(a.user_id), Number(a.n)]));
    const policyStatus = (r: ManagedRow) => {
      if (r.policy_version === null) return active.length ? "pending" : "none";
      return active.length && (acceptedCount.get(Number(r.id)) ?? 0) < active.length ? "outdated" : "accepted";
    };
    return res.json(paginated(req, rows.map((r) => ({ ...managed(r, u.id), policy_status: policyStatus(r), policy_accepted_at: iso(r.policy_accepted_at) })), total, page, perPage));
  }

  // ผู้จัดการสินทรัพย์ (ผู้ถือครอง) และฝ่าย IT (ผู้ใช้ของการติดตั้ง license)
  authorize(can(u, "users.search"));
  const f = await validate(
    req.input,
    { search: ["nullable", "string", "max:100"], per_page: ["nullable", "integer", "min:1", "max:50"] },
    { locale: req.locale },
  );
  const perPage = int(f.per_page) ?? 20;
  const s = searchWhere(f.search);
  // ดึงเกิน 1 แถวเพื่อรู้ว่ามีหน้าถัดไป (simplePaginate ไม่นับ total)
  // ผู้ใช้ทั้ง LOCAL และ API — department ใช้เติมแผนกในทะเบียนคอมพิวเตอร์เมื่อเลือกชื่อผู้ใช้งาน
  const rows = await select<{ id: number; name: string; email: string | null; department: string | null; type: string }>(
    `SELECT u.id, u.name, u.email, u.department, u."type" FROM users u WHERE ${s.sql} AND u.is_active = true ORDER BY u.name, u.id LIMIT ? OFFSET ?`,
    [...s.params, perPage + 1, (page - 1) * perPage],
  );
  res.json(
    simplePaginated(req, rows.map((r) => ({ id: r.id, name: r.name, email: r.email, department: r.department, type: r.type })), page, perPage, (f.per_page as string | null) ?? 20),
  );
});

userRoutes.get("/users/:id", async (req, res) => {
  const target = await routeUser(req);
  const u = me(req);
  authorize(editsUsers(u) || u.id === target.id);
  if (u.id !== target.id) {
    const inScope = await Promise.all(USER_KEYS.map((k) => canFor(u, k, target.branch_id)));
    if (!inScope.some(Boolean)) throw notFound();
  }
  const inactive = await inactiveLockStatus(target);
  // เข้าระบบล่าสุดจาก IP / เบราว์เซอร์ไหน (บันทึกการเข้าสู่ระบบ — super_admin มีแถว auth.super_admin_login แทน)
  const lastLogin = editsUsers(u)
    ? await first<{ ip: string | null; user_agent: string | null }>(
        "SELECT ip, user_agent FROM audit_logs WHERE subject_type = 'user' AND subject_id = ? AND action IN ('auth.login', 'auth.super_admin_login') ORDER BY id DESC LIMIT 1",
        [String(target.id)],
      )
    : null;
  res.json({
    data: managed(await loadManaged(target.id), u.id),
    meta: {
      can_delete: !(await hasHistory(target.id)),
      two_factor_required: await twoFactorRequiredFor(target),
      // ประวัติการเข้าสู่ระบบ (หน้าแก้ไขผู้ใช้) — เฉพาะผู้จัดการผู้ใช้
      ...(editsUsers(u)
        ? {
            login_activity: {
              last_login_at: iso(target.last_login_at ?? null),
              last_login_ip: normalizeIp(lastLogin?.ip),
              last_login_agent: lastLogin?.user_agent ?? null,
              failures: Number(target.login_failures ?? 0),
              last_failed_at: iso(target.last_login_failed_at ?? null),
              last_locked_at: iso(target.last_locked_at ?? null),
              last_lock_reason: target.last_lock_reason ?? null,
              last_lock_attempts: target.last_lock_attempts ?? null,
              inactive_locked: inactive.locked,
              inactive_locked_at: inactive.locked ? inactive.lockedAt : null,
            },
          }
        : {}),
    },
  });
});

/**
 * UserRequest: ตรวจสิทธิ์ก่อน validate (ไม่มีสิทธิ์ได้ 403 ทันที)
 * ตำแหน่ง = การมอบสิทธิ์: ต้องมี access.assign และผ่านกติกาการมอบ (services/access-control.ts) — ผู้ใช้ใหม่ตำแหน่งพนักงานไม่ต้อง
 */
async function validatedUser(req: Request, target: UserRow | null) {
  const actor = me(req);
  if (!can(actor, target ? "users.update" : "users.create")) throw forbidden();
  if (target && superAdminTarget(actor, target)) throw forbidden();
  if (target) await assertInScope(actor, target, "users.update");
  // ขอบเขตสาขาตัวเอง: ผู้ใช้ที่เพิ่ม/แก้ต้องอยู่สาขาของผู้ทำ (ย้ายไปสาขาอื่นไม่ได้)
  const branchOnly = (await scopeOf(actor, target ? "users.update" : "users.create")) === "branch";
  const s = target ? ["sometimes"] : [];
  const input = req.input;
  // API User: อีเมลว่างได้ (ต้นทางไม่ส่งมา), ไม่มีรหัสผ่าน — ตำแหน่งได้ทุกระดับเหมือนผู้ใช้ LOCAL (กำหนดในโปรแกรม IT)
  const isApi = target?.type === "API";
  return validate(
    input,
    {
      name: [...s, "required", "string", "max:255"],
      email: [...s, isApi ? "nullable" : "required", "string", "email", "max:255", unique("users", "email", target?.id)],
      // ชื่อผู้ใช้สำหรับ login: a-z 0-9 . _ - (ไม่มี @), ห้ามซ้ำแบบไม่สนตัวพิมพ์
      username: ["sometimes", "nullable", "string", "min:3", "max:50", regex(/^[A-Za-z0-9._-]+$/), unique("users", "username", target?.id)],
      role: [...s, "required", `in:${ROLES.join(",")}`],
      is_active: ["sometimes", "boolean"],
      // ต้องกรอกยืนยันรหัสผ่าน (password_confirmation) ให้ตรงกัน
      password: [target ? "nullable" : "required", "string", "confirmed", password(8, { letters: true, numbers: true })],
      must_change_password: ["sometimes", "boolean"],
      branch_id: ["sometimes", "nullable", "integer", exists("branches", "id", "deleted_at IS NULL")],
      job_title: ["sometimes", "nullable", "string", "max:100"],
      department: ["sometimes", "nullable", "string", "max:100"],
      division: ["sometimes", "nullable", "string", "max:100"],
      supervisor_id: ["sometimes", "nullable", "integer", exists("users", "id", "is_active = true"), notIn(target ? [target.id] : [])],
      is_it_staff: ["sometimes", "boolean"],
      is_it_head: ["sometimes", "boolean"],
      is_it_manager: ["sometimes", "boolean"],
      approval_route_id: ["sometimes", "nullable", "integer", exists("approval_routes", "id")],
    },
    {
      locale: req.locale,
      // กันล็อกตัวเองออกจากระบบ: ห้ามเปลี่ยนตำแหน่งหรือปิดใช้งานบัญชีตัวเอง / ต้องเหลือ super_admin บัญชี LOCAL อย่างน้อย 1 คน
      after: async ({ errors }) => {
        if (isApi && typeof input.password === "string" && input.password !== "") errors.add("password", trans(req.locale, "eam.access.api_no_password"));
        if (branchOnly && "branch_id" in input && Number(input.branch_id) !== Number(actor.branch_id)) errors.add("branch_id", trans(req.locale, "eam.user.branch_scope"));
        if (target && target.id === actor.id) {
          if ("role" in input && input.role !== target.role) errors.add("role", trans(req.locale, "eam.user.self_lock"));
          if ("is_active" in input && !bool(input.is_active)) errors.add("is_active", trans(req.locale, "eam.user.self_lock"));
          return;
        }
        if ("role" in input && typeof input.role === "string" && (ROLES as readonly string[]).includes(input.role)) {
          const e = await roleChangeError(actor, target, input.role, req.locale);
          if (e) errors.add("role", e);
        }
        // กลุ่มงานเพิ่มเติมตอนสร้างผู้ใช้ (กลุ่มที่สร้างเอง) — กติกาเดียวกับหน้าสิทธิ์รายคน
        const groups = target ? [] : newUserGroups(input);
        if (groups.length) {
          if (!can(actor, "access.assign")) errors.add("groups", trans(req.locale, "eam.access.role_needs_assign"));
          else {
            const found = await select<{ key: string }>('SELECT "key" FROM permission_groups WHERE "key" IN (?) AND is_system = false', [groups]);
            if (found.length !== groups.length) errors.add("groups", trans(req.locale, "eam.access.invalid_group"));
            else {
              const e = grantError(actor, (await Promise.all(groups.map(groupKeys))).flat(), req.locale);
              if (e) errors.add("groups", e);
            }
          }
        }
        if (target && "is_active" in input && !bool(input.is_active) && (await lastLocalSuperAdmin(target))) errors.add("is_active", trans(req.locale, "eam.access.last_super_admin"));
      },
    },
  );
}

/** input.groups ตอนสร้างผู้ใช้ → key กลุ่มที่ไม่ซ้ำ */
function newUserGroups(input: Record<string, unknown>): string[] {
  return Array.isArray(input.groups) ? [...new Set(input.groups.filter((g): g is string => typeof g === "string" && g !== ""))] : [];
}

function orgColumns(data: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const key of ORG_FIELDS) {
    if (!(key in data)) continue;
    const v = data[key];
    out[key] = key === "branch_id" || key === "supervisor_id" || key === "approval_route_id" ? int(v) : key.startsWith("is_") ? bool(v) : v;
  }
  return out;
}

userRoutes.post("/users", async (req, res) => {
  const id = await createUserFromInput(req);
  res.status(201).json({ data: managed(await loadManaged(id), me(req).id) });
});

/**
 * สร้างผู้ใช้จาก req.input (กติกาเดียวกับ POST /users: validate / ขอบเขตสาขา / กลุ่มงาน / audit / แจ้งเปลี่ยนสิทธิ์)
 * — ใช้ซ้ำที่ปุ่ม "เพิ่มผู้ใช้ IT-System" ของใบคำขอสิทธิ์พนักงานใหม่ (validatedUser ตรวจ users.create ให้)
 */
export async function createUserFromInput(req: Request): Promise<number> {
  const data = await validatedUser(req, null);
  // ขอบเขตสาขาตัวเอง + ไม่ได้เลือกสาขา = สาขาของผู้เพิ่ม
  if (!("branch_id" in data) && (await scopeOf(me(req), "users.create")) === "branch") data.branch_id = me(req).branch_id;
  const now = nowDb();
  const id = await insert("users", {
    name: data.name,
    email: String(data.email).toLowerCase(),
    username: data.username ? String(data.username).trim() : null,
    role: data.role,
    is_active: "is_active" in req.input ? bool(req.input.is_active) : true,
    password: makeHash(String(data.password), config.bcryptRounds),
    // เปิดบังคับเปลี่ยนรหัสผ่านครั้งแรก = ผู้ใช้ใหม่ต้องตั้งรหัสผ่านเองตอนเข้าสู่ระบบ
    ...(await passwordSetByAdmin()),
    // ผู้ดูแลติ๊กให้ตั้งรหัสผ่านใหม่เมื่อเข้าระบบ
    password_change_forced: bool(req.input.must_change_password),
    ...orgColumns(data),
    created_at: now,
    updated_at: now,
  });
  const groups = newUserGroups(req.input);
  for (const key of groups) {
    await exec("INSERT INTO user_groups (user_id, group_key, expires_on, created_by, created_at) VALUES (?, ?, NULL, ?, ?)", [id, key, me(req).id, now]);
  }
  if (groups.length) await audit(req, { action: "user.permissions_updated", subjectType: "user", subjectId: id, after: { role: data.role, groups } });
  if (data.role !== "viewer" || groups.length) {
    await audit(req, { action: "user.access_updated", subjectType: "user", subjectId: id, after: { role: data.role } });
    await notifyAccessChange(req, "user", { id, name: String(data.name) }, { role: data.role });
  }
  return id;
}

/** ปิดใช้งาน หรือรีเซ็ตรหัสผ่าน → เพิกถอน token ทุกอุปกรณ์ของผู้ใช้นั้นทันที */
async function updateUser(req: Request, res: import("express").Response) {
  const target = await routeUser(req);
  const data = await validatedUser(req, target);

  await transaction(async () => {
    const changes: Record<string, unknown> = { ...orgColumns(data) };
    if ("name" in data) changes.name = data.name;
    if ("username" in data) changes.username = data.username ? String(data.username).trim() : null;
    if ("email" in data) changes.email = data.email === null ? null : String(data.email).toLowerCase();
    if ("role" in data) changes.role = data.role;
    if ("is_active" in data) changes.is_active = bool(data.is_active);
    const newPassword = target.type === "LOCAL" && typeof req.input.password === "string" && req.input.password !== "";
    // รีเซ็ตรหัสผ่าน = เริ่มนับวันหมดอายุใหม่ + ปลดล็อกการ login
    // รีเซ็ตให้ผู้อื่น = ต้องเปลี่ยนเองตอนเข้าสู่ระบบ (ถ้าเปิดนโยบาย) / แก้ของตัวเอง = ไม่ต้อง
    const changed = target.id === me(req).id ? passwordChangedNow() : { ...(await passwordSetByAdmin()), password_change_forced: bool(req.input.must_change_password) };
    // ตั้งรหัสผ่านใหม่ให้ = ปลดล็อกทั้งจากรหัสผิดและจากไม่เข้าระบบ
    if (newPassword) Object.assign(changes, { password: makeHash(req.input.password, config.bcryptRounds), ...changed, login_failures: 0, login_locked_until: null, inactive_unlocked_at: nowDb() });

    if (Object.keys(changes).length) await update("users", { ...changes, updated_at: nowDb() }, "id = ?", [target.id]);

    const deactivated = "is_active" in changes && changes.is_active === false && target.is_active;
    if (newPassword || deactivated) await deleteUserTokens(target.id);
  });

  // บันทึกการเปลี่ยนสิทธิ์ (บทบาท / สถานะ / สิทธิ์ฝ่าย IT)
  const fresh = (await findUser(target.id))!;
  const pick = (u: UserRow) => ({ role: u.role, is_active: Boolean(u.is_active), is_it_staff: Boolean(u.is_it_staff), is_it_head: Boolean(u.is_it_head), is_it_manager: Boolean(u.is_it_manager) });
  if (JSON.stringify(pick(target)) !== JSON.stringify(pick(fresh))) {
    await audit(req, { action: "user.access_updated", subjectType: "user", subjectId: target.id, before: pick(target), after: pick(fresh) });
    if (target.role !== fresh.role) await notifyAccessChange(req, "user", { id: target.id, name: fresh.name }, { role: fresh.role });
  }

  res.json({ data: managed(await loadManaged(target.id), me(req).id) });
}

userRoutes.put("/users/:id", updateUser);
userRoutes.patch("/users/:id", updateUser);

/** ลบได้เฉพาะผู้ใช้ที่ไม่มีประวัติในระบบ — ถ้ามี ให้ปิดใช้งานแทน */
userRoutes.delete("/users/:id", async (req, res) => {
  const target = await routeUser(req);
  const u = me(req);
  authorize(can(u, "users.delete") && !superAdminTarget(u, target));
  await assertInScope(u, target, "users.delete");
  if (u.id === target.id) throw ValidationError.withMessages({ user: trans(req.locale, "eam.user.self_delete") });
  if (await lastLocalSuperAdmin(target)) throw ValidationError.withMessages({ user: trans(req.locale, "eam.access.last_super_admin") });
  if (await hasHistory(target.id)) throw ValidationError.withMessages({ user: trans(req.locale, "eam.user.has_history") });

  await transaction(async () => {
    await deleteUserTokens(target.id);
    await exec("DELETE FROM users WHERE id = ?", [target.id]);
  });
  res.status(204).end();
});

/**
 * DELETE /users/{id}/2fa — รีเซ็ตการยืนยันตัวตน 2 ขั้นให้ผู้ใช้ที่ทำโทรศัพท์หาย (ผู้ดูแลระบบสูงสุด: access.manage)
 * ตัดทุก session ของผู้ใช้นั้นด้วย — ถ้าถูกบังคับ 2FA จะต้องตั้งใหม่ตอน login ครั้งถัดไป
 */
userRoutes.delete("/users/:id/2fa", async (req, res) => {
  const target = await routeUser(req);
  authorize(can(me(req), "access.manage"));
  if (!target.two_factor_confirmed_at && !target.two_factor_secret) throw notFound();
  await disableTwoFactor(target.id);
  await deleteUserTokens(target.id);
  await audit(req, { action: "two_factor.reset", subjectType: "user", subjectId: target.id });
  res.status(204).end();
});

/** DELETE /users/{id}/login-lock — ปลดล็อกบัญชีที่ถูกล็อกเพราะ login ผิดหลายครั้ง หรือไม่เข้าระบบนาน (users.unlock — ตั้งต้น admin ขึ้นไป) */
userRoutes.delete("/users/:id/login-lock", async (req, res) => {
  const target = await routeUser(req);
  authorize(can(me(req), "users.unlock") && !superAdminTarget(me(req), target));
  await assertInScope(me(req), target, "users.update");
  const inactive = await inactiveLockStatus(target);
  if (!loginLockedMinutes(target) && !Number(target.login_failures ?? 0) && !inactive.locked) throw notFound();
  await update("users", { login_failures: 0, login_locked_until: null, inactive_unlocked_at: nowDb() }, "id = ?", [target.id]);
  await audit(req, { action: "auth.unlocked", subjectType: "user", subjectId: target.id, before: { until: target.login_locked_until ?? null, failures: Number(target.login_failures ?? 0), inactive: inactive.locked } });
  res.status(204).end();
});

/** DELETE /users/{id}/signature — ผู้มีสิทธิ์แก้ไขผู้ใช้ลบ (ปิดใช้งาน) ลายเซ็นของผู้ใช้เมื่อจำเป็น — แถวยังอยู่เป็นประวัติ + audit */
userRoutes.delete("/users/:id/signature", async (req, res) => {
  const target = await routeUser(req);
  authorize(can(me(req), "users.update") && !superAdminTarget(me(req), target));
  await assertInScope(me(req), target, "users.update");
  if (!(await deactivateSignature(target.id, req, true))) throw notFound();
  res.status(204).end();
});
