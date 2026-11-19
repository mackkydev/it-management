import { Router, type Request } from "express";
import { exec, first, insert, likeEscape, select, transaction, update } from "../db.js";
import { authorize, notFound } from "../lib/errors.js";
import { iso, nowDb } from "../lib/time.js";
import { UploadedFile } from "../lib/uploaded-file.js";
import { validate, type Rule } from "../lib/validator.js";
import { me } from "../http.js";
import { can } from "../models/user.js";
import { audit } from "../services/audit.js";
import { MAX_POLICY_SECTIONS, parseSections, type PolicySection } from "../services/system-policy.js";
import { deleteStored, readStored, storeUploadIn } from "../services/ticket-files.js";

/**
 * คลังความรู้ (เมนู Knowledge) — เรื่อง + อาการ/รายละเอียดปัญหา + ขั้นตอนการแก้ไข (sections หัวข้อ/รายละเอียดแบบนโยบาย)
 * + กลุ่มของปัญหา (ข้อมูล Drop Down list knowledge_group เก็บเป็นข้อความ) + ไฟล์ที่เกี่ยวข้องกับการแก้ไข
 *   GET    /knowledge?search=&group=           knowledge.view / knowledge.manage — meta.groups = จำนวนต่อกลุ่ม
 *   GET    /knowledge/{id}
 *   POST   /knowledge                          JSON หรือ multipart: title, group_name, symptom, sections[i][title|body], files[] (knowledge.manage)
 *   PUT    /knowledge/{id}                     เหมือน POST + remove_file_ids[]
 *   DELETE /knowledge/{id}                     soft delete (ไฟล์คงไว้)
 *   GET    /knowledge/{id}/files/{fileId}      ?download = บังคับดาวน์โหลด
 */
export const knowledgeRoutes = Router();

// ตรวจชนิดจากเนื้อไฟล์ — ไฟล์ข้อความ (log / script / config) = txt, zip = แพ็กไฟล์อื่น
const FILE_RULE: Rule[] = ["file", "mimes:pdf,doc,docx,xls,xlsx,ppt,pptx,txt,csv,zip,jpg,jpeg,png,gif,webp,bmp", "max:10240"];
const FILES_MAX = 10;
const INLINE_MIME = /^(application\/pdf|image\/(jpeg|png|gif|webp)|text\/plain)$/;
const MANAGE = "knowledge.manage";

interface Row {
  id: number;
  title: string;
  group_name: string | null;
  symptom: string | null;
  sections: unknown;
  created_at: string | null;
  updated_at: string | null;
  created_by_name: string | null;
  updated_by_name: string | null;
}
interface FileRow {
  id: number;
  article_id: number;
  original_name: string;
  mime: string;
  size: number;
  path: string;
}

const manages = (req: Request) => can(me(req), MANAGE);
const views = (req: Request) => manages(req) || can(me(req), "knowledge.view");

const SELECT = `SELECT k.*, cu.name AS created_by_name, uu.name AS updated_by_name
  FROM knowledge_articles k
  LEFT JOIN users cu ON cu.id = k.created_by
  LEFT JOIN users uu ON uu.id = k.updated_by`;

const filesOf = (ids: number[]) =>
  ids.length ? select<FileRow>("SELECT id, article_id, original_name, mime, size, path FROM knowledge_files WHERE article_id IN (?) ORDER BY id", [ids]) : Promise.resolve([] as FileRow[]);

const json = (r: Row, files: FileRow[]) => ({
  id: Number(r.id),
  title: r.title,
  group_name: r.group_name,
  symptom: r.symptom,
  sections: parseSections(r.sections ?? []),
  created_by: r.created_by_name,
  updated_by: r.updated_by_name,
  created_at: iso(r.created_at),
  updated_at: iso(r.updated_at ?? r.created_at),
  files: files
    .filter((f) => Number(f.article_id) === Number(r.id))
    .map((f) => ({ id: Number(f.id), name: f.original_name, mime: f.mime, size: Number(f.size), url: `/knowledge/${r.id}/files/${f.id}` })),
});

