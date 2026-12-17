"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Cake, List, Search, UserCheck, Users, Venus } from "lucide-react";

import StatCard, { StatCardGrid } from "@/components/dashboard/statCard";
import BranchAreaFilter from "@/components/forms/BranchAreaFilter";
import FormSelect from "@/components/forms/FormSelect";
import DownloadButton from "@/components/forms/save";
import SaveAlert from "@/components/forms/savealert";
import SearchableSelect from "@/components/forms/SearchableSelect";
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

// The cards above the table, counted over every member the filters match
// (not just the page on screen).
function MemberSummaryCards({ totals, t }) {
  return (
    <div className="mb-4">
      <StatCardGrid minCardWidth={200}>
        <StatCard
          icon={Users}
          label={t("reportPage.totalMembers")}
          value={String(totals.members)}
          iconColor="text-primary"
          iconBg="bg-secondary-light"
        />
        <StatCard
          icon={Venus}
          label={t("reportPage.female")}
          value={`${totals.female} / ${totals.members}`}
          iconColor="text-warning"
          iconBg="bg-warning-bg"
        />
        <StatCard
          icon={UserCheck}
          label={t("reportPage.canElect")}
          value={`${totals.canElect} / ${totals.members}`}
          iconColor="text-success"
          iconBg="bg-success-bg"
        />
        <StatCard
          icon={Cake}
          label={t("reportPage.under18")}
          value={`${totals.under18} / ${totals.members}`}
          iconColor="text-secondary"
          iconBg="bg-secondary-light"
        />
      </StatCardGrid>
    </div>
  );
}

