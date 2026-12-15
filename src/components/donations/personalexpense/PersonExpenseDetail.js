"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, Search } from "lucide-react";

import DateRangePicker from "@/components/forms/DateRangePicker";
import { useLanguage } from "@/context/LanguageContext";
import { formatDateWithMonth } from "@/lib/formatDate";

import {
  ExpenseSummaryCards,
  ExpenseTotalsBox,
  FileLink,
  buildQuery,
  expenseFetch,
  formatKhr,
  formatUsd,
  pickLocale,
} from "./expenseShared";

// One person's expenses, read-only, with the search and date filters. The
// total card follows the filters.
export default function PersonExpenseDetail({ userId, onBack }) {
  const { t, locale } = useLanguage();

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [range, setRange] = useState({ from: "", to: "" });

  const [detail, setDetail] = useState(null);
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
      `/people/${encodeURIComponent(userId)}${buildQuery({
        from: range.from,
        to: range.to,
        search: debouncedSearch,
      })}`,
      {},
      t("donationPage.expenseLoadFailed"),
    )
      .then((data) => {
        if (!cancelled) setDetail(data);
      })
      .catch((loadError) => {
        if (!cancelled) setError(loadError.message || t("donationPage.expenseLoadFailed"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [userId, range.from, range.to, debouncedSearch, t]);

  const items = Array.isArray(detail?.items) ? detail.items : [];

  const headers = [
    t("donationPage.no"),
    t("donationPage.expenseName"),
    t("donationPage.expenseCategory"),
    t("donationPage.expenseKhr"),
    t("donationPage.expenseUsd"),
    t("donationPage.expenseActivity"),
    t("donationPage.expenseDate"),
    t("donationPage.expenseAttachments"),
  ];

  const person = detail
    ? [
        pickLocale(locale, detail.nameKm, detail.nameEn),
        pickLocale(locale, detail.branchNameKm, detail.branchNameEn),
      ]
        .filter(Boolean)
        .join(" — ")
    : "";

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex h-[34px] items-center justify-center gap-2 rounded-lg border border-border bg-bg-page-white px-3 text-xs font-medium text-text-secondary shadow-sm transition hover:border-secondary hover:text-secondary"
        >
          <ArrowLeft size={15} />
          {t("donationPage.expenseBack")}
        </button>

        <h2 className="text-base font-semibold text-secondary">{person}</h2>
      </div>

      <ExpenseSummaryCards
        totalKhr={detail?.totals?.totalKhr ?? 0}
        totalUsd={detail?.totals?.totalUsd ?? 0}
        count={items.length}
        countLabel={t("donationPage.expenseEntries")}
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
              placeholder={t("donationPage.expenseSearchPlaceholder")}
            />
          </span>
        </label>

        <DateRangePicker
          name="expenseDetailRange"
          value={range}
          onChange={setRange}
          placeholder={t("donationPage.expenseDateRange")}
        />
      </div>

      <div className="rounded-lg border border-border bg-bg-page-white shadow-sm">
        <table className="w-full table-fixed border-collapse">
          <colgroup>
            <col style={{ width: "5%" }} />
            <col style={{ width: "20%" }} />
            <col style={{ width: "11%" }} />
            <col style={{ width: "11%" }} />
            <col style={{ width: "10%" }} />
            <col style={{ width: "19%" }} />
            <col style={{ width: "14%" }} />
            <col style={{ width: "10%" }} />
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
              items.map((item, index) => (
                <tr
                  key={item.id}
                  className="border-b border-border text-center text-sm text-text-secondary last:border-b-0"
                >
                  <td className="px-4 py-3">{index + 1}</td>
                  <td className="px-4 py-3">{item.name}</td>
                  <td className="px-4 py-3">
                    {pickLocale(locale, item.categoryLabelKm, item.categoryLabelEn) || "-"}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">{formatKhr(item.amountKhr)} ៛</td>
                  <td className="whitespace-nowrap px-4 py-3">${formatUsd(item.amountUsd)}</td>
                  <td className="px-4 py-3">
                    {pickLocale(locale, item.activityTitleKm, item.activityTitleEn) || "-"}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    {formatDateWithMonth(item.spentOn, locale)}
                  </td>
                  <td className="px-4 py-3">
                    {Array.isArray(item.files) && item.files.length > 0 ? (
                      <div className="flex flex-wrap items-center justify-center gap-1.5">
                        {item.files.map((file) => (
                          <FileLink key={file.id} file={file} />
                        ))}
                      </div>
                    ) : (
                      <span className="text-xs text-text-mute">-</span>
                    )}
                  </td>
                </tr>
              ))}

            {!loading && items.length === 0 && (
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

      <ExpenseTotalsBox
        totalKhr={detail?.totals?.totalKhr ?? 0}
        totalUsd={detail?.totals?.totalUsd ?? 0}
      />
    </div>
  );
}
