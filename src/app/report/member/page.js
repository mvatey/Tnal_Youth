"use client";

import MemberReportPanel from "@/components/report/MemberReportPanel";
import ReportTabs from "@/components/report/ReportTabs";

export default function MemberReportPage() {
  return (
    <div className="space-y-4">
      <ReportTabs />
      <MemberReportPanel />
    </div>
  );
}
