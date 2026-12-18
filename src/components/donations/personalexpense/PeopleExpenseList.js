"use client";

import { useEffect, useMemo, useState } from "react";
import { Eye, Search } from "lucide-react";

import DateRangePicker from "@/components/forms/DateRangePicker";
import Pagination from "@/components/navigation/Pagination";
import { useLanguage } from "@/context/LanguageContext";

import {
  ExpenseSummaryCards,
  ExpenseTotalsBox,
  PeopleIcon,
  buildQuery,
  expenseFetch,
  formatKhr,
  formatUsd,
  pickLocale,
} from "./expenseShared";

const ROWS_PER_PAGE = 12;

// Everyone in scope with at least one expense: one row per person with their
// totals, and View details to open that person's expenses.
export default function PeopleExpenseList({ onViewDetail }) {
  const { t, locale } = useLanguage();

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [range, setRange] = useState({ from: "", to: "" });
  const [page, setPage] = useState(1);

  const [people, setPeople] = useState({ items: [], totals: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedSearch(search), 300);

    return () => window.clearTimeout(id);
  }, [search]);

  useEffect(() => {
    let cancelled = false;

    setLoading(true);
    setError("");

    expenseFetch(
      `/people${buildQuery({
        from: range.from,
        to: range.to,
        search: debouncedSearch,
      })}`,
      {},
      t("donationPage.expenseLoadFailed"),
    )
      .then((data) => {
        if (!cancelled) {
          setPeople({
            items: Array.isArray(data?.items) ? data.items : [],
            totals: data?.totals || null,
          });
          setPage(1);
        }
      })
      .catch((loadError) => {
        if (!cancelled) {
          setPeople({ items: [], totals: null });
          setError(loadError.message || t("donationPage.expenseLoadFailed"));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [range.from, range.to, debouncedSearch, t]);

  const totalPages = Math.max(1, Math.ceil(people.items.length / ROWS_PER_PAGE));
  const safePage = Math.min(page, totalPages);

  const pagedRows = useMemo(
    () => people.items.slice((safePage - 1) * ROWS_PER_PAGE, safePage * ROWS_PER_PAGE),
    [people.items, safePage],
  );

  const headers = [
    t("donationPage.no"),
    t("donationPage.expensePerson"),
    t("memberPage.branch"),
    t("donationPage.expenseKhr"),
    t("donationPage.expenseUsd"),
    t("donationPage.expenseEntries"),
    t("donationPage.action"),
  ];

  return (
    <div>
      <ExpenseSummaryCards
        totalKhr={people.totals?.totalKhr ?? 0}
        totalUsd={people.totals?.totalUsd ?? 0}
        count={new Set(people.items.map((item) => item.userId)).size}
        countLabel={t("donationPage.expensePeopleCount")}
        countIcon={PeopleIcon}
      />

      {error ? (
        <div className="mb-4 rounded-md border border-error/30 bg-error-bg px-4 py-3 text-sm text-error">
          {error}
        </div>
      ) : null}

      <div className="mb-4 grid w-full grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] xl:items-center">
        <label className="block h-[34px] w-full">
          <span className="flex h-full items-center gap-2 rounded-lg border border-border bg-bg-page-white px-3 shadow-sm">
            <Search size={16} className="shrink-0 text-text-secondary" />
            <input
              className="min-w-0 flex-1 bg-transparent text-[12px] font-medium text-text-secondary outline-none placeholder:text-text-secondary focus:placeholder-transparent"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t("donationPage.expensePeopleSearchPlaceholder")}
            />
          </span>
        </label>

        <DateRangePicker
          split
          name="expensePeopleRange"
          value={range}
          onChange={setRange}
          placeholder={t("donationPage.expenseDateRange")}
        />
      </div>

      <div className="rounded-lg border border-border bg-bg-page-white shadow-sm">
        <table className="w-full table-fixed border-collapse">
          <colgroup>
            <col style={{ width: "6%" }} />
            <col style={{ width: "24%" }} />
            <col style={{ width: "22%" }} />
            <col style={{ width: "13%" }} />
            <col style={{ width: "11%" }} />
            <col style={{ width: "9%" }} />
            <col style={{ width: "15%" }} />
          </colgroup>
          <thead>
            <tr className="h-12 border-b border-border bg-bg-page-gray text-center text-xs font-medium text-text-secondary">
              {headers.map((header) => (
                <th key={header} className="px-4">
                  {header}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {!loading &&
              pagedRows.map((person, index) => (
                <tr
                  key={`${person.userId}-${person.branchId ?? "none"}`}
                  className="h-11 border-b border-border text-center text-sm text-text-secondary last:border-b-0"
                >
                  <td className="px-4">{(safePage - 1) * ROWS_PER_PAGE + index + 1}</td>
                  <td className="px-4">
                    {pickLocale(locale, person.nameKm, person.nameEn) || "-"}
                  </td>
                  <td className="px-4">
                    {pickLocale(locale, person.branchNameKm, person.branchNameEn) || "-"}
                  </td>
                  <td className="whitespace-nowrap px-4">{formatKhr(person.totalKhr)} ៛</td>
                  <td className="whitespace-nowrap px-4">${formatUsd(person.totalUsd)}</td>
                  <td className="px-4">{person.count}</td>
                  <td className="px-4">
                    <button
                      type="button"
                      onClick={() => onViewDetail(person)}
                      className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-secondary/20 bg-bg-page-white px-3 text-xs font-medium text-secondary shadow-sm transition hover:bg-secondary-light"
                    >
                      <Eye size={14} />
                      {t("donationPage.expenseViewDetail")}
                    </button>
                  </td>
                </tr>
              ))}

            {!loading && pagedRows.length === 0 && (
              <tr>
                <td
                  colSpan={headers.length}
                  className="py-10 text-center text-sm text-text-secondary"
                >
                  {t("donationPage.expenseNoData")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Pagination currentPage={safePage} totalPages={totalPages} onPageChange={setPage} />

      <ExpenseTotalsBox
        totalKhr={people.totals?.totalKhr ?? 0}
        totalUsd={people.totals?.totalUsd ?? 0}
      />
    </div>
  );
}
