"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Coins, List, Receipt, Search, Users, Wallet } from "lucide-react";

import {
  formatKhr,
  formatUsd,
} from "@/components/donations/personalexpense/expenseShared";
import StatCard, { StatCardGrid } from "@/components/dashboard/statCard";
import BranchAreaFilter from "@/components/forms/BranchAreaFilter";
import DateRangePicker from "@/components/forms/DateRangePicker";
import DownloadButton from "@/components/forms/save";
import SaveAlert from "@/components/forms/savealert";
import Pagination from "@/components/navigation/Pagination";
import { useLanguage } from "@/context/LanguageContext";
import useBranchAreaFilter from "@/hooks/useBranchAreaFilter";

import { downloadReportFile, getJson, pickName } from "./reportShared";

const ROWS_PER_PAGE = 10;

const EMPTY_TOTALS = { people: 0, count: 0, totalKhr: 0, totalUsd: 0 };

/*
 * The "individual expense" tab of Report > Finance: one row per person who has
 * recorded personal expenses (money they spent from their own pocket), with
 * how many and the riel and dollar totals. Riel and dollars are never added
 * together here, as on the expense pages themselves. A row's Detail button
 * opens that person's expenses on the personal-expense page.
 */
export default function PersonalExpenseReportBody() {
  const { t, locale } = useLanguage();
  const area = useBranchAreaFilter();

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [range, setRange] = useState({ from: "", to: "" });

  const [report, setReport] = useState({ items: [], totals: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [downloading, setDownloading] = useState(false);
  const [showDownloaded, setShowDownloaded] = useState(false);

  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedSearch(search), 300);

    return () => window.clearTimeout(id);
  }, [search]);

  const query = useMemo(() => {
    const params = new URLSearchParams();

    if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());

    if (area.value.branchId) {
      params.set("areaBranchId", area.value.branchId);
      params.set("areaMode", area.value.mode === "level" ? "level" : "branch");
    }

    if (range.from) params.set("dateFrom", range.from);
    if (range.to) params.set("dateTo", range.to);

    return params.toString();
  }, [debouncedSearch, area.value.branchId, area.value.mode, range.from, range.to]);

  useEffect(() => {
    let cancelled = false;

    setLoading(true);
    setError("");

    getJson(
      `/api/backend/reports/finance/personal?${query}`,
      t("reportPage.loadFailed"),
    )
      .then((data) => {
        if (cancelled) return;

        setReport({
          items: Array.isArray(data?.items) ? data.items : [],
          totals: data?.totals || null,
        });
        setPage(1);
      })
      .catch((loadError) => {
        if (cancelled) return;

        setReport({ items: [], totals: null });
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
        `/api/backend/reports/finance/personal/download?${query}&lang=${locale}`,
        "individual-expense-report.xlsx",
        t("common.downloadFailed"),
      );

      setShowDownloaded(true);
    } catch (downloadError) {
      setError(downloadError.message || t("common.downloadFailed"));
    } finally {
      setDownloading(false);
    }
  }

  const totals = report.totals || EMPTY_TOTALS;

  const totalPages = Math.max(1, Math.ceil(report.items.length / ROWS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * ROWS_PER_PAGE;
  const pagedRows = report.items.slice(pageStart, pageStart + ROWS_PER_PAGE);

  const headers = [
    t("reportPage.no"),
    t("reportPage.colName"),
    t("reportPage.colBranch"),
    t("reportPage.expenseCount"),
    t("reportPage.spentKhr"),
    t("reportPage.spentUsdCard"),
    t("branchPage.actions"),
  ];

  const widths = ["5%", "22%", "20%", "12%", "15%", "13%", "13%"];

  return (
    <>
      <div className="mb-4">
        <StatCardGrid minCardWidth={200}>
          <StatCard
            icon={Users}
            label={t("reportPage.peopleCount")}
            value={String(totals.people)}
            iconColor="text-primary"
            iconBg="bg-secondary-light"
          />
          <StatCard
            icon={Receipt}
            label={t("reportPage.expenseCount")}
            value={String(totals.count)}
            iconColor="text-secondary"
            iconBg="bg-secondary-light"
          />
          <StatCard
            icon={Coins}
            label={t("reportPage.spentKhr")}
            value={`${formatKhr(totals.totalKhr)} ៛`}
            iconColor="text-warning"
            iconBg="bg-warning-bg"
          />
          <StatCard
            icon={Wallet}
            label={t("reportPage.spentUsdCard")}
            value={`$ ${formatUsd(totals.totalUsd)}`}
            iconColor="text-warning"
            iconBg="bg-warning-bg"
          />
        </StatCardGrid>
      </div>

      {error ? (
        <div className="mb-4 rounded-md border border-error/30 bg-error-bg px-4 py-3 text-sm text-error">
          {error}
        </div>
      ) : null}

      <div className="mb-4 flex flex-wrap items-start gap-3">
        <label className="block h-[34px] w-full sm:w-[210px]">
          <span className="flex h-full items-center gap-2 rounded-lg border border-border bg-bg-page-white px-3 shadow-sm">
            <Search size={16} className="shrink-0 text-text-secondary" />
            <input
              className="min-w-0 flex-1 bg-transparent text-[12px] font-medium text-text-secondary outline-none placeholder:text-text-secondary focus:placeholder-transparent"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t("reportPage.searchMember")}
            />
          </span>
        </label>

        {area.available && (
          <div className="w-full sm:w-[190px]">
            <BranchAreaFilter
              includeCountry
              areas={area.choices}
              value={area.value}
              onChange={area.setValue}
              placeholder={t("memberPage.areaFilterPlaceholder")}
            />
          </div>
        )}

        <div className="w-full sm:w-[320px]">
          <DateRangePicker
            name="report-personal-expense-range"
            value={range}
            onChange={setRange}
            placeholder={t("reportPage.dateRange")}
          />
        </div>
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
                <th key={header} className="px-2">
                  {header}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {pagedRows.map((row, index) => (
              <tr
                key={row.userId}
                className={`h-12 border-b border-border text-center text-sm text-text-secondary transition-opacity last:border-b-0 ${
                  loading ? "opacity-50" : ""
                }`}
              >
                <td className="px-3">{pageStart + index + 1}</td>
                <td className="px-3 text-left">
                  <p className="truncate text-text-primary">
                    {pickName(locale, row.nameKm, row.nameEn) || "-"}
                  </p>
                </td>
                <td className="px-3">
                  <p className="truncate">
                    {pickName(locale, row.branchNameKm, row.branchNameEn) || "-"}
                  </p>
                </td>
                <td className="px-3">{row.count}</td>
                <td className="whitespace-nowrap px-3">{formatKhr(row.totalKhr)}</td>
                <td className="whitespace-nowrap px-3 font-medium text-text-primary">
                  {formatUsd(row.totalUsd)}
                </td>
                <td className="px-2">
                  <Link
                    href={`/donation/personalexpense?person=${row.userId}`}
                    className="mx-auto flex h-[22px] w-fit max-w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-[8px] bg-primary px-3 text-[10px] font-Regular text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-primary-hover hover:shadow-sm active:translate-y-0"
                  >
                    <List size={14} />
                    {t("activityPage.detail")}
                  </Link>
                </td>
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

      <div
        className="ml-auto mt-5 w-full max-w-[360px] rounded-lg border border-border bg-bg-page-white p-4"
        aria-live="polite"
      >
        <h3 className="mb-3 font-bold text-secondary">{t("reportPage.expend")}</h3>

        <div className="flex justify-between gap-5 text-sm text-text-secondary">
          <span>{t("reportPage.spentKhr")}</span>
          <span className="font-semibold text-text-primary">
            {formatKhr(totals.totalKhr)} ៛
          </span>
        </div>

        <div className="mt-2 flex justify-between gap-5 text-sm text-text-secondary">
          <span>{t("reportPage.spentUsdCard")}</span>
          <span className="font-semibold text-text-primary">
            {formatUsd(totals.totalUsd)} $
          </span>
        </div>
      </div>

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
    </>
  );
}