export default function MemberReportPanel() {
  const { t, locale } = useLanguage();
  const area = useBranchAreaFilter();

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [positionId, setPositionId] = useState("");
  const [gender, setGender] = useState("");
  const [canElect, setCanElect] = useState("");
  const [under18, setUnder18] = useState("");
  const [statusId, setStatusId] = useState("");

  const [positions, setPositions] = useState([]);
  const [genders, setGenders] = useState([]);
  const [statuses, setStatuses] = useState([]);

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

    const load = (path, set, valueOf) =>
      getJson(path, t("reportPage.loadFailed"))
        .then((data) => {
          if (!cancelled) set(toOptions(data, valueOf));
        })
        .catch(() => {
          if (!cancelled) set([]);
        });

    load("/api/lookups/positions", setPositions);
    load("/api/lookups/genders", setGenders, (item) => item.code ?? item.value ?? item.id);
    load("/api/lookups/member-statuses", setStatuses);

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

    if (positionId) params.set("positionId", positionId);
    if (gender) params.set("gender", gender);
    if (canElect) params.set("canElect", canElect);
    if (under18) params.set("under18", under18);
    if (statusId) params.set("statusId", statusId);

    return params.toString();
  }, [
    debouncedSearch,
    area.value.branchId,
    area.value.mode,
    positionId,
    gender,
    canElect,
    under18,
    statusId,
  ]);

  // The table: every member the filters match.
  useEffect(() => {
    let cancelled = false;

    setLoading(true);
    setError("");

    getJson(
      `/api/backend/reports/members/table${query ? `?${query}` : ""}`,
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
        `/api/backend/reports/members/table/download?${query ? `${query}&` : ""}lang=${locale}`,
        "member-report.xlsx",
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

  const answerOptions = (all, yes, no) => [
    { value: "", labelKm: all, labelEn: all },
    { value: "true", labelKm: yes, labelEn: yes },
    { value: "false", labelKm: no, labelEn: no },
  ];

  const genderLabel = (code) => {
    if (!code) return "-";

    const found = genders.find((option) => option.value === code);

    return found ? pickName(locale, found.labelKm, found.labelEn) : code;
  };

  const totalPages = Math.max(1, Math.ceil(report.items.length / ROWS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * ROWS_PER_PAGE;
  const pagedRows = report.items.slice(pageStart, pageStart + ROWS_PER_PAGE);

  const headers = [
    t("reportPage.no"),
    t("reportPage.colName"),
    t("reportPage.gender"),
    t("reportPage.colBranch"),
    t("reportPage.colPosition"),
    t("reportPage.colDob"),
    t("reportPage.colPhone"),
    t("branchPage.actions"),
  ];

  const totals = report.totals || { members: 0, female: 0, canElect: 0, under18: 0 };

  return (
    <section className="min-h-[650px] min-w-0 rounded-md border border-border bg-bg-page-white px-4 py-4 shadow-sm sm:px-7">
      <MemberSummaryCards totals={totals} t={t} />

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
              placeholder={t("reportPage.searchMember")}
            />
          </span>
        </label>

        {area.available && (
          <BranchAreaFilter
            includeCountry
            areas={area.choices}
            value={area.value}
            onChange={area.setValue}
            placeholder={t("memberPage.areaFilterPlaceholder")}
          />
        )}

        <SearchableSelect
          name="report-member-position"
          value={positionId}
          options={withAll(positions, t("reportPage.allPositions"))}
          placeholder={t("reportPage.colPosition")}
          filterTone
          hideScrollbar
          onChange={(event) => setPositionId(event.target.value)}
        />

        <FormSelect
          name="report-member-gender"
          value={gender}
          options={withAll(genders, t("reportPage.allGenders"))}
          placeholder=""
          selectClassName={SELECT_CLASS}
          onChange={(event) => setGender(event.target.value)}
        />

        <FormSelect
          name="report-member-elect"
          value={canElect}
          options={answerOptions(
            t("reportPage.allVoters"),
            t("reportPage.canElect"),
            t("reportPage.cannotElect"),
          )}
          placeholder=""
          selectClassName={SELECT_CLASS}
          onChange={(event) => setCanElect(event.target.value)}
        />

        <FormSelect
          name="report-member-under18"
          value={under18}
          options={answerOptions(
            t("reportPage.allAges"),
            t("reportPage.under18"),
            t("reportPage.from18"),
          )}
          placeholder=""
          selectClassName={SELECT_CLASS}
          onChange={(event) => setUnder18(event.target.value)}
        />

        <FormSelect
          name="report-member-status"
          value={statusId}
          options={withAll(statuses, t("reportPage.allStatuses"))}
          placeholder=""
          selectClassName={SELECT_CLASS}
          onChange={(event) => setStatusId(event.target.value)}
        />
      </div>

      <div className="rounded-lg border border-border bg-bg-page-white shadow-sm">
        <table className="w-full table-fixed border-collapse">
          <colgroup>
            <col style={{ width: "5%" }} />
            <col style={{ width: "19%" }} />
            <col style={{ width: "8%" }} />
            <col style={{ width: "16%" }} />
            <col style={{ width: "14%" }} />
            <col style={{ width: "14%" }} />
            <col style={{ width: "13%" }} />
            <col style={{ width: "11%" }} />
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
                  <td className="px-3">{genderLabel(row.gender)}</td>
                  <td className="px-3 text-left">
                    <p className="truncate">
                      {pickName(locale, row.branchNameKm, row.branchNameEn) || "-"}
                    </p>
                  </td>
                  <td className="px-3">
                    <p className="truncate">
                      {pickName(locale, row.positionKm, row.positionEn) || "-"}
                    </p>
                  </td>
                  <td className="whitespace-nowrap px-3">
                    {row.dateOfBirth ? formatDateWithMonth(row.dateOfBirth, locale) : "-"}
                  </td>
                  <td className="whitespace-nowrap px-3">{row.phone || "-"}</td>
                  <td className="px-3">
                    <Link
                      href={`/member/memberInfo/${row.id}`}
                      className="mx-auto flex h-[22px] w-fit items-center justify-center gap-1.5 whitespace-nowrap rounded-[8px] bg-primary px-3 text-[10px] font-Regular text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-primary-hover hover:shadow-sm active:translate-y-0"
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
                  {t("reportPage.noMembers")}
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
