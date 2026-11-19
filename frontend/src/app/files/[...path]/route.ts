import { apiFile } from "@/lib/api";

/**
 * ส่งต่อไฟล์ส่วนตัว (รูป/เอกสาร/ลายเซ็น) จาก API ไปที่ browser พร้อม token ใน cookie
 *   <img src="/files/tickets/{uuid}/files/attachment/12">
 *   <img src="/files/auth/me/signature?v=...">   (ลายเซ็นในโปรไฟล์ของตัวเอง — ?v= ใช้แค่ให้ cache ใหม่)
 *   <img src="/files/branding/logo?v=...">   (โลโก้ระบบในเมนู — ?v= ใช้แค่ให้ cache ใหม่)
 *   <a href="/files/assets/{uuid}/files/3?download=1">   (ไฟล์ license ของสินทรัพย์ — ?download=1 บังคับดาวน์โหลด)
 *   <img src="/files/licenses/{uuid}/icon?v={icon_id}">   (ไอคอน License ซอฟต์แวร์ — ?v= ใช้แค่ให้ cache ใหม่)
 *   <a href="/files/assets/import-template">   (template Excel สำหรับนำเข้าทะเบียนคอมพิวเตอร์)
 *   <a href="/files/assets/export?status=active&branch_id=2">   (ทะเบียนคอมพิวเตอร์เป็น Excel ตามตัวกรองหน้าสินทรัพย์)
 *   <a href="/files/kpi/export?from=2025-10&to=2025-12&user_id=3">   (KPI ฝ่าย IT เป็น Excel — ส่งต่อเฉพาะ from/to/user_id ที่ผ่านรูปแบบ)
 *   <a href="/files/leave/export?scope=all&year=2026">   (รายงานการลา Excel), /files/leave/{uuid}/files/{id} (ใบรับรองแพทย์), /files/leave/{uuid}/signature/requester|approver
 *   <a href="/files/holidays/import-template">   (template วันหยุดบริษัท), /files/holidays/announcements/{id} (ไฟล์ประกาศวันหยุด รูป / PDF — ทุกคนดูได้)
 *   <img src="/files/meeting-rooms/{id}/images/{imageId}">   (รูปห้องประชุม), /files/vehicles/{id}/images/{imageId} (รูปรถ), /files/loans/{uuid}/photos/{id} (รูปตอนส่งมอบ/รับคืนโน้ตบุ๊ก)
 *   <a href="/files/repair-orders/{uuid}/files/{id}">   (เอกสาร/รูปของรายการส่งซ่อม — เฉพาะ repair_orders.view), /files/vendors/{id}/files/{fileId} (เอกสารบริษัท — เฉพาะ vendors.manage), /files/contracts/{id}/files/{fileId} (เอกสารแนบสัญญา — contracts.view / update), /files/announcements/{id}/files/{fileId} (รูปหน้าปก / เอกสารแนบของประกาศ)
 * อนุญาตเฉพาะ path ของไฟล์ — กันไม่ให้ใช้เป็น proxy เรียก API อื่น
 */
const ALLOWED =
  /^(tickets\/[0-9a-f-]{36}\/files\/(attachment|part|requester-signature|staff-signature|it-head-signature)(\/\d+)?|auth\/me\/signature|branding\/logo|assets\/import-template|assets\/export|kpi\/export|assets\/[0-9a-f-]{36}\/files\/\d+|licenses\/[0-9a-f-]{36}\/files\/\d+|licenses\/[0-9a-f-]{36}\/icon|leave\/export|leave\/[0-9a-f-]{36}\/files\/\d+|leave\/[0-9a-f-]{36}\/signature\/(requester|approver)|holidays\/import-template|holidays\/announcements\/\d+|org-units\/import-template|meeting-rooms\/\d+\/images\/\d+|vehicles\/\d+\/images\/\d+|loans\/[0-9a-f-]{36}\/photos\/\d+|repair-orders\/[0-9a-f-]{36}\/files\/\d+|vendors\/\d+\/files\/\d+|contracts\/\d+\/files\/\d+|announcements\/\d+\/files\/\d+|policy\/documents\/\d+\/signature|policy\/files\/\d+|policy\/public\/files\/\d+|policy\/others\/\d+\/files\/\d+|knowledge\/\d+\/files\/\d+)$/i;

