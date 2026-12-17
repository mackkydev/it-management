import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { UserIcon } from "@/components/icons";
import { PageHeader } from "@/components/page-header";
import { getI18n } from "@/i18n/server";
import { getAccess, getCurrentUser, has } from "@/lib/auth";
import { branchOptions, loadOnboarding, orgUnitOptions } from "../../load";
import { OnboardingForm } from "../../onboarding-form";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("onboarding.editTitle") };
}

export default async function EditOnboardingPage({ params }: PageProps<"/onboarding/[id]/edit">) {
  const [user, { t }, can, { id }] = await Promise.all([getCurrentUser(), getI18n(), getAccess(), params]);
  if (!["onboarding.create", "onboarding.manage"].some((k) => has(user, k)) || !can("btn:onboarding:create")) redirect(`/onboarding/${/^\d+$/.test(id) ? id : ""}`);
  const { request } = await loadOnboarding(id);
  // ผู้แจ้งแก้ได้ระหว่างรอฝ่ายบุคคล, ฝ่ายบุคคลแก้ได้จนกว่าจะเสร็จ (API ตรวจซ้ำ)
  if (!request.can_edit) redirect(`/onboarding/${request.id}`);
  return (
    <div className="space-y-5">
      <PageHeader icon={UserIcon} title={t("onboarding.editTitle")} subtitle={`${request.doc_no} · ${request.employee_name}`} />
      <OnboardingForm request={request} branches={await branchOptions(request.branch)} units={await orgUnitOptions(request.department)} />
    </div>
  );
}
