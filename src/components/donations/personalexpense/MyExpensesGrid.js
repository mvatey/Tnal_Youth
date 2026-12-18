"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, FileText, PlusCircle, Search, Trash2, X } from "lucide-react";

import DateRangePicker from "@/components/forms/DateRangePicker";
import FormDate from "@/components/forms/FormDate";
import SaveButton from "@/components/forms/SaveButton";
import SaveAlert from "@/components/forms/savealert";
import SearchableSelect from "@/components/forms/SearchableSelect";
import { ReceiptIcon } from "@/components/donations/monthlydonation/AddDonationTableRow";
import Pagination from "@/components/navigation/Pagination";
import { useBranch } from "@/context/BranchContext";
import { useLanguage } from "@/context/LanguageContext";
import { describeUploadError } from "@/lib/uploadErrors";

import useExpenseLeaveGuard from "./useExpenseLeaveGuard";

import {
  ExpenseSummaryCards,
  ExpenseTotalsBox,
  FileLink,
  expenseFetch,
  pickLocale,
  todayIso,
} from "./expenseShared";

const inputClass =
  "h-[34px] w-full min-w-0 rounded-lg border border-border bg-bg-page-white px-2 text-xs text-text-primary outline-none transition focus:border-secondary disabled:bg-bg-page-gray";

// Column widths add up to 100%, so the table always fits its box and never
// needs a horizontal scrollbar.
const COLUMN_WIDTHS = ["5%", "23%", "12%", "10%", "21%", "13%", "8%", "8%"];

// With the branch column, for someone who serves more than one branch.
const COLUMN_WIDTHS_WITH_BRANCH = ["4%", "17%", "10%", "9%", "16%", "13%", "12%", "10%", "9%"];

const ROWS_PER_PAGE = 10;

function toRow(item, nextKey) {
  return {
    key: nextKey(),
    id: item.id,
    name: item.name || "",
    amountKhr: Number(item.amountKhr) ? String(Number(item.amountKhr)) : "",
    amountUsd: Number(item.amountUsd) ? String(Number(item.amountUsd)) : "",
    activityId: item.activityId == null ? "" : String(item.activityId),
    branchId: item.branchId == null ? "" : String(item.branchId),
    branchNameKm: item.branchNameKm || "",
    branchNameEn: item.branchNameEn || "",
    spentOn: item.spentOn || todayIso(),
    files: Array.isArray(item.files) ? item.files : [],
    newFiles: [],
    dirty: false,
  };
}

function blankRow(nextKey, branchId = "") {
  return {
    key: nextKey(),
    id: null,
    name: "",
    amountKhr: "",
    amountUsd: "",
    activityId: "",
    branchId,
    branchNameKm: "",
    branchNameEn: "",
    spentOn: todayIso(),
    files: [],
    newFiles: [],
    dirty: true,
  };
}

// A new row nobody has typed into yet: it is not a change, and it is not
// saved.
function isUntouchedNewRow(row) {
  return (
    row.id == null &&
    !row.name.trim() &&
    !row.amountKhr &&
    !row.amountUsd &&
    !row.activityId &&
    row.files.length === 0 &&
    row.newFiles.length === 0
  );
}

