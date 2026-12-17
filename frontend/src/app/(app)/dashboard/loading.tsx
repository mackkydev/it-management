import { Bone, LoadingLabel } from "@/components/skeletons";

/** โครงเดียวกับหน้าภาพรวม: แถบต้อนรับ → ข่าวสาร (2/3) + คอลัมน์ขวา → การ์ดตัวเลข 4 ใบ → วันลา → ใบแจ้งงาน + อุปกรณ์ที่ยืม */
export default function Loading() {
  return (
    <div className="space-y-5" aria-busy="true">
      <Bone className="h-32 rounded-2xl" />
      <LoadingLabel />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Bone className="h-96 rounded-2xl lg:col-span-2" />
        <div className="space-y-5">
          <Bone className="h-40 rounded-2xl" />
          <Bone className="h-52 rounded-2xl" />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Bone key={i} className="h-20 rounded-2xl" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Bone className="h-56 rounded-2xl" />
        <Bone className="h-56 rounded-2xl" />
      </div>
    </div>
  );
}
