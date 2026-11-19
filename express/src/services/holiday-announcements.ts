import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import sharp from "sharp";

/**
 * ประกาศวันหยุดบริษัท (รูป / PDF) → ข้อความ → รายการวันหยุด { date, name } ให้ผู้จัดการตรวจ/แก้ก่อนสร้าง
 * - PDF ที่มีข้อความ (ส่งออกจาก Word ฯลฯ) อ่านด้วย pdfjs — PDF สแกน (ไม่มีข้อความ) = อ่านไม่ได้ ให้กรอกเอง
 * - รูป = OCR ภาษาไทยบนเครื่องเราเอง (tesseract.js + @tesseract.js-data/tha — ไม่ดาวน์โหลด/ไม่ส่งไฟล์ออกนอก)
 * ผลอ่านอาจผิดได้ (โดยเฉพาะรูป) — หน้าเว็บแสดงให้ตรวจก่อนบันทึกเสมอ
 */

export const ANNOUNCEMENT_MIMES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
export const ANNOUNCEMENT_MAX_BYTES = 10 * 1024 * 1024;

const require = createRequire(import.meta.url);

async function pdfText(buffer: Buffer): Promise<string> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buffer), useSystemFonts: false, isEvalSupported: false, disableFontFace: true }).promise;
  const lines: string[] = [];
  try {
    for (let p = 1; p <= Math.min(doc.numPages, 20); p++) {
      const page = await doc.getPage(p);
      const content = await page.getTextContent();
      // จัดเป็นบรรทัดตามตำแหน่ง y (ข้อความในตารางของ Word ออกมาเป็นชิ้นเล็ก)
      const rows = new Map<number, { x: number; s: string }[]>();
      for (const it of content.items) {
        if (!("str" in it) || !it.str.trim()) continue;
        const y = Math.round(it.transform[5] / 3);
        rows.set(y, [...(rows.get(y) ?? []), { x: it.transform[4], s: it.str }]);
      }
      for (const y of [...rows.keys()].sort((a, b) => b - a)) {
        lines.push(
          rows
            .get(y)!
            .sort((a, b) => a.x - b.x)
            .map((c) => c.s)
            .join(" "),
        );
      }
    }
  } finally {
    await doc.destroy();
  }
  return lines.join("\n");
}

async function imageText(buffer: Buffer): Promise<string> {
  const { createWorker } = await import("tesseract.js");
  const tha = require("@tesseract.js-data/tha") as { langPath: string; gzip: boolean };
  // ภาพขาวดำ ขยายให้ตัวอักษรใหญ่พอ (OCR ภาษาไทยแม่นขึ้นมาก)
  const meta = await sharp(buffer).metadata();
  const width = meta.width ?? 0;
  const prepared = await sharp(buffer)
    .rotate()
    .resize(width && width < 2000 ? { width: 2000 } : undefined)
    .grayscale()
    .normalize()
    .png()
    .toBuffer();
  const worker = await createWorker("tha", 1, { langPath: tha.langPath, gzip: tha.gzip, cachePath: tmpdir(), cacheMethod: "none" });
  try {
    await worker.setParameters({ preserve_interword_spaces: "1" });
    const { data } = await worker.recognize(prepared);
    // OCR ภาษาไทยมักเว้นวรรคระหว่างตัวอักษร ("ว ั น ห ย ุ ด") — ภาษาไทยไม่เว้นวรรคในคำ จึงรวมตัวอักษรไทยที่ติดกัน
    return data.text.replace(/([฀-๿])[ \t]+(?=[฀-๿])/g, "$1");
  } finally {
    await worker.terminate();
  }
}

/** ข้อความในไฟล์ประกาศ (PDF / รูป) — อ่านไม่ได้ = "" */
export async function announcementText(buffer: Buffer, mime: string): Promise<string> {
  try {
    return mime === "application/pdf" ? await pdfText(buffer) : await imageText(buffer);
  } catch {
    return "";
  }
}

