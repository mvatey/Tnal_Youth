"use client";

import BranchReportPanel from "@/components/report/BranchReportPanel";
import ReportTabs from "@/components/report/ReportTabs";

export default function BranchReportPage() {
  return (
    <div className="space-y-4">
      <ReportTabs />
      <BranchReportPanel />
    </div>
  );
}
