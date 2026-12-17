import { randomUUID } from "node:crypto";
import { Router, type Request } from "express";
import { exec, first, insert, isUuid, likeEscape, scalar, select, transaction } from "../db.js";
import { authorize, notFound, ValidationError } from "../lib/errors.js";
import { trans } from "../lib/i18n.js";
import { iso, localToday, nowDb } from "../lib/time.js";
import { validate } from "../lib/validator.js";
import { me, pageParam, shortMeta } from "../http.js";
import { can, type UserRow } from "../models/user.js";
import { audit } from "../services/audit.js";
import { markNoticesRead, notifyUsers } from "../services/notifications.js";

/**
 * ข้อความถึงผู้ใช้ (เมนู ข้อความ /messages) — แยกจากกระดิ่ง: กระดิ่งได้แจ้งเตือน kind message (ลิงก์มาที่เรื่อง)
 * ข้อความแรก = เรื่อง (thread_id NULL), ตอบกลับ = แถวใหม่ thread_id = ข้อความแรก ส่งถึงผู้ส่งของข้อความที่ตอบเท่านั้น
 *   GET    /messages?box=inbox|sent&search=&page=   meta.unread = ข้อความที่ยังไม่อ่าน (เท่ากับตัวเลขเมนู /messages)
 *   GET    /messages/options                        ตัวเลือกผู้รับแบบกลุ่ม (messages.broadcast)
 *   GET    /messages/people?q=                      ค้นหาผู้รับรายคน (messages.send)
 *   POST   /messages { subject, body, user_ids[], departments[], divisions[], branch_ids[], groups[] }
 *   GET    /messages/{uuid}                         ทั้งเรื่อง — เปิดอ่าน = ข้อความของเรื่องที่ส่งถึงฉันอ่านแล้ว + แจ้งเตือนของเรื่องอ่านแล้ว
 *   POST   /messages/{uuid}/reply { body }          ตอบผู้ส่งของข้อความนั้น (ทุกคนที่ได้รับข้อความ ไม่ต้องมี messages.send)
 *   DELETE /messages/{uuid}                         เอาเรื่องออกจากกล่องข้อความของฉัน (ผู้รับคนอื่นยังเห็น)
 * ทุกคนอ่าน/ตอบข้อความที่ส่งถึงตัวเองได้เสมอ — ส่งใหม่ = messages.send, ส่งทั้งแผนก/ฝ่าย/สาขา/กลุ่ม = messages.broadcast
 */
export const messageRoutes = Router();

export const MAX_RECIPIENTS = 500;
const PER_PAGE = 20;
const MESSAGE_TYPE = "App\\Notifications\\UserMessage";

interface MessageRow {
  id: number;
  uuid: string;
  thread_id: number | null;
  sender_id: number | null;
  sender_name: string | null;
  subject: string | null;
  body: string;
  audience: unknown;
  recipient_count: number;
  created_at: string | null;
}

const SELECT = "SELECT m.id, m.uuid, m.thread_id, m.sender_id, s.name AS sender_name, m.subject, m.body, m.audience, m.recipient_count, m.created_at FROM messages m LEFT JOIN users s ON s.id = m.sender_id";

/** ข้อความที่ยังไม่อ่าน (ตัวเลขเมนู /messages + ซองจดหมายบนชื่อผู้ใช้) */
export const unreadMessageCount = async (userId: number) =>
  Number(await scalar("SELECT COUNT(*) FROM message_recipients WHERE user_id = ? AND deleted_at IS NULL AND read_at IS NULL", [userId]));

const preview = (body: string) => (body.length > 120 ? `${body.slice(0, 120)}…` : body).replace(/\s+/g, " ");

const parseJson = (v: unknown) => {
  if (typeof v !== "string") return v ?? null;
  try {
    return JSON.parse(v);
  } catch {
    return null;
  }
};

/** ข้อความในเรื่องที่ผู้ใช้เห็น = ที่ตัวเองส่ง (ยังไม่ลบ) + ที่ส่งถึงตัวเอง (ยังไม่ลบ) */
const VISIBLE = `((m.sender_id = ? AND m.sender_deleted_at IS NULL)
  OR EXISTS (SELECT 1 FROM message_recipients r WHERE r.message_id = m.id AND r.user_id = ? AND r.deleted_at IS NULL))`;

