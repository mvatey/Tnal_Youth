"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Building2, FileCheck2, List, MapPin, Search, Users, Venus } from "lucide-react";

import StatCard, { StatCardGrid } from "@/components/dashboard/statCard";
import DownloadButton from "@/components/forms/save";
import SaveAlert from "@/components/forms/savealert";
import SearchableSelect from "@/components/forms/SearchableSelect";
import Pagination from "@/components/navigation/Pagination";
import { useLanguage } from "@/context/LanguageContext";

const ROWS_PER_PAGE = 10;

// Branch level ids (see branch_levels): 1 province, 2 district, 3 commune.
const LEVEL_PROVINCE = "1";
const LEVEL_DISTRICT = "2";
const LEVEL_COMMUNE = "3";

async function getJson(path, fallbackMessage) {
  const response = await fetch(path, {
    credentials: "include",
    cache: "no-store",
  });
  const body = await response.json().catch(() => null);

  if (!response.ok || body?.success === false) {
    throw new Error(body?.message || fallbackMessage);
  }

  return body?.data ?? body;
}

function toOptions(items) {
  return (Array.isArray(items) ? items : []).map((item) => ({
    ...item,
    value: String(item.id),
  }));
}

function pickName(locale, km, en) {
  return locale === "en" ? en || km || "" : km || en || "";
}

function YesNo({ value, yesLabel, noLabel }) {
  if (value === true) {
    return <span className="font-medium text-success">{yesLabel}</span>;
  }

  if (value === false) {
    return <span className="font-medium text-error">{noLabel}</span>;
  }

  return <span className="text-text-mute">-</span>;
}

// The summary cards above the table, counted over every branch the filters
// match (not just the page on screen).
function BranchSummaryCards({ totals, t }) {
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
          icon={Users}
          label={t("reportPage.totalMembers")}
          value={String(totals.totalMembers)}
          iconColor="text-secondary"
          iconBg="bg-secondary-light"
        />
        <StatCard
          icon={Venus}
          label={t("reportPage.female")}
          value={`${totals.femaleMembers} / ${totals.totalMembers}`}
          iconColor="text-warning"
          iconBg="bg-warning-bg"
        />
        <StatCard
          icon={FileCheck2}
          label={t("reportPage.registeredByLaw")}
          value={`${totals.legallyRegistered} / ${totals.branches}`}
          iconColor="text-success"
          iconBg="bg-success-bg"
        />
        <StatCard
          icon={MapPin}
          label={t("reportPage.hasLocation")}
          value={`${totals.hasLocation} / ${totals.branches}`}
          iconColor="text-primary"
          iconBg="bg-secondary-light"
        />
      </StatCardGrid>
    </div>
  );
}

