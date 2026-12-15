"use client";

import { useState } from "react";
import { Wallet } from "lucide-react";

import useCurrentMember from "@/hooks/useCurrentMember";
import { useLanguage } from "@/context/LanguageContext";

import MyExpensesGrid from "./MyExpensesGrid";
import PeopleExpenseList from "./PeopleExpenseList";
import PersonExpenseDetail from "./PersonExpenseDetail";

// The Personal expense tab.
//
// A plain member goes straight to their own editable grid. An admin, branch
// leader or secretary starts on the list of people who have recorded
// expenses (everyone for admin, their branches' people otherwise), can open
// anyone's details read-only, and (branch leader/secretary) can switch to
// their own grid with My expenses. Admin and viewer only read the list.
export default function PersonalExpensePanel() {
  const { t } = useLanguage();
  const { member: currentMember, loading } = useCurrentMember();

  const [view, setView] = useState({ name: "people", userId: null });

  const role = currentMember?.role;
  const viewRole = currentMember?.effectiveRole || role;
  const isViewer = role === "viewer";
  const seesPeople =
    isViewer || ["admin", "secretary", "branch_leader"].includes(viewRole);
  // Viewers only read, and admin only reviews other people's expenses.
  const canRecordOwn = !isViewer && role !== "admin" && viewRole !== "admin";

  if (loading && !currentMember) {
    return null;
  }

  let title = t("donationPage.personalExpenseTitle");
  let body;

  if (!seesPeople) {
    body = <MyExpensesGrid />;
  } else if (view.name === "mine") {
    title = t("donationPage.myExpenses");
    body = <MyExpensesGrid onBack={() => setView({ name: "people", userId: null })} />;
  } else if (view.name === "detail") {
    body = (
      <PersonExpenseDetail
        userId={view.userId}
        onBack={() => setView({ name: "people", userId: null })}
      />
    );
  } else {
    title = t("donationPage.personalExpensePeopleTitle");
    body = (
      <PeopleExpenseList
        onViewDetail={(person) => setView({ name: "detail", userId: person.userId })}
      />
    );
  }

  return (
    <section className="min-h-[650px] min-w-0 rounded-md border border-border bg-bg-page-white px-4 py-4 shadow-sm sm:px-7">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-base font-semibold text-secondary">{title}</h1>

        {seesPeople && canRecordOwn && view.name === "people" && (
          <button
            type="button"
            onClick={() => setView({ name: "mine", userId: null })}
            className="inline-flex h-[34px] items-center justify-center gap-2 rounded-lg bg-green-600 px-4 text-xs font-medium text-white shadow-sm transition hover:bg-emerald-700"
          >
            <Wallet size={16} />
            {t("donationPage.myExpenses")}
          </button>
        )}
      </div>

      {body}
    </section>
  );
}
