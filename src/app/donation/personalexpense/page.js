"use client";

import DonationTabs from "@/components/donations/DonationTabs";
import PersonalExpensePanel from "@/components/donations/personalexpense/PersonalExpensePanel";

export default function PersonalExpensePage() {
  return (
    <div className="space-y-4">
      <DonationTabs />
      <PersonalExpensePanel />
    </div>
  );
}