export async function GET(req: Request, ctx: RouteContext<"/files/[...path]">) {
  const { path } = await ctx.params;
  const joined = path.join("/");
  if (!ALLOWED.test(joined)) {
    return new Response("Not found", { status: 404 });
  }

  // ส่งต่อเฉพาะ ?download=1 (ไม่ส่ง query อื่นไป API) — ยกเว้น KPI export: from/to (YYYY-MM) + user_id (ตัวเลข)
  const sp = new URL(req.url).searchParams;
  let query = sp.has("download") ? "?download=1" : "";
  // template วันหยุด: ปี (เติมวันหยุดของปีนั้นไว้ในไฟล์)
  if (joined === "holidays/import-template" && /^\d{4}$/.test(sp.get("year") ?? "")) query = `?year=${sp.get("year")}`;
  // ลายเซ็นในเอกสารการยอมรับ: ฉบับที่พิมพ์
  if (/^policy\/documents\/\d+\/signature$/.test(joined) && /^\d+$/.test(sp.get("version") ?? "")) query = `?version=${sp.get("version")}`;
  if (joined === "kpi/export") {
    const q = new URLSearchParams();
    for (const k of ["from", "to"]) if (/^\d{4}-\d{2}$/.test(sp.get(k) ?? "")) q.set(k, sp.get(k)!);
    if (/^\d+$/.test(sp.get("user_id") ?? "")) q.set("user_id", sp.get("user_id")!);
    query = `?${q}`;
  }
  if (joined === "assets/export") {
    const q = new URLSearchParams();
    const search = sp.get("search")?.trim() ?? "";
    if (search) q.set("search", search.slice(0, 100));
    for (const k of ["status", "category"]) if (/^[A-Za-z_]{1,50}$/.test(sp.get(k) ?? "")) q.set(k, sp.get(k)!);
    for (const k of ["branch_id", "location_id"]) if (/^\d+$/.test(sp.get(k) ?? "")) q.set(k, sp.get(k)!);
    query = `?${q}`;
  }
  if (joined === "leave/export") {
    const q = new URLSearchParams();
    if (/^(mine|all)$/.test(sp.get("scope") ?? "")) q.set("scope", sp.get("scope")!);
    if (/^(pending|approved|rejected|cancelled)$/.test(sp.get("status") ?? "")) q.set("status", sp.get("status")!);
    for (const k of ["year", "user_id"]) if (/^\d+$/.test(sp.get(k) ?? "")) q.set(k, sp.get(k)!);
    query = `?${q}`;
  }
  const upstream = await apiFile(`/${joined}${query}`);
  if (!upstream.ok || !upstream.body) {
    return new Response(upstream.status === 403 ? "Forbidden" : "Not found", { status: upstream.status === 403 ? 403 : 404 });
  }

  const headers = new Headers({
    "Content-Type": upstream.headers.get("Content-Type") ?? "application/octet-stream",
    // KPI / ทะเบียนคอมพิวเตอร์ สร้างจากข้อมูลล่าสุดทุกครั้ง — ห้าม cache
    "Cache-Control": ["kpi/export", "assets/export", "leave/export"].includes(joined) || joined.includes("/signature") ? "no-store" : "private, max-age=3600",
    "X-Content-Type-Options": "nosniff",
  });
  const disposition = upstream.headers.get("Content-Disposition");
  if (disposition) headers.set("Content-Disposition", disposition);

  return new Response(upstream.body, { status: 200, headers });
}