async function findRow(req: Request): Promise<Row> {
  const row = /^\d+$/.test(String(req.params.id)) ? await first<Row>(`${SELECT} WHERE k.id = ? AND k.deleted_at IS NULL`, [Number(req.params.id)]) : null;
  if (!row) throw notFound();
  return row;
}

const respond = async (id: number) => json((await first<Row>(`${SELECT} WHERE k.id = ?`, [id]))!, await filesOf([id]));

knowledgeRoutes.get("/knowledge", async (req, res) => {
  authorize(views(req));
  const where = ["k.deleted_at IS NULL"];
  const params: unknown[] = [];
  const group = typeof req.query.group === "string" ? req.query.group.trim() : "";
  if (group === "-") where.push("(k.group_name IS NULL OR k.group_name = '')");
  else if (group) {
    where.push("k.group_name = ?");
    params.push(group);
  }
  // แยกคำด้วยช่องว่าง — ทุกคำต้องพบที่เรื่อง / อาการ / กลุ่ม / ขั้นตอน
  const words = (typeof req.query.search === "string" ? req.query.search : "").trim().split(/\s+/).filter(Boolean).slice(0, 8);
  for (const w of words) {
    const like = `%${likeEscape(w)}%`;
    where.push("(k.title LIKE ? OR k.symptom LIKE ? OR k.group_name LIKE ? OR CAST(k.sections AS CHAR) LIKE ?)");
    params.push(like, like, like, like);
  }
  const rows = await select<Row>(`${SELECT} WHERE ${where.join(" AND ")} ORDER BY COALESCE(k.updated_at, k.created_at) DESC, k.id DESC LIMIT 500`, params);
  const files = await filesOf(rows.map((r) => Number(r.id)));
  const groups = await select<{ name: string | null; count: number }>(
    "SELECT NULLIF(group_name, '') AS name, COUNT(*) AS count FROM knowledge_articles WHERE deleted_at IS NULL GROUP BY NULLIF(group_name, '') ORDER BY name",
  );
  res.json({
    data: rows.map((r) => json(r, files)),
    meta: { groups: groups.map((g) => ({ name: g.name, count: Number(g.count) })), can_manage: manages(req) },
  });
});

knowledgeRoutes.get("/knowledge/:id", async (req, res) => {
  authorize(views(req));
  const row = await findRow(req);
  res.json({ data: json(row, await filesOf([Number(row.id)])), meta: { can_manage: manages(req) } });
});

const validated = (req: Request) =>
  validate(
    req.input,
    {
      title: ["required", "string", "max:200"],
      group_name: ["nullable", "string", "max:100"],
      symptom: ["nullable", "string", "max:5000"],
      sections: ["required", "array", "min:1", `max:${MAX_POLICY_SECTIONS}`],
      "sections.*.title": ["required", "string", "max:200"],
      "sections.*.body": ["required", "string", "max:20000"],
      files: ["nullable", "array", `max:${FILES_MAX}`],
      "files.*": FILE_RULE,
      remove_file_ids: ["nullable", "array"],
      "remove_file_ids.*": ["integer"],
    },
    { locale: req.locale },
  );

const text = (v: unknown) => (typeof v === "string" && v.trim() !== "" ? v.replace(/\r\n/g, "\n").trim() : null);

const values = (data: Record<string, unknown>) => ({
  title: String(data.title).trim(),
  group_name: text(data.group_name),
  symptom: text(data.symptom),
  sections: JSON.stringify(
    Object.values((data.sections ?? {}) as Record<string, PolicySection>).map((s) => ({ title: String(s.title).trim(), body: String(s.body).replace(/\r\n/g, "\n").trim() })),
  ),
  updated_at: nowDb(),
});

