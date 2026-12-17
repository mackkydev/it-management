import type { CSSProperties, ReactNode } from "react";
import type { Locale } from "@/lib/prefs";
import type { Dictionary, TFunction } from "@/i18n/types";
import type { OnboardingRequest } from "@/lib/types";
import s from "./onboarding-paper.module.css";

/** จำนวนแถวของตารางข้อ 3 ในแบบฟอร์มต้นฉบับ — มีรายการเกินนี้ แถวจะเตี้ยลงให้อยู่ในกรอบตารางเดิม */
const PAPER_ROWS = 9;
/** ความสูงของส่วนแถวในตาราง (มม.) = 9 แถว × 7.47 */
const ROWS_HEIGHT = 67.2;
/** ความกว้างคอลัมน์ (มม.) ตามเส้นตารางต้นฉบับ: ลำดับ | รายการ | รหัส | จำนวน | ราคาทุน | ส่วนกลาง | ประจำตำแหน่ง | ขอเพิ่ม | ของเดิม */
const COLS = [9.3, 56, 37.2, 9.3, 18.5, 10.1, 9.4, 9.9, 9.2];
const TICK = "✓";

const at = (left: number, top: number, extra: CSSProperties = {}): CSSProperties => ({ left: `${left}mm`, top: `${top}mm`, ...extra });

/** "YYYY-MM-DD" → [วัน, เดือน, ปี 2 หลัก] (ไทย = พ.ศ.) ตามช่อง ......../......../......... */
function dateParts(v: string | null, locale: Locale): [string, string, string] | null {
  const m = v ? /^(\d{4})-(\d{2})-(\d{2})/.exec(v) : null;
  if (!m) return null;
  const year = Number(m[1]) + (locale === "th" ? 543 : 0);
  return [String(Number(m[3])), m[2], String(year % 100).padStart(2, "0")];
}

/** วันที่เริ่มงานแบบเต็ม เช่น 28 ตุลาคม 2569 */
function longDate(v: string | null, locale: Locale): string {
  const m = v ? /^(\d{4})-(\d{2})-(\d{2})/.exec(v) : null;
  if (!m) return "";
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return new Intl.DateTimeFormat(locale === "th" ? "th-TH-u-ca-buddhist" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(d);
}

const money = (v: number | null) => (v === null ? "" : new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v));

/** ช่องติ๊ก (left/top = มุมซ้าย / กึ่งกลางแนวตั้ง) */
function Box({ left, top, on }: { left: number; top: number; on: boolean }) {
  return (
    <span className={s.box} style={at(left, top)} aria-hidden="true">
      {on ? TICK : ""}
    </span>
  );
}

/** ช่องกรอกบนเส้นทึบ: top = ตำแหน่งเส้น (มม.) */
function Line({ left, right, top, children, alignLeft = false }: { left: number; right: number; top: number; children?: ReactNode; alignLeft?: boolean }) {
  return (
    <span className={`${s.line} ${alignLeft ? s.lineLeft : ""}`} style={{ left: `${left}mm`, width: `${right - left}mm`, top: `${top - 6}mm`, height: "6mm", lineHeight: "7mm" }}>
      {children}
    </span>
  );
}

/** วันที่แบบ ......../......../......... — ค่าวัน/เดือน/ปี วางเหนือจุดแต่ละช่อง (left = ซ้ายของจุด, กว้างรวม ~22.7 มม.) */
function Dots({ left, top, value, locale }: { left: number; top: number; value: string | null; locale: Locale }) {
  const parts = dateParts(value, locale);
  return (
    <span className={s.dots} style={at(left, top)}>
      ......../......../.........
      {parts?.map((p, i) => (
        <span key={i} className={s.dotsValue} style={{ left: `${[17, 50, 83][i]}%` }}>
          {p}
        </span>
      ))}
    </span>
  );
}

/** ช่องลงนาม: เส้นทึบ → ชื่อฝ่าย → วันที่ */
function Sign({ left, right, label, value, dotsLeft, locale }: { left: number; right: number; label: string; value: string | null; dotsLeft: number; locale: Locale }) {
  return (
    <>
      <span className={s.signLine} style={{ left: `${left}mm`, width: `${right - left}mm`, top: "258.5mm" }} />
      <span className={`${s.mid} ${s.center}`} style={{ left: `${left}mm`, width: `${right - left}mm`, top: "262.6mm" }}>
        {label}
      </span>
      <Dots left={dotsLeft} top={270.6} value={value} locale={locale} />
    </>
  );
}

