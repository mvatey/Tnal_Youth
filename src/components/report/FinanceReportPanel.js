"use client";

import { useEffect, useMemo, useState } from "react";
import { Building2, HandCoins, List, Scale, Search, TrendingDown, Wallet } from "lucide-react";
import { useRouter } from "next/navigation";

import {
  formatKhr,
  formatUsd,
} from "@/components/donations/personalexpense/expenseShared";
import DonationTotalsCard from "@/components/donations/DonationTotalsCard";
import StatCard, { StatCardGrid } from "@/components/dashboard/statCard";
import BranchAreaFilter from "@/components/forms/BranchAreaFilter";
import DateRangePicker from "@/components/forms/DateRangePicker";
import DownloadButton from "@/components/forms/save";
import SaveAlert from "@/components/forms/savealert";
import Pagination from "@/components/navigation/Pagination";
import { useBranch } from "@/context/BranchContext";
import { useLanguage } from "@/context/LanguageContext";
import useBranchAreaFilter from "@/hooks/useBranchAreaFilter";

import PersonalExpenseReportBody from "./PersonalExpenseReportBody";
import { downloadReportFile, getJson, pickName } from "./reportShared";

const ROWS_PER_PAGE = 10;

// The three kinds of donation, each its own inner tab, and the donation page
// a row's Detail button opens for its branch.
const KINDS = [
  { id: "monthly", labelKey: "donationPage.monthlyDonation", page: "/donation" },
  { id: "activity", labelKey: "donationPage.eventDonationTitle", page: "/donation/eventdonation" },
  { id: "sponsor", labelKey: "donationPage.sponsorDonations", page: "/donation/sponsor" },
  { id: "personal", labelKey: "donationPage.personalExpense", page: "/donation/personalexpense" },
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
      className="mb-4 inline-flex max-w-full gap-1 rounded-xl border border-border bg-bg-page-gray p-1"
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
            className={`h-9 whitespace-nowrap rounded-lg px-5 text-sm transition ${
              active
                ? "bg-secondary-light font-semibold text-secondary shadow-sm"
                : "font-medium text-text-secondary hover:bg-bg-page-white hover:text-text-primary"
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
// (not just the page on screen). Monthly and sponsor donations show the total
// in dollars (riel converted) and the dollars alone; activity donations show
// money in, money out and what is left.
function FinanceSummaryCards({ totals, hasExpense, kind, t }) {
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
          icon={HandCoins}
          label={kind === "sponsor" ? t("reportPage.sponsorCount") : t("reportPage.donationCount")}
          value={String(totals.donations)}
          iconColor="text-secondary"
          iconBg="bg-secondary-light"
        />
        <StatCard
          icon={Wallet}
          label={t("reportPage.incomeTotal")}
          value={formatUsd(totals.incomeTotalUsd)}
          iconColor="text-success"
          iconBg="bg-success-bg"
        />
        {hasExpense ? (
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
        ) : (
          <StatCard
            icon={Wallet}
            label={t("reportPage.incomeUsdCard")}
            value={`$ ${formatUsd(totals.incomeUsd)}`}
            iconColor="text-secondary"
            iconBg="bg-secondary-light"
          />
        )}
      </StatCardGrid>
    </div>
  );
}

// The one box under the activity-donation table: money in, money out, and
// what is left. Same look as the other totals boxes.
function BalanceBox({ totals, t }) {
  return (
    <div
      className="ml-auto mt-5 w-full max-w-[360px] rounded-lg border border-border bg-bg-page-white p-4"
      aria-live="polite"
    >
      <h3 className="mb-3 font-bold text-secondary">{t("reportPage.balance")}</h3>

      <div className="flex justify-between gap-5 text-sm text-text-secondary">
        <span>{t("reportPage.incomeTotal")}</span>
        <span className="font-semibold text-text-primary">
          {formatUsd(totals.incomeTotalUsd)} $
        </span>
      </div>

      <div className="mt-2 flex justify-between gap-5 text-sm text-text-secondary">
        <span>{t("reportPage.expenseTotal")}</span>
        <span className="font-semibold text-text-primary">
          {formatUsd(totals.expenseTotalUsd)} $
        </span>
      </div>

      <div className="mt-3 flex justify-between gap-5 border-t border-border pt-3 font-bold text-secondary">
        <span>{t("reportPage.balance")}</span>
        <span>{formatUsd(totals.balanceUsd)} $</span>
      </div>
    </div>
  );
}

export default function FinanceReportPanel() {
  const { t, locale } = useLanguage();
  const area = useBranchAreaFilter();
  const router = useRouter();
  const { switchBranchAndOpen, isBranchScoped, isAllBranchesView } = useBranch();

  // A secretary / branch leader only ever sees their own branch, chosen in the
  // sidebar, so the row's branch becomes the sidebar branch. Everyone else
  // (admin, viewer, country staff on all branches) has the donation page's own
  // branch filter, which the address presets.
  function openBranchDonations(branchId) {
    if (isBranchScoped && !isAllBranchesView) {
      switchBranchAndOpen(branchId, detailPage);
      return;
    }

    router.push(`${detailPage}?branch=${branchId}`);
  }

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

    if (area.value.branchId) {
      params.set("areaBranchId", area.value.branchId);
      params.set("areaMode", area.value.mode === "level" ? "level" : "branch");
    }

    if (range.from) params.set("dateFrom", range.from);
    if (range.to) params.set("dateTo", range.to);

    return params.toString();
  }, [kind, debouncedSearch, area.value.branchId, area.value.mode, range.from, range.to]);

  // The table: every branch the filters match.
  useEffect(() => {
    if (kind === "personal") return undefined;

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
  const detailPage = KINDS.find((item) => item.id === kind)?.page || "/donation";

  const totalPages = Math.max(1, Math.ceil(report.items.length / ROWS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * ROWS_PER_PAGE;
  const pagedRows = report.items.slice(pageStart, pageStart + ROWS_PER_PAGE);

  const headers = [
    t("reportPage.no"),
    t("reportPage.branchName"),
    t("reportPage.branchLevel"),
    kind === "sponsor" ? t("reportPage.sponsorCount") : t("reportPage.donationCount"),
    ...(hasExpense
      ? [
          t("reportPage.incomeTotal"),
          t("reportPage.expenseTotal"),
          t("reportPage.balance"),
        ]
      : [
          t("reportPage.incomeKhr"),
          t("reportPage.incomeUsd"),
          t("reportPage.incomeTotal"),
        ]),
    t("branchPage.actions"),
  ];

  const widths = hasExpense
    ? ["5%", "19%", "13%", "10%", "13%", "13%", "13%", "14%"]
    : ["5%", "17%", "14%", "10%", "13%", "12%", "14%", "15%"];

  return (
    <section className="min-h-[650px] min-w-0 rounded-md border border-border bg-bg-page-white px-4 py-4 shadow-sm sm:px-7">
      <KindTabs kind={kind} onChange={setKind} t={t} />

      {kind === "personal" ? (
        <PersonalExpenseReportBody />
      ) : (
      <>

      <FinanceSummaryCards totals={totals} hasExpense={hasExpense} kind={kind} t={t} />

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
              placeholder={t("reportPage.searchBranch")}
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
            name="report-finance-range"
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
            {pagedRows.map((row, index) => (
                <tr
                  key={row.id}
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
                    <p className="truncate">{levelLabel(row.levelId)}</p>
                  </td>
                  <td className="px-3">{row.donations}</td>
                  {hasExpense ? (
                    <>
                      <td className="whitespace-nowrap px-3">
                        {formatUsd(row.incomeTotalUsd)}
                      </td>
                      <td className="whitespace-nowrap px-3">
                        {formatUsd(row.expenseTotalUsd)}
                      </td>
                      <td
                        className={`whitespace-nowrap px-3 font-medium ${
                          Number(row.balanceUsd) < 0 ? "text-error" : "text-text-primary"
                        }`}
                      >
                        {formatUsd(row.balanceUsd)}
                      </td>
                    </>
                  ) : (
                    <>
                      <td className="whitespace-nowrap px-3">{formatKhr(row.incomeKhr)}</td>
                      <td className="whitespace-nowrap px-3">{formatUsd(row.incomeUsd)}</td>
                      <td className="whitespace-nowrap px-3 font-medium text-text-primary">
                        {formatUsd(row.incomeTotalUsd)}
                      </td>
                    </>
                  )}
                  <td className="px-2">
                    <button
                      type="button"
                      onClick={() => openBranchDonations(row.id)}
                      className="mx-auto flex h-[22px] w-fit max-w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-[8px] bg-primary px-3 text-[10px] font-Regular text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-primary-hover hover:shadow-sm active:translate-y-0"
                    >
                      <List size={14} />
                      {t("activityPage.detail")}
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
                  {t("reportPage.noData")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Pagination currentPage={safePage} totalPages={totalPages} onPageChange={setPage} />

      {hasExpense ? (
        <BalanceBox totals={totals} t={t} />
      ) : (
        <DonationTotalsCard
          title={t("reportPage.income")}
          riel={Number(totals.incomeKhr)}
          dollar={Number(totals.incomeUsd)}
          total={Number(totals.incomeTotalUsd)}
          rielLabel={t("reportPage.incomeKhr")}
          dollarLabel={t("reportPage.incomeUsd")}
          totalLabel={t("reportPage.incomeTotal")}
        />
      )}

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
      )}
    </section>
  );
}