const uploads = (v: unknown): UploadedFile[] => (v && typeof v === "object" ? Object.values(v as Record<string, unknown>).filter((f): f is UploadedFile => f instanceof UploadedFile) : []);

/** เพิ่มไฟล์ใหม่ + เอาไฟล์เดิมออก — คืนไฟล์ที่ต้องลบออกจากดิสก์หลัง commit */
async function saveFiles(id: number, data: Record<string, unknown>, userId: number): Promise<FileRow[]> {
  const now = nowDb();
  const removeIds = Object.values((data.remove_file_ids ?? {}) as Record<string, unknown>).map(Number).filter((n) => Number.isInteger(n) && n > 0);
  const removed = removeIds.length ? await select<FileRow>("SELECT * FROM knowledge_files WHERE article_id = ? AND id IN (?)", [id, removeIds]) : [];
  if (removed.length) await exec("DELETE FROM knowledge_files WHERE id IN (?)", [removed.map((f) => f.id)]);
  for (const file of uploads(data.files)) {
    const stored = await storeUploadIn(`knowledge/${id}`, file);
    await insert("knowledge_files", { article_id: id, ...stored, uploaded_by: userId, created_at: now, updated_at: now });
  }
  return removed;
}

knowledgeRoutes.post("/knowledge", async (req, res) => {
  authorize(manages(req));
  const u = me(req);
  const data = await validated(req);
  const id = await transaction(async () => {
    const newId = await insert("knowledge_articles", { ...values(data), created_by: u.id, updated_by: u.id, created_at: nowDb() });
    await saveFiles(newId, data, u.id);
    return newId;
  });
  await audit(req, { action: "knowledge.created", subjectType: "knowledge_article", subjectId: id, after: { title: data.title, group_name: data.group_name ?? null } });
  res.status(201).json({ data: await respond(id) });
});

knowledgeRoutes.put("/knowledge/:id", async (req, res) => {
  authorize(manages(req));
  const row = await findRow(req);
  const id = Number(row.id);
  const u = me(req);
  const data = await validated(req);
  const removed = await transaction(async () => {
    await update("knowledge_articles", { ...values(data), updated_by: u.id }, "id = ?", [id]);
    return saveFiles(id, data, u.id);
  });
  for (const f of removed) await deleteStored(f.path);
  await audit(req, { action: "knowledge.updated", subjectType: "knowledge_article", subjectId: id, before: { title: row.title, group_name: row.group_name }, after: { title: data.title, group_name: data.group_name ?? null } });
  res.json({ data: await respond(id) });
});

knowledgeRoutes.delete("/knowledge/:id", async (req, res) => {
  authorize(manages(req));
  const row = await findRow(req);
  await update("knowledge_articles", { deleted_at: nowDb(), updated_by: me(req).id }, "id = ?", [row.id]);
  await audit(req, { action: "knowledge.deleted", subjectType: "knowledge_article", subjectId: Number(row.id), before: { title: row.title } });
  res.status(204).end();
});

knowledgeRoutes.get("/knowledge/:id/files/:fileId", async (req, res) => {
  authorize(views(req));
  const row = await findRow(req);
  const file = /^\d+$/.test(req.params.fileId) ? await first<FileRow>("SELECT * FROM knowledge_files WHERE id = ? AND article_id = ?", [Number(req.params.fileId), row.id]) : null;
  if (!file) throw notFound();
  const stored = await readStored(file.path);
  const inline = !("download" in req.query) && INLINE_MIME.test(file.mime);
  const ascii = file.original_name.replace(/[^\x20-\x7e]|["\\]/g, "_");
  res.setHeader("Content-Type", file.mime === "text/plain" ? "text/plain; charset=UTF-8" : file.mime);
  res.setHeader("Content-Disposition", `${inline ? "inline" : "attachment"}; filename="${ascii}"; filename*=utf-8''${encodeURIComponent(file.original_name)}`);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.send(stored.data);
});
