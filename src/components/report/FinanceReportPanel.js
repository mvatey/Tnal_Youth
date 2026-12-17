"use client";

import { useEffect, useMemo, useState } from "react";
import { Building2, Coins, Scale, Search, TrendingDown, Wallet } from "lucide-react";

import {
  formatKhr,
  formatUsd,
} from "@/components/donations/personalexpense/expenseShared";
import StatCard, { StatCardGrid } from "@/components/dashboard/statCard";
import DateRangePicker from "@/components/forms/DateRangePicker";
import DownloadButton from "@/components/forms/save";
import SaveAlert from "@/components/forms/savealert";
import Pagination from "@/components/navigation/Pagination";
import { useLanguage } from "@/context/LanguageContext";

import {
  BranchLocationSelects,
  useBranchLocationFilters,
} from "./BranchLocationFilters";
import { downloadReportFile, getJson, pickName } from "./reportShared";

const ROWS_PER_PAGE = 10;

// The three kinds of donation, each its own inner tab.
const KINDS = [
  { id: "monthly", labelKey: "donationPage.monthlyDonation" },
  { id: "activity", labelKey: "donationPage.eventDonationTitle" },
  { id: "sponsor", labelKey: "donationPage.sponsorDonations" },
];

const EMPTY_TOTALS = {
  branches: 0,
  donations: 0,
  incomeKhr: 0,
  incomeUsd: 0,
  incomeTotalUsd: 0,
  expenseKhr: 0,
  expenseUsd: 0,
  expenseTotalUsd: 0,
  balanceUsd: 0,
};

function KindTabs({ kind, onChange, t }) {
  return (
    <div
      className="mb-4 flex gap-2 overflow-x-auto border-b border-border"
      role="tablist"
    >
      {KINDS.map((item) => {
        const active = item.id === kind;

        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={`-mb-px h-10 whitespace-nowrap border-b-2 px-4 text-sm font-medium transition ${
              active
                ? "border-secondary text-secondary"
                : "border-transparent text-text-secondary hover:text-text-primary"
            }`}
          >
            {t(item.labelKey)}
          </button>
        );
      })}
    </div>
  );
}

// The cards above the table, counted over every branch the filters match
// (not just the page on screen). Expend only exists for activity donations.
function FinanceSummaryCards({ totals, hasExpense, t }) {
  return (
    <div className="mb-4">
      <StatCardGrid minCardWidth={200}>
        <StatCard
          icon={Building2}
          label={t("reportPage.branchCount")}
          value={String(totals.branches)}
          iconColor="text-primary"
          iconBg="bg-secondary-light"
        />
        <StatCard
          icon={Wallet}
          label={t("reportPage.incomeTotal")}
          value={formatUsd(totals.incomeTotalUsd)}
          iconColor="text-success"
          iconBg="bg-success-bg"
        />
        <StatCard
          icon={Coins}
          label={t("reportPage.incomeKhr")}
          value={`${formatKhr(totals.incomeKhr)} ៛`}
          iconColor="text-secondary"
          iconBg="bg-secondary-light"
        />
        <StatCard
          icon={Coins}
          label={t("reportPage.incomeUsd")}
          value={`$ ${formatUsd(totals.incomeUsd)}`}
          iconColor="text-secondary"
          iconBg="bg-secondary-light"
        />
        {hasExpense && (
          <>
            <StatCard
              icon={TrendingDown}
              label={t("reportPage.expenseTotal")}
              value={formatUsd(totals.expenseTotalUsd)}
              iconColor="text-warning"
              iconBg="bg-warning-bg"
            />
            <StatCard
              icon={Scale}
              label={t("reportPage.balance")}
              value={formatUsd(totals.balanceUsd)}
              iconColor="text-primary"
              iconBg="bg-secondary-light"
            />
          </>
        )}
      </StatCardGrid>
    </div>
  );
}