/** เรื่อง (ข้อความแรก) ของข้อความ uuid ที่ผู้ใช้เห็น — ไม่เห็น = 404 */
async function findVisible(req: Request): Promise<{ message: MessageRow; root: MessageRow }> {
  const u = me(req);
  const uuid = req.params.uuid;
  const message = isUuid(uuid) ? await first<MessageRow>(`${SELECT} WHERE m.uuid = ? AND ${VISIBLE}`, [uuid, u.id, u.id]) : null;
  if (!message) throw notFound();
  const root = message.thread_id ? await first<MessageRow>(`${SELECT} WHERE m.id = ?`, [message.thread_id]) : message;
  if (!root) throw notFound();
  return { message, root };
}

const json = (m: MessageRow) => ({
  id: m.uuid,
  sender: m.sender_id ? { id: Number(m.sender_id), name: m.sender_name } : null,
  body: m.body,
  created_at: iso(m.created_at),
});

messageRoutes.get("/messages", async (req, res) => {
  const u = me(req);
  const box = req.query.box === "sent" ? "sent" : "inbox";
  const page = pageParam(req);
  const words = (typeof req.query.search === "string" ? req.query.search : "").trim().split(/\s+/).filter(Boolean).slice(0, 8);
  const search: string[] = [];
  const searchParams: unknown[] = [];
  for (const w of words) {
    const like = `%${likeEscape(w)}%`;
    search.push("(rt.subject LIKE ? OR m.body LIKE ? OR rs.name LIKE ?)");
    searchParams.push(like, like, like);
  }
  const from =
    box === "inbox"
      ? `FROM message_recipients r JOIN messages m ON m.id = r.message_id
         JOIN messages rt ON rt.id = COALESCE(m.thread_id, m.id) LEFT JOIN users rs ON rs.id = m.sender_id
         WHERE r.user_id = ? AND r.deleted_at IS NULL`
      : `FROM messages m JOIN messages rt ON rt.id = COALESCE(m.thread_id, m.id) LEFT JOIN users rs ON rs.id = m.sender_id
         WHERE m.sender_id = ? AND m.sender_deleted_at IS NULL`;
  const where = `${from}${search.map((s) => ` AND ${s}`).join("")}`;
  const params = [u.id, ...searchParams];
  const total = Number(await scalar(`SELECT COUNT(DISTINCT COALESCE(m.thread_id, m.id)) ${where}`, params));
  const groups = await select<{ root_id: number; last_id: number; unread: number }>(
    `SELECT COALESCE(m.thread_id, m.id) AS root_id, MAX(m.id) AS last_id,
       ${box === "inbox" ? "SUM(CASE WHEN r.read_at IS NULL THEN 1 ELSE 0 END)" : "0"} AS unread
     ${where} GROUP BY COALESCE(m.thread_id, m.id) ORDER BY MAX(m.id) DESC LIMIT ? OFFSET ?`,
    [...params, PER_PAGE, (page - 1) * PER_PAGE],
  );
  const ids = [...new Set(groups.flatMap((g) => [Number(g.root_id), Number(g.last_id)]))];
  const rows = ids.length ? await select<MessageRow>(`${SELECT} WHERE m.id IN (?)`, [ids]) : [];
  const byId = new Map(rows.map((r) => [Number(r.id), r]));
  // ข้อความแรกที่ฉันส่ง = จำนวนผู้อ่านแล้ว / ผู้รับทั้งหมด
  const mineRoots = groups.map((g) => Number(g.root_id)).filter((id) => Number(byId.get(id)?.sender_id) === u.id);
  const reads = mineRoots.length
    ? await select<{ message_id: number; read: number }>(
        "SELECT message_id, COUNT(*) AS \"read\" FROM message_recipients WHERE message_id IN (?) AND read_at IS NOT NULL GROUP BY message_id",
        [mineRoots],
      )
    : [];
  const readOf = new Map(reads.map((r) => [Number(r.message_id), Number(r.read)]));
  const data = groups.map((g) => {
    const root = byId.get(Number(g.root_id))!;
    const last = byId.get(Number(g.last_id))!;
    const mine = Number(root.sender_id) === u.id;
    return {
      id: root.uuid,
      subject: root.subject,
      sender: root.sender_id ? { id: Number(root.sender_id), name: root.sender_name } : null,
      last: { ...json(last), preview: preview(last.body) },
      unread: Number(g.unread ?? 0),
      audience: mine ? parseJson(root.audience) : null,
      recipient_count: mine ? Number(root.recipient_count) : null,
      read_count: mine ? (readOf.get(Number(root.id)) ?? 0) : null,
    };
  });
  res.json({ data, meta: { ...shortMeta(total, page, PER_PAGE, data.length), box, unread: await unreadMessageCount(u.id), can_send: can(u, "messages.send") } });
});

