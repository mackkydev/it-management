"use client";

import Link from "next/link";
import { MailIcon } from "@/components/icons";
import { Tooltip } from "@/components/tooltip";
import { useI18n } from "@/i18n/client";
import { useMenuBadge } from "./menu-badges";

/**
 * ซองจดหมายเด้งบนชื่อ/รูปผู้ใช้ เมื่อมีข้อความที่ยังไม่อ่าน (ตัวเลขเมนู /messages) — เด้งขึ้นแล้วสั่นทุก ~3 วินาทีแบบกระดิ่ง (.mail-ring)
 * ไม่มีข้อความใหม่ / เปิดอ่านครบแล้ว = ไม่แสดง; คลิก = ไปกล่องข้อความ
 * ต้องวางในกล่อง `relative` (นอกปุ่มเมนูบัญชี — ลิงก์ซ้อนในปุ่มไม่ได้) แล้วกำหนดตำแหน่งด้วย className
 */
export function MessageEnvelope({ className = "" }: { className?: string }) {
  const { t } = useI18n();
  const count = useMenuBadge("/messages");
  if (count <= 0) return null;
  const label = t("messages.unreadTooltip", { count: count > 99 ? "99+" : count });
  return (
    <span className={`absolute z-10 ${className}`}>
      <Tooltip label={label}>
        <Link
          href="/messages"
          aria-label={label}
          className="mail-ring flex h-6 w-7 cursor-pointer items-center justify-center rounded-md bg-danger-500 text-white shadow-md ring-2 ring-surface hover:bg-danger-600"
        >
          <MailIcon width={16} height={16} strokeWidth={2.4} />
        </Link>
      </Tooltip>
    </span>
  );
}