export default function FinanceReportPanel() {
  const { t, locale } = useLanguage();
  const location = useBranchLocationFilters();

  const [kind, setKind] = useState("monthly");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [range, setRange] = useState({ from: "", to: "" });

  const [report, setReport] = useState({ hasExpense: false, items: [], totals: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [downloading, setDownloading] = useState(false);
  const [showDownloaded, setShowDownloaded] = useState(false);

  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedSearch(search), 300);

    return () => window.clearTimeout(id);
  }, [search]);

  // What is filtered, as the query both the table and the file are built from.
  const query = useMemo(() => {
    const params = new URLSearchParams();

    params.set("kind", kind);

    if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());

    new URLSearchParams(location.query).forEach((value, key) => params.set(key, value));

    if (range.from) params.set("dateFrom", range.from);
    if (range.to) params.set("dateTo", range.to);

    return params.toString();
  }, [kind, debouncedSearch, location.query, range.from, range.to]);

  // The table: every branch the filters match.
  useEffect(() => {
    let cancelled = false;

    setLoading(true);
    setError("");

    getJson(
      `/api/backend/reports/finance/table?${query}`,
      t("reportPage.loadFailed"),
    )
      .then((data) => {
        if (cancelled) return;

        setReport({
          hasExpense: Boolean(data?.hasExpense),
          items: Array.isArray(data?.items) ? data.items : [],
          totals: data?.totals || null,
        });
        setPage(1);
      })
      .catch((loadError) => {
        if (cancelled) return;

        setReport({ hasExpense: false, items: [], totals: null });
        setError(loadError.message || t("reportPage.loadFailed"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [query, t]);

  useEffect(() => {
    if (!showDownloaded) return undefined;

    const id = window.setTimeout(() => setShowDownloaded(false), 3000);

    return () => window.clearTimeout(id);
  }, [showDownloaded]);

  async function handleDownload() {
    if (downloading) return;

    setDownloading(true);
    setError("");

    try {
      await downloadReportFile(
        `/api/backend/reports/finance/table/download?${query}&lang=${locale}`,
        "finance-report.xlsx",
        t("common.downloadFailed"),
      );

      setShowDownloaded(true);
    } catch (downloadError) {
      setError(downloadError.message || t("common.downloadFailed"));
    } finally {
      setDownloading(false);
    }
  }

  const levelLabel = (levelId) => {
    if (Number(levelId) === 1) return t("reportPage.levelProvince");
    if (Number(levelId) === 2) return t("reportPage.levelDistrict");
    if (Number(levelId) === 3) return t("reportPage.levelCommune");
    if (Number(levelId) === 4) return t("reportPage.levelCountry");

    return "-";
  };

  const hasExpense = report.hasExpense;
  const totals = report.totals || EMPTY_TOTALS;

  const totalPages = Math.max(1, Math.ceil(report.items.length / ROWS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * ROWS_PER_PAGE;
  const pagedRows = report.items.slice(pageStart, pageStart + ROWS_PER_PAGE);

  const headers = [
    t("reportPage.no"),
    t("reportPage.branchName"),
    t("reportPage.branchLevel"),
    t("reportPage.donationCount"),
    t("reportPage.incomeKhr"),
    t("reportPage.incomeUsd"),
    t("reportPage.incomeTotal"),
    ...(hasExpense ? [t("reportPage.expenseTotal"), t("reportPage.balance")] : []),
  ];

  const widths = hasExpense
    ? ["4%", "17%", "12%", "8%", "12%", "11%", "12%", "12%", "12%"]
    : ["5%", "23%", "15%", "10%", "16%", "15%", "16%"];

  return (
    <section className="min-h-[650px] min-w-0 rounded-md border border-border bg-bg-page-white px-4 py-4 shadow-sm sm:px-7">
      <KindTabs kind={kind} onChange={setKind} t={t} />

      <FinanceSummaryCards totals={totals} hasExpense={hasExpense} t={t} />

      {error ? (
        <div className="mb-4 rounded-md border border-error/30 bg-error-bg px-4 py-3 text-sm text-error">
          {error}
        </div>
      ) : null}

      <div className="mb-4 grid w-full grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <label className="block h-[34px] w-full">
          <span className="flex h-full items-center gap-2 rounded-lg border border-border bg-bg-page-white px-3 shadow-sm">
            <Search size={16} className="shrink-0 text-text-secondary" />
            <input
              className="min-w-0 flex-1 bg-transparent text-[12px] font-medium text-text-secondary outline-none placeholder:text-text-secondary focus:placeholder-transparent"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t("reportPage.searchBranch")}
            />
          </span>
        </label>

        <BranchLocationSelects filters={location} />

        <DateRangePicker
          name="report-finance-range"
          value={range}
          onChange={setRange}
          placeholder={t("reportPage.dateRange")}
        />
      </div>

      <div className="rounded-lg border border-border bg-bg-page-white shadow-sm">
        <table className="w-full table-fixed border-collapse">
          <colgroup>
            {widths.map((width, index) => (
              <col key={index} style={{ width }} />
            ))}
          </colgroup>

          <thead>
            <tr className="h-12 border-b border-border bg-bg-page-gray text-center text-xs font-medium text-text-secondary">
              {headers.map((header) => (
                <th key={header} className="px-3">
                  {header}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {!loading &&
              pagedRows.map((row, index) => (
                <tr
                  key={row.id}
                  className="h-12 border-b border-border text-center text-sm text-text-secondary last:border-b-0"
                >
                  <td className="px-3">{pageStart + index + 1}</td>
                  <td className="px-3 text-left">
                    <p className="truncate text-text-primary">
                      {pickName(locale, row.nameKm, row.nameEn) || "-"}
                    </p>
                  </td>
                  <td className="px-3">
                    <p className="truncate">{levelLabel(row.levelId)}</p>
                  </td>
                  <td className="px-3">{row.donations}</td>
                  <td className="whitespace-nowrap px-4 text-right">{formatKhr(row.incomeKhr)}</td>
                  <td className="whitespace-nowrap px-4 text-right">{formatUsd(row.incomeUsd)}</td>
                  <td className="whitespace-nowrap px-4 text-right font-medium text-text-primary">
                    {formatUsd(row.incomeTotalUsd)}
                  </td>
                  {hasExpense && (
                    <>
                      <td className="whitespace-nowrap px-4 text-right">
                        {formatUsd(row.expenseTotalUsd)}
                      </td>
                      <td
                        className={`whitespace-nowrap px-4 text-right font-medium ${
                          Number(row.balanceUsd) < 0 ? "text-error" : "text-text-primary"
                        }`}
                      >
                        {formatUsd(row.balanceUsd)}
                      </td>
                    </>
                  )}
                </tr>
              ))}

            {!loading && pagedRows.length === 0 && (
              <tr>
                <td
                  colSpan={headers.length}
                  className="py-10 text-center text-sm text-text-secondary"
                >
                  {t("reportPage.noData")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Pagination currentPage={safePage} totalPages={totalPages} onPageChange={setPage} />

      <div className="mt-8 flex justify-end">
        <DownloadButton
          onClick={handleDownload}
          disabled={downloading || loading || report.items.length === 0}
        />
      </div>

      {showDownloaded && (
        <div className="fixed right-6 top-6 z-[100]">
          <SaveAlert message={t("common.downloadSuccess")} />
        </div>
      )}
    </section>
  );
}
