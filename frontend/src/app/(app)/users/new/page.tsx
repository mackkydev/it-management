import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { UsersIcon } from "@/components/icons";
import { PageHeader } from "@/components/page-header";
import { getI18n } from "@/i18n/server";
import { apiFetch } from "@/lib/api";
import { getCurrentUser, has, isSuperAdmin } from "@/lib/auth";
import type { ApprovalRoute, Branch, OnboardingRequest, OrgUnit, PermissionCatalog, UserFormValues } from "@/lib/types";
import { SignatureStatus } from "../[id]/edit/signature-status";
import { TwoFactorStatus } from "../[id]/edit/two-factor-status";
import { UserForm } from "../user-form";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("users.newTitle") };
}

/** ข้อมูลพนักงานจากใบคำขอสิทธิ์พนักงานใหม่ — ?onboarding={id} (ไม่มีสิทธิ์ดู / ไม่พบ = ฟอร์มว่างตามเดิม) */
async function fromOnboarding(id: string | undefined, departments: OrgUnit[], divisions: OrgUnit[]): Promise<Partial<UserFormValues> | undefined> {
  if (!id || !/^\d+$/.test(id)) return undefined;
  const r = await apiFetch<{ data: OnboardingRequest }>(`/onboarding/${id}`).then((x) => x.data).catch(() => null);
  if (!r) return undefined;
  // ช่อง แผนก / ฝ่าย ของใบคำขอเป็นข้อความ — ใส่ให้เฉพาะเมื่อตรงชื่อในข้อมูลหลัก
  const unit = r.department?.trim().toLowerCase();
  const dept = unit ? departments.find((d) => d.name.trim().toLowerCase() === unit) : undefined;
  const div = !dept && unit ? divisions.find((d) => d.name.trim().toLowerCase() === unit) : undefined;
  return {
    name: r.employee_name,
    job_title: r.position ?? "",
    ...(r.branch ? { branch_id: String(r.branch.id) } : {}),
    ...(dept ? { department: dept.name } : {}),
    ...(div ? { division: div.name } : {}),
  };
}

export default async function NewUserPage({ searchParams }: PageProps<"/users/new">) {
  const [user, { t }] = await Promise.all([getCurrentUser(), getI18n()]);
  if (!has(user, "users.create")) redirect("/users");
  const canAssign = has(user, "access.assign");
  const [{ data: branches }, { data: routes }, { data: departments }, { data: divisions }, catalog] = await Promise.all([
    apiFetch<{ data: Branch[] }>("/branches"),
    apiFetch<{ data: ApprovalRoute[] }>("/approval-routes"),
    apiFetch<{ data: OrgUnit[] }>("/departments"),
    apiFetch<{ data: OrgUnit[] }>("/divisions"),
    canAssign ? apiFetch<PermissionCatalog>("/permissions") : null,
  ]);
  const onboarding = (await searchParams).onboarding;
  const initial = await fromOnboarding(typeof onboarding === "string" ? onboarding : undefined, departments, divisions);

  return (
    <div className="space-y-5">
      <PageHeader icon={UsersIcon} title={t("users.newTitle")} />
      <UserForm roleNames={Object.fromEntries((catalog?.groups ?? []).map((g) => [g.key, { th: g.name_th, en: g.name_en }]))} groupOptions={catalog?.groups.filter((g) => !g.is_system) ?? []} branches={branches} routes={routes} departments={departments} divisions={divisions} canAssign={has(user, "access.assign")} superAdmin={isSuperAdmin(user)} initial={initial}
        statusCards={
          // ผู้ใช้ใหม่ยังไม่มีลายเซ็น / 2FA — แสดงสถานะให้แถวเหมือนหน้าแก้ไข (ปุ่มลบ/รีเซ็ตขึ้นเมื่อมีข้อมูลเท่านั้น จึงไม่ใช้ userId)
          <>
            <SignatureStatus userId={0} hasSignature={false} />
            {has(user, "access.manage") && <TwoFactorStatus userId={0} enabled={false} />}
          </>
        }
      />
    </div>
  );
}