messageRoutes.get("/messages/people", async (req, res) => {
  authorize(can(me(req), "messages.send"));
  const q = String(req.query.q ?? "").trim().slice(0, 100);
  if (!q) return void res.json({ data: [] });
  const like = `%${likeEscape(q)}%`;
  const rows = await select<{ id: number; name: string; email: string | null; department: string | null }>(
    "SELECT id, name, email, department FROM users WHERE is_active = true AND id <> ? AND (name LIKE ? OR email LIKE ? OR department LIKE ?) ORDER BY name LIMIT 20",
    [me(req).id, like, like, like],
  );
  res.json({ data: rows.map((r) => ({ id: Number(r.id), name: r.name, email: r.email, department: r.department })) });
});

messageRoutes.get("/messages/options", async (req, res) => {
  const u = me(req);
  authorize(can(u, "messages.broadcast"));
  const self = u.id; // ผู้ส่งไม่นับเป็นผู้รับ
  const count = (col: string) =>
    select<{ name: string; count: number }>(
      `SELECT ${col} AS name, COUNT(*) AS count FROM users WHERE is_active = true AND id <> ? AND ${col} IS NOT NULL AND ${col} <> '' GROUP BY ${col} ORDER BY ${col}`,
      [self],
    );
  const [departments, divisions] = await Promise.all([count("department"), count("division")]);
  const branches = await select<{ id: number; name: string; count: number }>(
    `SELECT b.id, b.name, COUNT(u.id) AS count FROM branches b JOIN users u ON u.branch_id = b.id AND u.is_active = true AND u.id <> ?
     GROUP BY b.id, b.name, b.sort_order ORDER BY b.sort_order, b.name`,
    [self],
  );
  const groups = await select<{ key: string; name_th: string; name_en: string }>("SELECT \"key\", name_th, name_en FROM permission_groups ORDER BY sort_order, \"key\"");
  const groupCounts = await Promise.all(groups.map((g) => groupMembers([g.key], u.id).then((ids) => ids.length)));
  const n = <T extends { count: number }>(rows: T[]) => rows.map((r) => ({ ...r, count: Number(r.count) }));
  res.json({
    data: {
      departments: n(departments),
      divisions: n(divisions),
      branches: n(branches).map((b) => ({ ...b, id: Number(b.id) })),
      groups: groups.map((g, i) => ({ key: g.key, name: req.locale === "en" ? g.name_en : g.name_th, count: groupCounts[i] })).filter((g) => g.count > 0),
    },
  });
});

/** สมาชิกกลุ่มสิทธิ์ที่ใช้งานอยู่ = ตำแหน่งตรงกลุ่ม + มอบกลุ่มเพิ่ม (ยังไม่หมดอายุ) */
async function groupMembers(keys: string[], exceptId: number): Promise<number[]> {
  if (!keys.length) return [];
  const rows = await select<{ id: number }>(
    `SELECT id FROM users WHERE is_active = true AND id <> ? AND (role IN (?) OR id IN (
       SELECT user_id FROM user_groups WHERE group_key IN (?) AND (expires_on IS NULL OR expires_on >= ?)))`,
    [exceptId, keys, keys, localToday()],
  );
  return rows.map((r) => Number(r.id));
}

const list = (v: unknown): string[] =>
  v && typeof v === "object" ? Object.values(v as Record<string, unknown>).map((x) => String(x ?? "").trim()).filter(Boolean) : [];
const ints = (v: unknown) => [...new Set(list(v).map(Number).filter((n) => Number.isInteger(n) && n > 0))];

