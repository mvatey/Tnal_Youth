"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CalendarCheck, List, Search, UserCheck, Wallet } from "lucide-react";

import { formatUsd } from "@/components/donations/personalexpense/expenseShared";
import DonationTotalsCard from "@/components/donations/DonationTotalsCard";
import StatCard, { StatCardGrid } from "@/components/dashboard/statCard";
import BranchAreaFilter from "@/components/forms/BranchAreaFilter";
import DateRangePicker from "@/components/forms/DateRangePicker";
import DownloadButton from "@/components/forms/save";
import FormSelect from "@/components/forms/FormSelect";
import SaveAlert from "@/components/forms/savealert";
import Pagination from "@/components/navigation/Pagination";
import { useLanguage } from "@/context/LanguageContext";
import useBranchAreaFilter from "@/hooks/useBranchAreaFilter";
import { formatDateWithMonth } from "@/lib/formatDate";

import {
  downloadReportFile,
  getJson,
  pickName,
  toOptions,
} from "./reportShared";

const ROWS_PER_PAGE = 10;

// Same look as the searchable filters beside them.
const SELECT_CLASS = "text-[12px] font-medium";

// The cards above the table, counted over every activity the filters match
// (not just the page on screen).
function ActivitySummaryCards({ totals, t }) {
  return (
    <div className="mb-4">
      <StatCardGrid minCardWidth={200}>
        <StatCard
          icon={CalendarCheck}
          label={t("reportPage.activityCount")}
          value={String(totals.activities)}
          iconColor="text-primary"
          iconBg="bg-secondary-light"
        />
        <StatCard
          icon={UserCheck}
          label={t("reportPage.attended")}
          value={String(totals.attended)}
          iconColor="text-success"
          iconBg="bg-success-bg"
        />
        <StatCard
          icon={Wallet}
          label={t("reportPage.spentTotal")}
          value={formatUsd(totals.spendTotalUsd)}
          iconColor="text-warning"
          iconBg="bg-warning-bg"
        />
        <StatCard
          icon={Wallet}
          label={t("reportPage.spentUsdCard")}
          value={`$ ${formatUsd(totals.spendUsd)}`}
          iconColor="text-secondary"
          iconBg="bg-secondary-light"
        />
      </StatCardGrid>
    </div>
  );
}

function dateText(row, locale) {
  if (!row.startDate) return "-";

  const start = formatDateWithMonth(row.startDate, locale);

  if (!row.endDate || row.endDate === row.startDate) return start;

  return `${start} - ${formatDateWithMonth(row.endDate, locale)}`;
}