export default function MyExpensesGrid({ onBack = null }) {
  const { t, locale } = useLanguage();

  const keyCounter = useRef(0);
  const nextKey = useCallback(() => {
    keyCounter.current += 1;

    return `row-${keyCounter.current}`;
  }, []);

  const [rows, setRows] = useState([]);
  const [deletedIds, setDeletedIds] = useState([]);
  const [activities, setActivities] = useState([]);
  const [branchOptions, setBranchOptions] = useState([]);
  const [defaultBranchId, setDefaultBranchId] = useState("");
  const { selectedBranch: sidebarBranch } = useBranch();

  const [search, setSearch] = useState("");
  const [range, setRange] = useState({ from: "", to: "" });
  const [page, setPage] = useState(1);
  const [jumpToKey, setJumpToKey] = useState(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [showSaved, setShowSaved] = useState(false);

  const loadRows = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const data = await expenseFetch(
        "/mine",
        {},
        t("donationPage.expenseLoadFailed"),
      );

      setRows((Array.isArray(data?.items) ? data.items : []).map((item) => toRow(item, nextKey)));
      setDeletedIds([]);
    } catch (loadError) {
      setError(loadError.message || t("donationPage.expenseLoadFailed"));
    } finally {
      setLoading(false);
    }
  }, [nextKey, t]);

  useEffect(() => {
    loadRows();
  }, [loadRows]);

  // The activity picker.
  useEffect(() => {
    let cancelled = false;

    expenseFetch("/activities")
      .catch(() => [])
      .then((activityList) => {
        if (cancelled) return;

        setActivities(Array.isArray(activityList) ? activityList : []);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // The branches this person may record an expense under.
  useEffect(() => {
    let cancelled = false;

    expenseFetch("/branches")
      .catch(() => null)
      .then((data) => {
        if (cancelled || !data) return;

        setBranchOptions(Array.isArray(data.items) ? data.items : []);
        setDefaultBranchId(data.defaultId == null ? "" : String(data.defaultId));
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!showSaved) return undefined;

    const id = window.setTimeout(() => setShowSaved(false), 3000);

    return () => window.clearTimeout(id);
  }, [showSaved]);

  const activityLabel = useCallback(
    (id) => {
      const found = activities.find((activity) => String(activity.id) === String(id));

      return found ? pickLocale(locale, found.titleKm, found.titleEn) : "";
    },
    [activities, locale],
  );

  // "None" first, then the activities -- the picker has a search box, so a
  // long list is still quick to get through.
  const activityOptions = useMemo(
    () => [
      { value: "", labelKm: t("donationPage.expenseNoActivity"), labelEn: t("donationPage.expenseNoActivity") },
      ...activities.map((activity) => ({
        value: String(activity.id),
        labelKm: activity.titleKm || activity.titleEn || `#${activity.id}`,
        labelEn: activity.titleEn || activity.titleKm || `#${activity.id}`,
      })),
    ],
    [activities, t],
  );

  // Only offered when there is a real choice; with one branch it is just used.
  const showBranch = branchOptions.length > 1;

  // A new expense starts on the branch selected in the sidebar when it is one
  // of this person's, otherwise their usual one.
  const newRowBranchId = branchOptions.some(
    (branch) => String(branch.id) === String(sidebarBranch),
  )
    ? String(sidebarBranch)
    : defaultBranchId;

  const branchSelectOptions = useCallback(
    (row) => {
      const options = branchOptions.map((branch) => ({
        value: String(branch.id),
        labelKm: branch.nameKm || branch.nameEn || `#${branch.id}`,
        labelEn: branch.nameEn || branch.nameKm || `#${branch.id}`,
      }));

      // An expense recorded under a branch the person no longer serves still
      // shows its own branch.
      if (row.branchId && !options.some((option) => option.value === row.branchId)) {
        options.push({
          value: row.branchId,
          labelKm: row.branchNameKm || `#${row.branchId}`,
          labelEn: row.branchNameEn || row.branchNameKm || `#${row.branchId}`,
        });
      }

      return options;
    },
    [branchOptions],
  );

  // Only rows that pass the search and date filters are shown. New and
  // edited rows always stay visible, so a filter never hides work that has
  // not been saved yet.
  const visibleRows = useMemo(() => {
    const query = search.trim().toLowerCase();

    return rows.filter((row) => {
      if (row.id == null || row.dirty) return true;

      const matchesSearch =
        !query ||
        row.name.toLowerCase().includes(query) ||
        activityLabel(row.activityId).toLowerCase().includes(query);

      const matchesDate =
        (!range.from || row.spentOn >= range.from) &&
        (!range.to || row.spentOn <= range.to);

      return matchesSearch && matchesDate;
    });
  }, [rows, search, range, activityLabel]);

  const totals = useMemo(
    () =>
      visibleRows.reduce(
        (sum, row) => ({
          khr: sum.khr + (Number(row.amountKhr) || 0),
          usd: sum.usd + (Number(row.amountUsd) || 0),
        }),
        { khr: 0, usd: 0 },
      ),
    [visibleRows],
  );

  const hasUnsaved =
    rows.some((row) => row.dirty && !isUntouchedNewRow(row)) || deletedIds.length > 0;

  const totalPages = Math.max(1, Math.ceil(visibleRows.length / ROWS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * ROWS_PER_PAGE;
  const pagedRows = visibleRows.slice(pageStart, pageStart + ROWS_PER_PAGE);

  // A filter change starts again from the first page.
  useEffect(() => {
    setPage(1);
  }, [search, range.from, range.to]);

  // After adding a row, show the page it landed on.
  useEffect(() => {
    if (!jumpToKey) return;

    const index = visibleRows.findIndex((row) => row.key === jumpToKey);

    if (index >= 0) {
      setPage(Math.floor(index / ROWS_PER_PAGE) + 1);
    }

    setJumpToKey(null);
  }, [jumpToKey, visibleRows]);

  function updateRow(key, patch) {
    setRows((current) =>
      current.map((row) => (row.key === key ? { ...row, ...patch, dirty: true } : row)),
    );
  }

  function addRowAfter(key) {
    const next = blankRow(nextKey, newRowBranchId);

    setJumpToKey(next.key);
    setRows((current) => {

      if (!key) return [next, ...current];

      const index = current.findIndex((row) => row.key === key);

      if (index < 0) return [...current, next];

      return [...current.slice(0, index + 1), next, ...current.slice(index + 1)];
    });
  }

  function removeRow(row) {
    if (row.id != null) {
      setDeletedIds((current) => [...current, row.id]);
    }

    setRows((current) => current.filter((item) => item.key !== row.key));
  }

  function addFiles(row, fileList) {
    const picked = Array.from(fileList || []);

    if (picked.length === 0) return;

    updateRow(row.key, { newFiles: [...row.newFiles, ...picked] });
  }

  async function uploadFile(file) {
    const form = new FormData();

    form.append("file", file);

    const response = await fetch("/api/backend/files/attachments", {
      method: "POST",
      body: form,
    });
    const uploaded = await response.json().catch(() => null);

    if (!response.ok || !uploaded?.id) {
      throw new Error(
        describeUploadError(
          response,
          t,
          uploaded?.message || t("donationPage.expenseUploadFailed"),
        ),
      );
    }

    return uploaded.id;
  }

  async function handleSave() {
    setError("");

    const changed = rows.filter((row) => row.dirty && !isUntouchedNewRow(row));

    if (changed.length === 0 && deletedIds.length === 0) return true;

    for (const row of changed) {
      if (!row.name.trim()) {
        setError(t("donationPage.expenseNameRequired"));
        return false;
      }

      if (!row.spentOn) {
        setError(t("donationPage.expenseDateRequired"));
        return false;
      }

      if (!(Number(row.amountKhr) > 0) && !(Number(row.amountUsd) > 0)) {
        setError(t("donationPage.expenseAmountRequired"));
        return false;
      }
    }

    setSaving(true);

    try {
      const payloadRows = [];

      for (const row of changed) {
        const uploadedIds = [];

        for (const file of row.newFiles) {
          uploadedIds.push(await uploadFile(file));
        }

        payloadRows.push({
          id: row.id,
          name: row.name.trim(),
          amountKhr: Number(row.amountKhr) || 0,
          amountUsd: Number(row.amountUsd) || 0,
          activityId: row.activityId === "" ? null : Number(row.activityId),
          branchId: row.branchId === "" ? null : Number(row.branchId),
          spentOn: row.spentOn,
          fileIds: [...row.files.map((file) => file.id), ...uploadedIds],
        });
      }

      await expenseFetch(
        "/mine",
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ rows: payloadRows, deletedIds }),
        },
        t("donationPage.expenseSaveFailed"),
      );

      setShowSaved(true);
      await loadRows();

      return true;
    } catch (saveError) {
      setError(saveError.message || t("donationPage.expenseSaveFailed"));

      return false;
    } finally {
      setSaving(false);
    }
  }

  const { requestLeave, leaveModal } = useExpenseLeaveGuard(hasUnsaved, handleSave);

  const headers = [
    t("donationPage.no"),
    t("donationPage.expenseName"),
    t("donationPage.expenseKhr"),
    t("donationPage.expenseUsd"),
    t("donationPage.expenseActivity"),
    ...(showBranch ? [t("memberPage.branch")] : []),
    t("donationPage.expenseDate"),
    t("donationPage.expenseAttachments"),
    t("donationPage.action"),
  ];

  return (
    <div>
      {showSaved && (
        <div className="fixed right-6 top-6 z-[100]">
          <SaveAlert message={t("donationPage.expenseSaved")} />
        </div>
      )}

      {onBack && (
        <button
          type="button"
          onClick={() => requestLeave(onBack)}
          className="mb-4 inline-flex h-[34px] items-center justify-center gap-2 rounded-lg border border-border bg-bg-page-white px-3 text-xs font-medium text-text-secondary shadow-sm transition hover:border-secondary hover:text-secondary"
        >
          <ArrowLeft size={15} />
          {t("donationPage.expenseBack")}
        </button>
      )}

      <ExpenseSummaryCards
        totalKhr={totals.khr}
        totalUsd={totals.usd}
        count={visibleRows.length}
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
          split
          name="expenseRange"
          value={range}
          onChange={setRange}
          placeholder={t("donationPage.expenseDateRange")}
        />
      </div>

      <div className="rounded-lg border border-border bg-bg-page-white shadow-sm">
        <table className="w-full table-fixed border-collapse">
          <colgroup>
            {(showBranch ? COLUMN_WIDTHS_WITH_BRANCH : COLUMN_WIDTHS).map((width, index) => (
              <col key={index} style={{ width }} />
            ))}
          </colgroup>

          <thead>
            <tr className="h-12 border-b border-border bg-bg-page-gray text-center text-xs font-medium text-text-secondary">
              {headers.map((header, index) => (
                <th key={`${header}-${index}`} className="px-1.5">
                  {header}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {!loading &&
              pagedRows.map((row, index) => (
                <tr
                  key={row.key}
                  className="border-b border-border text-center align-middle text-sm text-text-secondary last:border-b-0"
                >
                  <td className="px-1.5">{pageStart + index + 1}</td>

                  <td className="px-1.5 py-2">
                    <input
                      className={inputClass}
                      value={row.name}
                      maxLength={255}
                      onChange={(event) => updateRow(row.key, { name: event.target.value })}
                    />
                  </td>

                  <td className="px-1.5 py-2">
                    <input
                      className={inputClass}
                      type="number"
                      min="0"
                      step="100"
                      inputMode="decimal"
                      value={row.amountKhr}
                      onChange={(event) => updateRow(row.key, { amountKhr: event.target.value })}
                      placeholder="0"
                    />
                  </td>

                  <td className="px-1.5 py-2">
                    <input
                      className={inputClass}
                      type="number"
                      min="0"
                      step="0.01"
                      inputMode="decimal"
                      value={row.amountUsd}
                      onChange={(event) => updateRow(row.key, { amountUsd: event.target.value })}
                      placeholder="0.00"
                    />
                  </td>

                  <td className="px-1.5 py-2 text-left">
                    <SearchableSelect
                      name={`expense-activity-${row.key}`}
                      value={row.activityId}
                      options={activityOptions}
                      placeholder={t("donationPage.expenseNoActivity")}
                      searchPlaceholder={t("donationPage.expenseActivity")}
                      hideScrollbar
                      autoWidth
                      onChange={(event) =>
                        updateRow(row.key, { activityId: event.target.value })
                      }
                    />
                  </td>

                  {showBranch && (
                    <td className="px-1.5 py-2 text-left">
                      <SearchableSelect
                        name={`expense-branch-${row.key}`}
                        value={row.branchId}
                        options={branchSelectOptions(row)}
                        placeholder={t("memberPage.branch")}
                        searchPlaceholder={t("memberPage.branch")}
                        hideScrollbar
                        autoWidth
                        onChange={(event) =>
                          updateRow(row.key, { branchId: event.target.value })
                        }
                      />
                    </td>
                  )}

                  <td className="px-1.5 py-2 text-left">
                    <FormDate
                      name={`expense-date-${row.key}`}
                      clearable={false}
                      value={row.spentOn}
                      onChange={(event) =>
                        updateRow(row.key, { spentOn: event.target.value })
                      }
                    />
                  </td>

                  <td className="px-1.5 py-2">
                    <div className="flex flex-wrap items-center justify-center gap-1.5">
                      {row.files.map((file) => (
                        <span key={file.id} className="group relative inline-flex">
                          <FileLink file={file} />
                          <button
                            type="button"
                            onClick={() =>
                              updateRow(row.key, {
                                files: row.files.filter((item) => item.id !== file.id),
                              })
                            }
                            className="absolute -right-1.5 -top-1.5 hidden h-4 w-4 items-center justify-center rounded-full bg-error text-white shadow group-hover:flex"
                            aria-label={t("donationPage.expenseRemoveFile")}
                            title={t("donationPage.expenseRemoveFile")}
                          >
                            <X size={10} strokeWidth={3} />
                          </button>
                        </span>
                      ))}

                      {row.newFiles.map((file, fileIndex) => (
                        <span
                          key={`${file.name}-${fileIndex}`}
                          title={file.name}
                          className="group relative inline-flex h-8 w-8 items-center justify-center rounded-md border border-dashed border-secondary/50 bg-secondary-light text-secondary"
                        >
                          <FileText size={16} strokeWidth={2.2} />
                          <button
                            type="button"
                            onClick={() =>
                              updateRow(row.key, {
                                newFiles: row.newFiles.filter((_, i) => i !== fileIndex),
                              })
                            }
                            className="absolute -right-1.5 -top-1.5 hidden h-4 w-4 items-center justify-center rounded-full bg-error text-white shadow group-hover:flex"
                            aria-label={t("donationPage.expenseRemoveFile")}
                            title={t("donationPage.expenseRemoveFile")}
                          >
                            <X size={10} strokeWidth={3} />
                          </button>
                        </span>
                      ))}

                      <label
                        title={t("donationPage.expenseAttachFiles")}
                        aria-label={t("donationPage.expenseAttachFiles")}
                        className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-secondary hover:bg-secondary-light/10"
                      >
                        <ReceiptIcon size={18} />
                        <input
                          type="file"
                          multiple
                          className="hidden"
                          accept="image/*,.pdf,.doc,.docx"
                          onChange={(event) => {
                            addFiles(row, event.target.files);
                            event.target.value = "";
                          }}
                        />
                      </label>
                    </div>
                  </td>

                  <td className="px-1.5 py-2">
                    <div className="flex items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => addRowAfter(row.key)}
                        className="text-success transition hover:scale-110"
                        aria-label={t("donationPage.expenseAddRow")}
                        title={t("donationPage.expenseAddRow")}
                      >
                        <PlusCircle size={17} />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeRow(row)}
                        className="text-error transition hover:scale-110"
                        aria-label={t("donationPage.expenseRemoveRow")}
                        title={t("donationPage.expenseRemoveRow")}
                      >
                        <Trash2 size={17} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}

            {!loading && visibleRows.length === 0 && (
              <tr>
                <td
                  colSpan={headers.length}
                  className="py-10 text-center text-sm text-text-secondary"
                >
                  <p>{t("donationPage.expenseNoData")}</p>

                  <button
                    type="button"
                    onClick={() => addRowAfter(null)}
                    className="mt-3 inline-flex h-[34px] items-center justify-center gap-2 rounded-lg bg-green-600 px-4 text-xs font-medium text-white shadow-sm transition hover:bg-emerald-700"
                  >
                    <PlusCircle size={16} />
                    {t("donationPage.expenseAddRow")}
                  </button>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Pagination currentPage={safePage} totalPages={totalPages} onPageChange={setPage} />

      <ExpenseTotalsBox totalKhr={totals.khr} totalUsd={totals.usd} />

      <div className="mt-8 flex items-center justify-end gap-4">
        {hasUnsaved && (
          <span className="text-xs text-text-secondary">
            {t("donationPage.expenseUnsaved")}
          </span>
        )}

        <SaveButton
          type="button"
          onClick={handleSave}
          disabled={saving || loading || !hasUnsaved}
        />
      </div>

      {leaveModal}
    </div>
  );
}