export default function BranchReportPanel() {
  const { t, locale } = useLanguage();

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [level, setLevel] = useState("");
  const [provinceId, setProvinceId] = useState("");
  const [districtId, setDistrictId] = useState("");
  const [communeId, setCommuneId] = useState("");

  const [provinces, setProvinces] = useState([]);
  const [districts, setDistricts] = useState([]);
  const [communes, setCommunes] = useState([]);

  const [report, setReport] = useState({ items: [], totals: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [downloading, setDownloading] = useState(false);
  const [showDownloaded, setShowDownloaded] = useState(false);

  // Which pickers a level needs: a province branch only a province, a
  // district branch a province and district, a commune branch all three.
  // With no level every picker is there to narrow the full list.
  const showDistrict = level !== LEVEL_PROVINCE;
  const showCommune = level === "" || level === LEVEL_COMMUNE;

  useEffect(() => {
    let cancelled = false;

    getJson("/api/lookups/provinces", t("reportPage.loadFailed"))
      .then((data) => {
        if (!cancelled) setProvinces(toOptions(data));
      })
      .catch(() => {
        if (!cancelled) setProvinces([]);
      });

    return () => {
      cancelled = true;
    };
  }, [t]);

  useEffect(() => {
    let cancelled = false;

    if (!provinceId) {
      setDistricts([]);
      return undefined;
    }

    getJson(
      `/api/lookups/districts?provinceId=${encodeURIComponent(provinceId)}`,
      t("reportPage.loadFailed"),
    )
      .then((data) => {
        if (!cancelled) setDistricts(toOptions(data));
      })
      .catch(() => {
        if (!cancelled) setDistricts([]);
      });

    return () => {
      cancelled = true;
    };
  }, [provinceId, t]);

  useEffect(() => {
    let cancelled = false;

    if (!districtId) {
      setCommunes([]);
      return undefined;
    }

    getJson(
      `/api/lookups/communes?districtId=${encodeURIComponent(districtId)}`,
      t("reportPage.loadFailed"),
    )
      .then((data) => {
        if (!cancelled) setCommunes(toOptions(data));
      })
      .catch(() => {
        if (!cancelled) setCommunes([]);
      });

    return () => {
      cancelled = true;
    };
  }, [districtId, t]);

  // Typing waits a moment before the table reloads.
  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedSearch(search), 300);

    return () => window.clearTimeout(id);
  }, [search]);

  // What is filtered, as the query both the table and the file are built from.
  const query = useMemo(() => {
    const params = new URLSearchParams();

    if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
    if (level) params.set("levelId", level);
    if (provinceId) params.set("provinceId", provinceId);
    if (showDistrict && districtId) params.set("districtId", districtId);
    if (showCommune && communeId) params.set("communeId", communeId);

    return params.toString();
  }, [debouncedSearch, level, provinceId, districtId, communeId, showDistrict, showCommune]);

  // The table: every branch the filters match.
  useEffect(() => {
    let cancelled = false;

    setLoading(true);
    setError("");

    getJson(
      `/api/backend/reports/branches/table${query ? `?${query}` : ""}`,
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

  // The Excel file for what is on screen; its name (built from the filters)
  // comes from the server.
  async function handleDownload() {
    if (downloading) return;

    setDownloading(true);
    setError("");

    try {
      const response = await fetch(
        `/api/backend/reports/branches/table/download?${query ? `${query}&` : ""}lang=${locale}`,
        { credentials: "include", cache: "no-store" },
      );

      if (!response.ok) {
        const body = await response.json().catch(() => null);

        throw new Error(body?.message || t("common.downloadFailed"));
      }

      const header = response.headers.get("content-disposition") || "";
      const encoded = header.match(/filename\*=UTF-8''([^;]+)/i);
      let fileName = "branch-report.xlsx";

      if (encoded) {
        try {
          fileName = decodeURIComponent(encoded[1]);
        } catch {
          // keep the fallback name
        }
      }

      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");

      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);

      setShowDownloaded(true);
    } catch (downloadError) {
      setError(downloadError.message || t("common.downloadFailed"));
    } finally {
      setDownloading(false);
    }
  }

  const levelOptions = useMemo(
    () => [
      { value: "", labelKm: t("reportPage.allLevels"), labelEn: t("reportPage.allLevels") },
      { value: LEVEL_PROVINCE, labelKm: t("reportPage.levelProvince"), labelEn: t("reportPage.levelProvince") },
      { value: LEVEL_DISTRICT, labelKm: t("reportPage.levelDistrict"), labelEn: t("reportPage.levelDistrict") },
      { value: LEVEL_COMMUNE, labelKm: t("reportPage.levelCommune"), labelEn: t("reportPage.levelCommune") },
    ],
    [t],
  );

  const withAll = (options, allLabel) => [
    { value: "", labelKm: allLabel, labelEn: allLabel },
    ...options,
  ];

  const levelLabel = (levelId) => {
    if (Number(levelId) === 1) return t("reportPage.levelProvince");
    if (Number(levelId) === 2) return t("reportPage.levelDistrict");
    if (Number(levelId) === 3) return t("reportPage.levelCommune");
    if (Number(levelId) === 4) return t("reportPage.levelCountry");

    return "";
  };

  const totalPages = Math.max(1, Math.ceil(report.items.length / ROWS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * ROWS_PER_PAGE;
  const pagedRows = report.items.slice(pageStart, pageStart + ROWS_PER_PAGE);

  const headers = [
    t("reportPage.no"),
    t("reportPage.branchName"),
    t("reportPage.branchLevel"),
    t("reportPage.totalMembers"),
    t("reportPage.female"),
    t("reportPage.registeredByLaw"),
    t("reportPage.hasLocation"),
    t("branchPage.actions"),
  ];

  const totals = report.totals || {
    branches: 0,
    totalMembers: 0,
    femaleMembers: 0,
    legallyRegistered: 0,
    hasLocation: 0,
  };

  return (
    <section className="min-h-[650px] min-w-0 rounded-md border border-border bg-bg-page-white px-4 py-4 shadow-sm sm:px-7">
      <BranchSummaryCards totals={totals} t={t} />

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

        <SearchableSelect
          name="report-branch-level"
          value={level}
          options={levelOptions}
          placeholder={t("reportPage.branchLevel")}
          filterTone
          hideScrollbar
          onChange={(event) => {
            const next = event.target.value;

            setLevel(next);

            // A picker the new level does not use must not keep filtering.
            if (next === LEVEL_PROVINCE) {
              setDistrictId("");
              setCommuneId("");
            } else if (next === LEVEL_DISTRICT) {
              setCommuneId("");
            }
          }}
        />

        <SearchableSelect
          name="report-province"
          value={provinceId}
          options={withAll(provinces, t("reportPage.allProvinces"))}
          placeholder={t("reportPage.province")}
          filterTone
          hideScrollbar
          onChange={(event) => {
            setProvinceId(event.target.value);
            setDistrictId("");
            setCommuneId("");
          }}
        />

        {showDistrict && (
          <SearchableSelect
            name="report-district"
            value={districtId}
            options={withAll(districts, t("reportPage.allDistricts"))}
            placeholder={t("reportPage.district")}
            disabled={!provinceId}
            filterTone
            hideScrollbar
            onChange={(event) => {
              setDistrictId(event.target.value);
              setCommuneId("");
            }}
          />
        )}

        {showCommune && (
          <SearchableSelect
            name="report-commune"
            value={communeId}
            options={withAll(communes, t("reportPage.allCommunes"))}
            placeholder={t("reportPage.commune")}
            disabled={!districtId}
            filterTone
            hideScrollbar
            onChange={(event) => setCommuneId(event.target.value)}
          />
        )}
      </div>

      <div className="rounded-lg border border-border bg-bg-page-white shadow-sm">
        <table className="w-full table-fixed border-collapse">
          <colgroup>
            <col style={{ width: "5%" }} />
            <col style={{ width: "22%" }} />
            <col style={{ width: "16%" }} />
            <col style={{ width: "11%" }} />
            <col style={{ width: "8%" }} />
            <col style={{ width: "13%" }} />
            <col style={{ width: "12%" }} />
            <col style={{ width: "13%" }} />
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
                      {pickName(locale, row.nameKm, row.nameEn) || row.branchCode}
                    </p>
                  </td>
                  <td className="px-3">{levelLabel(row.levelId) || "-"}</td>
                  <td className="px-3">{row.totalMembers}</td>
                  <td className="px-3">{row.femaleMembers}</td>
                  <td className="px-3">
                    <YesNo
                      value={row.legallyRegistered}
                      yesLabel={t("reportPage.yes")}
                      noLabel={t("reportPage.noValue")}
                    />
                  </td>
                  <td className="px-3">
                    <YesNo
                      value={row.hasLocation}
                      yesLabel={t("reportPage.yes")}
                      noLabel={t("reportPage.noValue")}
                    />
                  </td>
                  <td className="px-3">
                    <Link
                      href={`/branch/${row.id}`}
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
