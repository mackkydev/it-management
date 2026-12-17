import { CheckCheckIcon, CheckIcon } from "@/components/icons";

/** เครื่องหมายอ่านแล้ว: อ่านครบทุกคน = ถูกสองชั้น, อ่านบางคน = ถูกชั้นเดียว, ยังไม่มีใครอ่าน = ไม่แสดง */
export function ReadMark({ read, total, label }: { read: number; total: number; label: string }) {
  if (read <= 0) return null;
  const all = total > 0 && read >= total;
  const Mark = all ? CheckCheckIcon : CheckIcon;
  return <Mark width={16} height={16} strokeWidth={2.5} className="inline-block shrink-0 text-success-600 dark:text-success-400" aria-label={label} role="img" />;
}
