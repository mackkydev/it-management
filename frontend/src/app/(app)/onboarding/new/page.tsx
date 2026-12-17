import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { UserIcon } from "@/components/icons";
import { PageHeader } from "@/components/page-header";
import { getI18n } from "@/i18n/server";
import { getAccess, getCurrentUser, has } from "@/lib/auth";
import { branchOptions, orgUnitOptions } from "../load";
import { OnboardingForm } from "../onboarding-form";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("onboarding.newTitle") };
}

export default async function NewOnboardingPage() {
  const [user, { t }, can] = await Promise.all([getCurrentUser(), getI18n(), getAccess()]);
  // ผู้แจ้ง (onboarding.create) หรือฝ่ายบุคคล
  if ((!has(user, "onboarding.create") && !has(user, "onboarding.manage")) || !can("btn:onboarding:create")) redirect("/onboarding");
  return (
    <div className="space-y-5">
      <PageHeader icon={UserIcon} title={t("onboarding.newTitle")} subtitle={t("onboarding.docTitle")} />
      <OnboardingForm request={null} branches={await branchOptions()} units={await orgUnitOptions()} />
    </div>
  );
}
