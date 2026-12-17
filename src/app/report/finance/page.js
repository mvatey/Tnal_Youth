"use client";

import FinanceReportPanel from "@/components/report/FinanceReportPanel";
import ReportTabs from "@/components/report/ReportTabs";

export default function FinanceReportPage() {
  return (
    <div className="space-y-4">
      <ReportTabs />
      <FinanceReportPanel />
    </div>
  );
}
