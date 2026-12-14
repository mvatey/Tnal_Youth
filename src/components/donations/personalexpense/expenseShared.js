"use client";

import { Banknote, CircleDollarSign, FileText } from "lucide-react";

import StatCard, { StatCardGrid } from "@/components/dashboard/statCard";
import { useLanguage } from "@/context/LanguageContext";

const API = "/api/backend/personal-expenses";

// Calls the personal-expenses API and returns the unwrapped `data`. Throws an
// Error carrying the backend's own message when there is one.
export async function expenseFetch(path, options = {}, fallbackMessage = "") {
  const response = await fetch(`${API}${path}`, {
    credentials: "include",
    cache: "no-store",
    ...options,
  });
  const body = await response.json().catch(() => null);

  if (!response.ok || body?.success === false) {
    const error = new Error(body?.message || fallbackMessage);
    error.status = response.status;
    throw error;
  }

  return body?.data ?? body;
}

export function buildQuery({ from, to, search } = {}) {
  const params = new URLSearchParams();

  if (from) params.set("from", from);
  if (to) params.set("to", to);
  if (search && search.trim()) params.set("search", search.trim());

  const text = params.toString();

  return text ? `?${text}` : "";
}

export function pickLocale(locale, km, en) {
  return locale === "en" ? en || km || "" : km || en || "";
}

export function formatKhr(value) {
  return Number(value || 0).toLocaleString(undefined, {
    maximumFractionDigits: 0,
  });
}

export function formatUsd(value) {
  return Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function todayIso() {
  const now = new Date();

  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate(),
  ).padStart(2, "0")}`;
}

// The total card: riel and USD side by side, never converted into each other.
export function ExpenseTotalsCard({ totalKhr, totalUsd, label }) {
  const { t } = useLanguage();

  return (
    <div className="mt-4">
      {label ? (
        <p className="mb-2 text-sm font-semibold text-text-primary">{label}</p>
      ) : null}
      <StatCardGrid minCardWidth={240}>
        <StatCard
          icon={Banknote}
          label={t("donationPage.expenseTotalKhr")}
          value={`${formatKhr(totalKhr)} ៛`}
          iconColor="text-warning"
          iconBg="bg-warning-bg"
        />
        <StatCard
          icon={CircleDollarSign}
          label={t("donationPage.expenseTotalUsd")}
          value={`$${formatUsd(totalUsd)}`}
          iconColor="text-success"
          iconBg="bg-success-bg"
        />
      </StatCardGrid>
    </div>
  );
}

// A saved attachment, opened in a new tab like a donation receipt.
export function FileLink({ file }) {
  return (
    <a
      href={`/api/backend/files/${file.id}/content`}
      target="_blank"
      rel="noopener noreferrer"
      title={file.originalName || file.name}
      className="inline-flex max-w-[150px] items-center gap-1 rounded-md border border-secondary/20 bg-bg-page-white px-2 py-1 text-xs text-secondary transition hover:bg-secondary-light"
    >
      <FileText size={13} className="shrink-0" />
      <span className="truncate">{file.originalName || file.name || `#${file.id}`}</span>
    </a>
  );
}
