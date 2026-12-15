"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CloudUpload, FileText, Plus, Search, Trash2, X } from "lucide-react";

import DateRangePicker from "@/components/forms/DateRangePicker";
import FormDate from "@/components/forms/FormDate";
import SaveButton from "@/components/forms/SaveButton";
import SaveAlert from "@/components/forms/savealert";
import SearchableSelect from "@/components/forms/SearchableSelect";
import { useLanguage } from "@/context/LanguageContext";
import { describeUploadError } from "@/lib/uploadErrors";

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
const COLUMN_WIDTHS = ["4%", "17%", "11%", "10%", "9%", "17%", "13%", "10%", "9%"];

function toRow(item, nextKey) {
  return {
    key: nextKey(),
    id: item.id,
    name: item.name || "",
    categoryId: item.categoryId == null ? "" : String(item.categoryId),
    amountKhr: Number(item.amountKhr) ? String(Number(item.amountKhr)) : "",
    amountUsd: Number(item.amountUsd) ? String(Number(item.amountUsd)) : "",
    activityId: item.activityId == null ? "" : String(item.activityId),
    spentOn: item.spentOn || todayIso(),
    files: Array.isArray(item.files) ? item.files : [],
    newFiles: [],
    dirty: false,
  };
}

function blankRow(nextKey) {
  return {
    key: nextKey(),
    id: null,
    name: "",
    categoryId: "",
    amountKhr: "",
    amountUsd: "",
    activityId: "",
    spentOn: todayIso(),
    files: [],
    newFiles: [],
    dirty: true,
  };
}

export default function MyExpensesGrid() {
  const { t, locale } = useLanguage();

  const keyCounter = useRef(0);
  const nextKey = useCallback(() => {
    keyCounter.current += 1;

    return `row-${keyCounter.current}`;
  }, []);

  const [rows, setRows] = useState([]);
  const [deletedIds, setDeletedIds] = useState([]);
  const [categories, setCategories] = useState([]);
  const [activities, setActivities] = useState([]);

  const [search, setSearch] = useState("");
  const [range, setRange] = useState({ from: "", to: "" });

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

  // The category and activity dropdowns.
  useEffect(() => {
    let cancelled = false;

    Promise.all([
      expenseFetch("/categories").catch(() => []),
      expenseFetch("/activities").catch(() => []),
    ]).then(([categoryList, activityList]) => {
      if (cancelled) return;

      setCategories(Array.isArray(categoryList) ? categoryList : []);
      setActivities(Array.isArray(activityList) ? activityList : []);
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

  const categoryLabel = useCallback(
    (id) => {
      const found = categories.find((category) => String(category.id) === String(id));

      return found ? pickLocale(locale, found.labelKm, found.labelEn) : "";
    },
    [categories, locale],
  );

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
        categoryLabel(row.categoryId).toLowerCase().includes(query) ||
        activityLabel(row.activityId).toLowerCase().includes(query);

      const matchesDate =
        (!range.from || row.spentOn >= range.from) &&
        (!range.to || row.spentOn <= range.to);

      return matchesSearch && matchesDate;
    });
  }, [rows, search, range, categoryLabel, activityLabel]);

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

  const hasUnsaved = rows.some((row) => row.dirty) || deletedIds.length > 0;

  function updateRow(key, patch) {
    setRows((current) =>
      current.map((row) => (row.key === key ? { ...row, ...patch, dirty: true } : row)),
    );
  }

  function addRowAfter(key) {
    setRows((current) => {
      const next = blankRow(nextKey);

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

    const changed = rows.filter((row) => row.dirty);

    for (const row of changed) {
      if (!row.name.trim()) {
        setError(t("donationPage.expenseNameRequired"));
        return;
      }

      if (!row.spentOn) {
        setError(t("donationPage.expenseDateRequired"));
        return;
      }

      if (!(Number(row.amountKhr) > 0) && !(Number(row.amountUsd) > 0)) {
        setError(t("donationPage.expenseAmountRequired"));
        return;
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
          categoryId: row.categoryId === "" ? null : Number(row.categoryId),
          amountKhr: Number(row.amountKhr) || 0,
          amountUsd: Number(row.amountUsd) || 0,
          activityId: row.activityId === "" ? null : Number(row.activityId),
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
    } catch (saveError) {
      setError(saveError.message || t("donationPage.expenseSaveFailed"));
    } finally {
      setSaving(false);
    }
  }

  const headers = [
    t("donationPage.no"),
    t("donationPage.expenseName"),
    t("donationPage.expenseCategory"),
    t("donationPage.expenseKhr"),
    t("donationPage.expenseUsd"),
    t("donationPage.expenseActivity"),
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
          name="expenseRange"
          value={range}
          onChange={setRange}
          placeholder={t("donationPage.expenseDateRange")}
        />
      </div>

      <div className="rounded-lg border border-border bg-bg-page-white shadow-sm">
        <table className="w-full table-fixed border-collapse">
          <colgroup>
            {COLUMN_WIDTHS.map((width, index) => (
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
              visibleRows.map((row, index) => (
                <tr
                  key={row.key}
                  className="border-b border-border text-center align-top text-sm text-text-secondary last:border-b-0"
                >
                  <td className="px-1.5 pt-4">{index + 1}</td>

                  <td className="px-1.5 py-2">
                    <input
                      className={inputClass}
                      value={row.name}
                      maxLength={255}
                      onChange={(event) => updateRow(row.key, { name: event.target.value })}
                      placeholder={t("donationPage.expenseNamePlaceholder")}
                    />
                  </td>

                  <td className="px-1.5 py-2">
                    <select
                      className={inputClass}
                      value={row.categoryId}
                      onChange={(event) => updateRow(row.key, { categoryId: event.target.value })}
                    >
                      <option value="">{t("donationPage.expenseCategoryPlaceholder")}</option>
                      {categories.map((category) => (
                        <option key={category.id} value={category.id}>
                          {pickLocale(locale, category.labelKm, category.labelEn)}
                        </option>
                      ))}
                    </select>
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

                  <td className="px-1.5 py-2 text-left">
                    <FormDate
                      name={`expense-date-${row.key}`}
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
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-border bg-bg-page-gray text-text-secondary transition hover:border-secondary hover:text-secondary"
                      >
                        <CloudUpload size={16} />
                        <input
                          type="file"
                          multiple
                          className="sr-only"
                          accept="image/*,.pdf,.doc,.docx"
                          onChange={(event) => {
                            addFiles(row, event.target.files);
                            event.target.value = "";
                          }}
                        />
                      </label>
                    </div>
                  </td>

                  <td className="px-1.5 pt-2">
                    <div className="inline-flex items-center justify-center gap-1">
                      <button
                        type="button"
                        onClick={() => addRowAfter(row.key)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-success transition hover:bg-success-bg"
                        aria-label={t("donationPage.expenseAddRow")}
                        title={t("donationPage.expenseAddRow")}
                      >
                        <Plus size={18} />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeRow(row)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-error transition hover:bg-error-bg"
                        aria-label={t("donationPage.expenseRemoveRow")}
                        title={t("donationPage.expenseRemoveRow")}
                      >
                        <Trash2 size={16} />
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
                    <Plus size={16} />
                    {t("donationPage.expenseAddRow")}
                  </button>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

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
    </div>
  );
}