/** ผู้รับจริง (ผู้ใช้ที่ใช้งานอยู่ ไม่รวมผู้ส่ง) + สิ่งที่ผู้ส่งเลือกไว้แสดงผล */
async function resolveRecipients(req: Request, u: UserRow, data: Record<string, unknown>) {
  const userIds = ints(data.user_ids);
  const departments = [...new Set(list(data.departments))];
  const divisions = [...new Set(list(data.divisions))];
  const branchIds = ints(data.branch_ids);
  const groupKeys = [...new Set(list(data.groups))];
  if (departments.length || divisions.length || branchIds.length || groupKeys.length) authorize(can(u, "messages.broadcast"));

  const ids = new Set<number>();
  const people = userIds.length ? await select<{ id: number; name: string }>("SELECT id, name FROM users WHERE is_active = true AND id <> ? AND id IN (?)", [u.id, userIds]) : [];
  people.forEach((p) => ids.add(Number(p.id)));
  const by = async (sql: string, values: unknown[]) => {
    if (!values.length) return;
    (await select<{ id: number }>(`SELECT id FROM users WHERE is_active = true AND id <> ? AND ${sql}`, [u.id, values])).forEach((r) => ids.add(Number(r.id)));
  };
  await by("department IN (?)", departments);
  await by("division IN (?)", divisions);
  await by("branch_id IN (?)", branchIds);
  (await groupMembers(groupKeys, u.id)).forEach((id) => ids.add(id));

  if (!ids.size) throw ValidationError.withMessages({ recipients: trans(req.locale, "eam.message.recipients_required") });
  if (ids.size > MAX_RECIPIENTS) throw ValidationError.withMessages({ recipients: trans(req.locale, "eam.message.too_many", { max: MAX_RECIPIENTS }) });

  const branches = branchIds.length ? await select<{ id: number; name: string }>("SELECT id, name FROM branches WHERE id IN (?)", [branchIds]) : [];
  const groups = groupKeys.length ? await select<{ key: string; name_th: string; name_en: string }>("SELECT \"key\", name_th, name_en FROM permission_groups WHERE \"key\" IN (?)", [groupKeys]) : [];
  const audience = {
    users: people.map((p) => ({ id: Number(p.id), name: p.name })),
    departments,
    divisions,
    branches: branches.map((b) => ({ id: Number(b.id), name: b.name })),
    groups: groups.map((g) => ({ key: g.key, name_th: g.name_th, name_en: g.name_en })),
  };
  return { ids: [...ids], audience };
}

const bodyText = (v: unknown) => String(v ?? "").replace(/\r\n/g, "\n").trim();

/** บันทึกข้อความ + ผู้รับ แล้วแจ้งเตือนที่กระดิ่ง (หลัง commit) */
async function store(sender: UserRow, root: MessageRow | null, subject: string | null, body: string, recipients: number[], audience: unknown) {
  const uuid = randomUUID();
  const now = nowDb();
  const id = await transaction(async () => {
    const newId = await insert("messages", {
      uuid,
      thread_id: root ? root.id : null,
      sender_id: sender.id,
      subject: root ? null : subject,
      body,
      audience: audience === null ? null : JSON.stringify(audience),
      recipient_count: recipients.length,
      created_at: now,
      updated_at: now,
    });
    // ผู้รับหลายร้อยคน = แบ่ง insert ทีละ 200 แถว
    for (let i = 0; i < recipients.length; i += 200) {
      const chunk = recipients.slice(i, i + 200);
      await exec(`INSERT INTO message_recipients (message_id, user_id, created_at) VALUES ${chunk.map(() => "(?, ?, ?)").join(", ")}`, chunk.flatMap((uid) => [newId, uid, now]));
    }
    return newId;
  });
  await notifyUsers(recipients, MESSAGE_TYPE, {
    kind: "message",
    event: root ? "replied" : "received",
    message_id: root ? root.uuid : uuid,
    actor: sender.name,
    subject: root ? root.subject : subject,
    preview: preview(body),
  });
  return { id, uuid };
}

messageRoutes.post("/messages", async (req, res) => {
  const u = me(req);
  authorize(can(u, "messages.send"));
  const data = await validate(
    req.input,
    {
      subject: ["required", "string", "max:200"],
      body: ["required", "string", "max:5000"],
      user_ids: ["nullable", "array"],
      departments: ["nullable", "array"],
      divisions: ["nullable", "array"],
      branch_ids: ["nullable", "array"],
      groups: ["nullable", "array"],
    },
    { locale: req.locale },
  );
  const { ids, audience } = await resolveRecipients(req, u, data);
  const subject = String(data.subject).trim();
  const { id, uuid } = await store(u, null, subject, bodyText(data.body), ids, audience);
  // ไม่เก็บเนื้อความใน audit — เก็บแค่ผู้รับ
  await audit(req, { action: "message.sent", subjectType: "message", subjectId: id, after: { subject, recipient_count: ids.length, audience } });
  res.status(201).json({ data: { id: uuid, recipient_count: ids.length } });
});