const THAI_DIGITS = "๐๑๒๓๔๕๖๗๘๙";
const MONTHS: [RegExp, number][] = [
  [/มกราคม|ม\.\s?ค\./, 1],
  [/กุมภาพันธ์|ก\.\s?พ\./, 2],
  [/มีนาคม|มี\.\s?ค\./, 3],
  [/เมษายน|เม\.\s?ย\./, 4],
  [/พฤษภาคม|พ\.\s?ค\./, 5],
  [/มิถุนายน|มิ\.\s?ย\./, 6],
  [/กรกฎาคม|กรกฏาคม|ก\.\s?ค\./, 7],
  [/สิงหาคม|ส\.\s?ค\./, 8],
  [/กันยายน|ก\.\s?ย\./, 9],
  [/ตุลาคม|ต\.\s?ค\./, 10],
  [/พฤศจิกายน|พ\.\s?ย\./, 11],
  [/ธันวาคม|ธ\.\s?ค\./, 12],
  [/\bJan(?:uary)?\b/i, 1],
  [/\bFeb(?:ruary)?\b/i, 2],
  [/\bMar(?:ch)?\b/i, 3],
  [/\bApr(?:il)?\b/i, 4],
  [/\bMay\b/i, 5],
  [/\bJune?\b/i, 6],
  [/\bJuly?\b/i, 7],
  [/\bAug(?:ust)?\b/i, 8],
  [/\bSep(?:t(?:ember)?)?\b/i, 9],
  [/\bOct(?:ober)?\b/i, 10],
  [/\bNov(?:ember)?\b/i, 11],
  [/\bDec(?:ember)?\b/i, 12],
];
const MONTH_SRC = MONTHS.map(([re]) => re.source).join("|");
// วัน (- วัน) เดือน (พ.ศ./ค.ศ.) (ปี)
const DATE_RE = new RegExp(`(\\d{1,2})\\s*(?:(?:-|–|ถึง)\\s*(\\d{1,2})\\s*)?(${MONTH_SRC})\\s*(?:(?:พ\\.\\s?ศ\\.|ค\\.\\s?ศ\\.)\\s*)?(\\d{4}|\\d{2}(?!\\d))?`, "i");
const WEEKDAY_RE = /(?:วัน)?(?:จันทร์|อังคาร|พุธ|พฤหัสบดี|พฤหัส|ศุกร์|เสาร์|อาทิตย์)(?:ที่)?|\b(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*\.?/gi;
const SKIP_RE = /ประกาศ\s*ณ|ลงวันที่|ให้ไว้\s*ณ|มีผลตั้งแต่/;

export interface ParsedHoliday {
  date: string;
  name: string;
}

const pad = (n: number) => String(n).padStart(2, "0");
const validDate = (y: number, m: number, d: number) => {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
};

/**
 * ข้อความประกาศ → วันหยุดของปี year (เรียงตามวัน ไม่ซ้ำวัน)
 * อ่านทีละบรรทัด: "วัน … ที่ 13 – 15 เมษายน 2569 วันสงกรานต์" — ชื่อ = ข้อความที่เหลือหลังตัดวันที่/ชื่อวัน/ลำดับ
 * ปี พ.ศ. แปลงเป็น ค.ศ., ไม่ระบุปี = year, วันที่ไม่ใช่ปี year (เช่น วันที่ลงประกาศ) = ไม่นับ
 */
export function parseHolidays(text: string, year: number): ParsedHoliday[] {
  const out = new Map<string, string>();
  const normalized = text.replace(/[๐-๙]/g, (c) => String(THAI_DIGITS.indexOf(c))).replace(/​/g, "");
  for (const raw of normalized.split(/\r?\n/)) {
    const line = raw.replace(/\s+/g, " ").trim();
    if (!line || SKIP_RE.test(line)) continue;
    const m = DATE_RE.exec(line);
    if (!m) continue;
    const month = MONTHS.find(([re]) => re.test(m[3]))?.[1];
    if (!month) continue;
    let y = m[4] ? Number(m[4]) : year;
    // ปีย่อ 2 หลัก: ≥ 50 = พ.ศ. 25xx (เช่น 69 = 2569), นอกนั้น = ค.ศ. 20xx
    if (m[4]?.length === 2) y = y >= 50 ? 2500 + y : 2000 + y;
    if (y > 2400) y -= 543;
    if (y !== year) continue;
    const from = Number(m[1]);
    const to = m[2] ? Number(m[2]) : from;
    if (to < from || to - from > 10) continue;
    const name = (line.slice(0, m.index) + " " + line.slice(m.index + m[0].length))
      .replace(WEEKDAY_RE, " ")
      .replace(/^\s*(?:\d{1,2}|[ก-ฮ])\s*[.)]\s*/, "")
      .replace(/วันที่|^ที่\s/g, " ")
      .replace(/[|:;•·]+/g, " ")
      .replace(/^[\s\-–,.]+|[\s\-–,.]+$/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 255);
    for (let d = from; d <= to; d++) {
      if (!validDate(y, month, d)) continue;
      const date = `${y}-${pad(month)}-${pad(d)}`;
      if (!out.has(date) || (!out.get(date) && name)) out.set(date, name);
    }
  }
  return [...out.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, name]) => ({ date, name }));
}
