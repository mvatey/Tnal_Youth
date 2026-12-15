"use client";

import ReportTabs from "@/components/report/ReportTabs";
import { useLanguage } from "@/context/LanguageContext";

export default function ActivityReportPage() {
  const { t } = useLanguage();

  return (
    <div className="space-y-4">
      <ReportTabs />
      <section className="flex min-h-[300px] items-center justify-center rounded-md border border-border bg-bg-page-white px-7 py-8 text-sm text-text-secondary shadow-sm">
        {t("reportPage.comingSoon")}
      </section>
    </div>
  );
}
