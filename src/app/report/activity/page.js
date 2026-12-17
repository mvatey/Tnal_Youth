"use client";

import ActivityReportPanel from "@/components/report/ActivityReportPanel";
import ReportTabs from "@/components/report/ReportTabs";

export default function ActivityReportPage() {
  return (
    <div className="space-y-4">
      <ReportTabs />
      <ActivityReportPanel />
    </div>
  );
}