messageRoutes.get("/messages/:uuid", async (req, res) => {
  const u = me(req);
  const { root } = await findVisible(req);
  const rows = await select<MessageRow & { read_at: string | null; to_me: number | boolean }>(
    `${SELECT.replace("FROM messages m", ", r.read_at, (r.id IS NOT NULL) AS to_me FROM messages m")}
     LEFT JOIN message_recipients r ON r.message_id = m.id AND r.user_id = ? AND r.deleted_at IS NULL
     WHERE (m.id = ? OR m.thread_id = ?) AND ${VISIBLE} ORDER BY m.id`,
    [u.id, root.id, root.id, u.id, u.id],
  );
  // ผู้รับของข้อความที่ฉันส่ง + สถานะอ่าน
  const mineIds = rows.filter((r) => Number(r.sender_id) === u.id).map((r) => Number(r.id));
  const recips = mineIds.length
    ? await select<{ message_id: number; id: number; name: string; read_at: string | null }>(
        "SELECT r.message_id, u.id, u.name, r.read_at FROM message_recipients r JOIN users u ON u.id = r.user_id WHERE r.message_id IN (?) ORDER BY u.name",
        [mineIds],
      )
    : [];
  // เปิดอ่าน = ข้อความในเรื่องที่ส่งถึงฉันอ่านแล้ว + แจ้งเตือนของเรื่องอ่านแล้ว
  await exec(
    "UPDATE message_recipients SET read_at = ? WHERE user_id = ? AND read_at IS NULL AND message_id IN (SELECT id FROM messages WHERE id = ? OR thread_id = ?)",
    [nowDb(), u.id, root.id, root.id],
  );
  await markNoticesRead("message_id", root.uuid, { userId: u.id });
  res.json({
    data: {
      id: root.uuid,
      subject: root.subject,
      audience: Number(root.sender_id) === u.id ? parseJson(root.audience) : null,
      messages: rows.map((r) => {
        const mine = Number(r.sender_id) === u.id;
        const to = recips.filter((x) => Number(x.message_id) === Number(r.id));
        return {
          ...json(r),
          mine,
          // ข้อความที่ส่งถึงฉันตอบกลับได้ (ผู้ส่งยังใช้งานอยู่ — ตรวจซ้ำตอนส่ง)
          can_reply: !mine && Boolean(r.to_me) && r.sender_id !== null,
          recipients: mine ? to.map((x) => ({ id: Number(x.id), name: x.name, read_at: iso(x.read_at) })) : null,
          recipient_count: mine ? Number(r.recipient_count) : null,
        };
      }),
    },
    meta: { unread: await unreadMessageCount(u.id) },
  });
});

messageRoutes.post("/messages/:uuid/reply", async (req, res) => {
  const u = me(req);
  const { message, root } = await findVisible(req);
  if (Number(message.sender_id) === u.id) throw ValidationError.withMessages({ body: trans(req.locale, "eam.message.reply_own") });
  const toMe = await scalar("SELECT COUNT(*) FROM message_recipients WHERE message_id = ? AND user_id = ?", [message.id, u.id]);
  authorize(Number(toMe) > 0);
  const sender = message.sender_id ? await first<{ id: number; is_active: boolean | number }>("SELECT id, is_active FROM users WHERE id = ?", [message.sender_id]) : null;
  if (!sender?.is_active) throw ValidationError.withMessages({ body: trans(req.locale, "eam.message.recipients_required") });
  const data = await validate(req.input, { body: ["required", "string", "max:5000"] }, { locale: req.locale });
  const { uuid } = await store(u, root, null, bodyText(data.body), [Number(sender.id)], null);
  res.status(201).json({ data: { id: uuid } });
});

messageRoutes.delete("/messages/:uuid", async (req, res) => {
  const u = me(req);
  const { root } = await findVisible(req);
  const now = nowDb();
  await exec("UPDATE message_recipients SET deleted_at = ?, read_at = COALESCE(read_at, ?) WHERE user_id = ? AND deleted_at IS NULL AND message_id IN (SELECT id FROM messages WHERE id = ? OR thread_id = ?)", [
    now,
    now,
    u.id,
    root.id,
    root.id,
  ]);
  await exec("UPDATE messages SET sender_deleted_at = ? WHERE sender_id = ? AND sender_deleted_at IS NULL AND (id = ? OR thread_id = ?)", [now, u.id, root.id, root.id]);
  await markNoticesRead("message_id", root.uuid, { userId: u.id });
  res.status(204).end();
});