/**
 * ใบคำขออุปกรณ์สำนักงานและสิทธิ์การเข้าถึงข้อมูลในระบบ (FM-HRM-03) — A4 หน้าเดียว ตามแบบฟอร์มกระดาษต้นฉบับ
 * ช่องลงนามเว้นไว้ให้เซ็นด้วยมือ (เติมเฉพาะวันที่ที่บันทึกไว้)
 */
export function OnboardingPaper({ req, t, locale }: { req: OnboardingRequest; t: TFunction; locale: Locale }) {
  const p = (k: keyof Dictionary["onboarding"]["paper"]) => t(`onboarding.paper.${k}`);
  const c = req.access.checks;
  const rows = Math.max(PAPER_ROWS, req.items.length);
  const rowH = ROWS_HEIGHT / rows;

  // ข้อ 2 — คอลัมน์ช่องติ๊ก (มม.): กรอบซ้าย / ข้อความ
  const col = [
    { box: 25.2, text: 33 },
    { box: 71.7, text: 79.6 },
    { box: 109, text: 117 },
  ];
  const rowY = [78, 85.5, 93, 100.4];

  return (
    <article className={s.sheet} aria-label={p("title")}>
      {/* หัวบริษัท */}
      {/* eslint-disable-next-line @next/next/no-img-element -- ไฟล์คงที่ใน public (โลโก้จากแบบฟอร์มต้นฉบับ) */}
      <img src="/print/stec-logo-hrm.png" alt={p("logoAlt")} className={s.logo} />
      <span className={`${s.mid} ${s.nameTh}`} style={at(42.6, 15.6)}>
        {p("nameTh")}
      </span>
      <span className={`${s.mid} ${s.nameEn}`} style={at(42.6, 22.7)}>
        {p("nameEn")}
      </span>
      <span className={s.rule} style={{ top: "25.9mm" }} />
      <span className={`${s.mid} ${s.center} ${s.title}`} style={{ left: "14mm", width: "178mm", top: "30.5mm" }}>
        {p("title")}
      </span>
      <span className={s.rule} style={{ top: "34.4mm" }} />

      {/* 1. ข้อมูลพนักงาน */}
      <span className={`${s.mid} ${s.bold}`} style={at(14.6, 38.4)}>
        {p("sec1")}
      </span>
      {/* ชื่อ - สกุลภาษาอังกฤษ — เหนือช่องชื่อภาษาไทย (พื้นที่ว่างในแบบฟอร์มต้นฉบับ) */}
      <span className={`${s.mid} ${s.center}`} style={{ left: "41.8mm", width: "65.2mm", top: "39.2mm" }}>
        {req.employee_name_en}
      </span>
      {(
        [
          [46, p("name"), req.employee_name, p("position"), req.position],
          [53.4, p("department"), req.department, p("branch"), req.branch?.name ?? null],
          [60.9, p("phone"), req.phone, p("startDate"), longDate(req.work_start_date, locale)],
        ] as const
      ).map(([y, l1, v1, l2, v2]) => (
        <span key={y}>
          <span className={s.mid} style={at(23.9, y)}>
            {l1}
          </span>
          <span className={s.mid} style={at(40.6, y)}>
            :
          </span>
          <Line left={41.8} right={107} top={y + 3.2}>
            {v1}
          </Line>
          <span className={s.mid} style={at(107.4, y)}>
            {l2}
          </span>
          <span className={s.mid} style={at(124.1, y)}>
            :
          </span>
          <Line left={125.6} right={192} top={y + 3.2}>
            {v2}
          </Line>
        </span>
      ))}
      <span className={s.rule} style={{ top: "66.8mm" }} />

      {/* 2. สิทธิ์การเข้าถึงข้อมูล/ระบบอุปกรณ์สำนักงาน */}
      <span className={`${s.mid} ${s.bold}`} style={at(14.6, 70.8)}>
        {p("sec2")}
      </span>
      {(
        [
          [0, 0, c.user_network, p("userNetwork")],
          [0, 1, c.intranet, p("intranet")],
          [0, 2, c.internet, p("internet")],
          [0, 3, Boolean(req.access.other), p("other")],
          [1, 0, c.copier, p("copier")],
          [1, 1, c.phone, p("phoneSystem")],
          [1, 2, c.lan, p("lan")],
          [2, 0, c.file_server, p("fileServer")],
          [2, 1, Boolean(req.access.programs[0]), p("program")],
          [2, 2, Boolean(req.access.programs[1]), p("program")],
          [2, 3, Boolean(req.access.programs[2]), p("program")],
        ] as const
      ).map(([ci, ri, on, label]) => (
        <span key={`${ci}-${ri}`}>
          <Box left={col[ci].box} top={rowY[ri]} on={on} />
          <span className={s.mid} style={at(col[ci].text, rowY[ri])}>
            {label}
          </span>
        </span>
      ))}
      <Line left={51.1} right={107} top={rowY[3] + 3.6} alignLeft>
        {req.access.other}
      </Line>
      {[1, 2, 3].map((ri, i) => (
        <Line key={ri} left={153.5} right={192} top={rowY[ri] + 3.6}>
          {req.access.programs[i]}
        </Line>
      ))}
      {/* ช่องลงนามฝ่ายเทคโนโลยีสารสนเทศ */}
      <span className={s.signLine} style={{ left: "134.8mm", width: "47.8mm", top: "115mm" }} />
      <span className={`${s.mid} ${s.center}`} style={{ left: "134.8mm", width: "47.8mm", top: "118.8mm" }}>
        {p("it")}
      </span>
      <Dots left={147.6} top={126.4} value={req.it_signed_on} locale={locale} />
      <span className={s.rule} style={{ top: "129.5mm" }} />

      {/* 3. อุปกรณ์สำนักงาน เครื่องมือ เครื่องใช้ */}
      <span className={`${s.mid} ${s.bold}`} style={at(14.2, 133.5)}>
        {p("sec3")}
      </span>
      <table className={s.table}>
        <colgroup>
          {COLS.map((w, i) => (
            <col key={i} style={{ width: `${w}mm` }} />
          ))}
        </colgroup>
        <thead>
          <tr style={{ height: "7.4mm" }}>
            <th rowSpan={2}>{p("no")}</th>
            <th rowSpan={2}>{p("assetName")}</th>
            <th rowSpan={2}>{p("assetNo")}</th>
            <th rowSpan={2} className={s.small}>
              {p("qty1")}
              <br />
              {p("qty2")}
            </th>
            <th rowSpan={2}>{p("cost")}</th>
            <th rowSpan={2} className={s.small}>
              {p("shared1")}
              <br />
              {p("shared2")}
            </th>
            <th rowSpan={2} className={s.small}>
              {p("position1")}
              <br />
              {p("position2")}
            </th>
            <th colSpan={2}>{p("note")}</th>
          </tr>
          <tr style={{ height: "7.3mm" }}>
            <th className={s.small}>{p("noteAdd")}</th>
            <th className={s.small}>{p("noteExisting")}</th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }, (_, i) => {
            const it = req.items[i];
            return (
              <tr key={i} style={{ height: `${rowH}mm` }}>
                <td>{i + 1}.</td>
                <td className={s.cellLeft}>{it?.name}</td>
                <td className={s.cellLeft}>{it?.asset_no}</td>
                <td>{it?.quantity ?? ""}</td>
                <td className={s.cellRight}>{money(it?.cost ?? null)}</td>
                <td className={s.tick}>{it?.usage === "shared" ? TICK : ""}</td>
                <td className={s.tick}>{it?.usage === "position" ? TICK : ""}</td>
                <td className={s.tick}>{it?.note === "add" ? TICK : ""}</td>
                <td className={s.tick}>{it?.note === "existing" ? TICK : ""}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* เงื่อนไขการรับสินทรัพย์ */}
      <span className={s.mid} style={at(32.7, 227.8)}>
        {p("terms1")}
      </span>
      <span className={s.mid} style={at(23.3, 235.3)}>
        {p("terms2")}
      </span>
      <span className={s.mid} style={at(23.3, 242.7)}>
        {p("terms3")}
      </span>

      {/* ลงนาม 3 ช่อง */}
      <Sign left={22.5} right={69.3} label={p("dept")} value={req.dept_signed_on} dotsLeft={34.6} locale={locale} />
      <Sign left={78.5} right={125.2} label={p("hr")} value={req.hr_signed_on} dotsLeft={90.5} locale={locale} />
      <Sign left={134.5} right={182.6} label={p("receiver")} value={req.receiver_signed_on} dotsLeft={147.1} locale={locale} />

      {/* ท้ายกระดาษ */}
      <span className={`${s.mid} ${s.footer}`} style={at(13.8, 277)}>
        {p("original")}
      </span>
      <span className={`${s.mid} ${s.footer}`} style={at(69.7, 277)}>
        {p("copy")}
      </span>
      <span className={`${s.mid} ${s.footer}`} style={{ right: "21mm", top: "277mm" }}>
        {p("code")}
      </span>
    </article>
  );
}
