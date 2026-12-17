"use client";

import { CircleDollarSign, Receipt, Users, Wallet } from "lucide-react";

import StatCard, { StatCardGrid } from "@/components/dashboard/statCard";
import DonationTotalsCard from "@/components/donations/DonationTotalsCard";
import ReceiptButton from "@/components/donations/ReceiptButton";
import { useLanguage } from "@/context/LanguageContext";
import useUsdKhrExchangeRate from "@/lib/useUsdKhrExchangeRate";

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

export function buildQuery({ from, to, search, branchId } = {}) {
  const params = new URLSearchParams();

  if (branchId) params.set("branchId", String(branchId));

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

// The summary cards at the top of the tab: everything together in dollars
// (riel converted at the current exchange rate, the same way the total box
// under the table does it), the dollars on their own, and a count -- records
// on a person's page, people on the list. The riel total sits in the box
// under the table.
export function ExpenseSummaryCards({ totalKhr, totalUsd, count, countLabel, countIcon }) {
  const { t } = useLanguage();
  const rate = useUsdKhrExchangeRate();

  const khr = Number(totalKhr) || 0;
  const usd = Number(totalUsd) || 0;
  const combined = usd + (rate ? khr / rate : 0);

  return (
    <div className="mb-4">
      <StatCardGrid minCardWidth={220}>
        <StatCard
          icon={Wallet}
          label={t("donationPage.totalAllUsd")}
          value={`$${formatUsd(combined)}`}
          iconColor="text-primary"
          iconBg="bg-secondary-light"
        />
        <StatCard
          icon={CircleDollarSign}
          label={t("donationPage.expenseTotalUsd")}
          value={`$${formatUsd(usd)}`}
          iconColor="text-success"
          iconBg="bg-success-bg"
        />
        <StatCard
          icon={countIcon || Receipt}
          label={countLabel}
          value={String(count ?? 0)}
          iconColor="text-warning"
          iconBg="bg-warning-bg"
        />
      </StatCardGrid>
    </div>
  );
}

// The total box under the table -- the same one the donation and activity
// income/expense pages use: riel, dollar, then a combined dollar total
// (riel converted at the current exchange rate).
export function ExpenseTotalsBox({ totalKhr, totalUsd }) {
  const { t } = useLanguage();
  const rate = useUsdKhrExchangeRate();

  const khr = Number(totalKhr) || 0;
  const usd = Number(totalUsd) || 0;
  const combined = usd + (rate ? khr / rate : 0);

  return (
    <DonationTotalsCard
      title={t("donationPage.expenseTotal")}
      riel={khr}
      dollar={usd}
      total={combined}
      rielLabel={t("donationPage.expenseTotalKhr")}
      dollarLabel={t("donationPage.expenseTotalUsd")}
    />
  );
}

// A saved receipt, opened in a new tab like a donation receipt.
export function FileLink({ file }) {
  return (
    <ReceiptButton
      receiptFileId={file.id}
      label={file.originalName || file.name || `#${file.id}`}
    />
  );
}

export { Users as PeopleIcon };