export default function ActivityReportPanel() {
  const { t, locale } = useLanguage();
  const area = useBranchAreaFilter();

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [typeId, setTypeId] = useState("");
  const [sectorId, setSectorId] = useState("");
  const [range, setRange] = useState({ from: "", to: "" });

  const [types, setTypes] = useState([]);
  const [sectors, setSectors] = useState([]);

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

  // The pick lists.
  useEffect(() => {
    let cancelled = false;

    const load = (path, set) =>
      getJson(path, t("reportPage.loadFailed"))
        .then((data) => {
          if (!cancelled) set(toOptions(data));
        })
        .catch(() => {
          if (!cancelled) set([]);
        });

    load("/api/lookups/activity-types", setTypes);
    load("/api/lookups/activity-sectors", setSectors);

    return () => {
      cancelled = true;
    };
  }, [t]);

  // What is filtered, as the query both the table and the file are built from.
  const query = useMemo(() => {
    const params = new URLSearchParams();

    if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
    if (area.value.branchId) {
      params.set("areaBranchId", area.value.branchId);
      params.set("areaMode", area.value.mode === "level" ? "level" : "branch");
    }

    if (typeId) params.set("typeId", typeId);
    if (sectorId) params.set("sectorId", sectorId);
    if (range.from) params.set("dateFrom", range.from);
    if (range.to) params.set("dateTo", range.to);

    return params.toString();
  }, [debouncedSearch, area.value.branchId, area.value.mode, typeId, sectorId, range.from, range.to]);

  // The table: every activity the filters match.
  useEffect(() => {
    let cancelled = false;

    setLoading(true);
    setError("");

    getJson(
      `/api/backend/reports/activities/table${query ? `?${query}` : ""}`,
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
        `/api/backend/reports/activities/table/download?${query ? `${query}&` : ""}lang=${locale}`,
        "activity-report.xlsx",
        t("common.downloadFailed"),
      );

      setShowDownloaded(true);
    } catch (downloadError) {
      setError(downloadError.message || t("common.downloadFailed"));
    } finally {
      setDownloading(false);
    }
  }

  const withAll = (options, allLabel) => [
    { value: "", labelKm: allLabel, labelEn: allLabel },
    ...options,
  ];

  const totalPages = Math.max(1, Math.ceil(report.items.length / ROWS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * ROWS_PER_PAGE;
  const pagedRows = report.items.slice(pageStart, pageStart + ROWS_PER_PAGE);

  const headers = [
    t("reportPage.no"),
    t("reportPage.activityName"),
    t("reportPage.colBranch"),
    t("reportPage.activityType"),
    t("reportPage.activitySector"),
    t("reportPage.colDate"),
    t("reportPage.attended"),
    t("reportPage.spentTotal"),
    t("branchPage.actions"),
  ];

  const totals = report.totals || {
    activities: 0,
    attended: 0,
    spendKhr: 0,
    spendUsd: 0,
    spendTotalUsd: 0,
  };

  return (
    <section className="min-h-[650px] min-w-0 rounded-md border border-border bg-bg-page-white px-4 py-4 shadow-sm sm:px-7">
      <ActivitySummaryCards totals={totals} t={t} />

      {error ? (
        <div className="mb-4 rounded-md border border-error/30 bg-error-bg px-4 py-3 text-sm text-error">
          {error}
        </div>
      ) : null}

      <div className="mb-4 flex flex-wrap items-start gap-3">
        <label className="block h-[34px] w-full sm:w-[230px]">
          <span className="flex h-full items-center gap-2 rounded-lg border border-border bg-bg-page-white px-3 shadow-sm">
            <Search size={16} className="shrink-0 text-text-secondary" />
            <input
              className="min-w-0 flex-1 bg-transparent text-[12px] font-medium text-text-secondary outline-none placeholder:text-text-secondary focus:placeholder-transparent"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t("reportPage.searchActivity")}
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

        <div className="w-full sm:w-[150px]">
          <FormSelect
            name="report-activity-type"
            value={typeId}
            options={withAll(types, t("reportPage.allTypes"))}
            placeholder=""
            selectClassName={SELECT_CLASS}
            onChange={(event) => setTypeId(event.target.value)}
          />
        </div>

        <div className="w-full sm:w-[150px]">
          <FormSelect
            name="report-activity-sector"
            value={sectorId}
            options={withAll(sectors, t("reportPage.allSectors"))}
            placeholder=""
            selectClassName={SELECT_CLASS}
            onChange={(event) => setSectorId(event.target.value)}
          />
        </div>

        <div className="w-full sm:w-[320px]">
          <DateRangePicker
            name="report-activity-range"
            value={range}
            onChange={setRange}
            placeholder={t("reportPage.dateRange")}
          />
        </div>
      </div>

      <div className="rounded-lg border border-border bg-bg-page-white shadow-sm">
        <table className="w-full table-fixed border-collapse">
          <colgroup>
            <col style={{ width: "4%" }} />
            <col style={{ width: "17%" }} />
            <col style={{ width: "12%" }} />
            <col style={{ width: "12%" }} />
            <col style={{ width: "9%" }} />
            <col style={{ width: "13%" }} />
            <col style={{ width: "8%" }} />
            <col style={{ width: "11%" }} />
            <col style={{ width: "14%" }} />
          </colgroup>

          <thead>
            <tr className="h-12 border-b border-border bg-bg-page-gray text-center text-xs font-medium text-text-secondary">
              {headers.map((header) => (
                <th
                  key={header}
                  className={`px-2 ${header.includes("($)") ? "whitespace-nowrap" : ""}`}
                >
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
                      {pickName(locale, row.titleKm, row.titleEn) || "-"}
                    </p>
                  </td>
                  <td className="px-3">
                    <p className="truncate">
                      {pickName(locale, row.branchNameKm, row.branchNameEn) || "-"}
                    </p>
                  </td>
                  <td className="px-3">
                    <p className="truncate">
                      {pickName(locale, row.typeKm, row.typeEn) || "-"}
                    </p>
                  </td>
                  <td className="px-3">
                    <p className="truncate">
                      {pickName(locale, row.sectorKm, row.sectorEn) || "-"}
                    </p>
                  </td>
                  <td className="px-3 text-xs">{dateText(row, locale)}</td>
                  <td className="px-3">{row.attended}</td>
                  <td className="whitespace-nowrap px-3">{formatUsd(row.spendTotalUsd)}</td>
                  <td className="px-2">
                    <Link
                      href={`/activity/${row.id}`}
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
                  {t("reportPage.noActivities")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Pagination currentPage={safePage} totalPages={totalPages} onPageChange={setPage} />

      <DonationTotalsCard
        title={t("reportPage.expend")}
        riel={Number(totals.spendKhr)}
        dollar={Number(totals.spendUsd)}
        total={Number(totals.spendTotalUsd)}
        rielLabel={t("reportPage.spentKhr")}
        dollarLabel={t("reportPage.spentUsd")}
        totalLabel={t("reportPage.spentTotal")}
      />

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
