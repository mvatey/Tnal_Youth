"use client";

import { useEffect, useState } from "react";
import { Wallet } from "lucide-react";

import useCurrentMember from "@/hooks/useCurrentMember";
import { useLanguage } from "@/context/LanguageContext";

import { pickLocale } from "./expenseShared";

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
  const { t, locale } = useLanguage();
  const { member: currentMember, loading } = useCurrentMember();

  const [view, setView] = useState({ name: "people", userId: null, person: null, branchId: null });

  // A link such as /donation/personalexpense?person=12 (the report's Detail
  // button) opens that person's expenses straight away.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get("person");
    const branch = params.get("personBranch");

    if (id && /^\d+$/.test(id)) {
      setView({
        name: "detail",
        userId: id,
        person: null,
        branchId: branch && /^\d+$/.test(branch) ? branch : null,
      });
    }
  }, []);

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
  let subtitle = "";
  let body;

  if (!seesPeople) {
    body = <MyExpensesGrid />;
  } else if (view.name === "mine") {
    title = t("donationPage.myExpenses");
    body = <MyExpensesGrid onBack={() => setView({ name: "people", userId: null })} />;
  } else if (view.name === "detail") {
    // Whose expenses these are, next to the page title.
    subtitle = [
      pickLocale(locale, view.person?.nameKm, view.person?.nameEn),
      pickLocale(locale, view.person?.branchNameKm, view.person?.branchNameEn),
    ]
      .filter(Boolean)
      .join(" — ");
    body = (
      <PersonExpenseDetail
        userId={view.userId}
        branchId={view.branchId}
        onBack={() => setView({ name: "people", userId: null })}
        onLoaded={(data) =>
          setView((current) =>
            current.name === "detail" && !current.person
              ? { ...current, person: data }
              : current,
          )
        }
      />
    );
  } else {
    title = t("donationPage.personalExpensePeopleTitle");
    body = (
      <PeopleExpenseList
        onViewDetail={(person) =>
          setView({ name: "detail", userId: person.userId, person, branchId: person.branchId ?? null })
        }
      />
    );
  }

  return (
    <section className="min-h-[650px] min-w-0 rounded-md border border-border bg-bg-page-white px-4 py-4 shadow-sm sm:px-7">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-base font-semibold text-secondary">
          {title}
          {subtitle ? (
            <span className="ml-3 font-semibold text-text-primary">{subtitle}</span>
          ) : null}
        </h1>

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
