"use client";

import { Search } from "lucide-react";

import BranchAreaFilter from "@/components/forms/BranchAreaFilter";
import DateRangePicker from "@/components/forms/DateRangePicker";

/*
 * The filter row every Finance inner tab shares: a name search, the branch /
 * branch-level pick and the date range. The state lives in the Finance panel,
 * so changing tabs keeps whatever was filtered.
 */
export default function FinanceFilterRow({
  search,
  onSearch,
  searchPlaceholder,
  area,
  range,
  onRange,
  rangePlaceholder,
  areaPlaceholder,
}) {
  return (
    <div className="mb-4 flex flex-wrap items-start gap-3">
      <label className="block h-[34px] w-full sm:w-[210px]">
        <span className="flex h-full items-center gap-2 rounded-lg border border-border bg-bg-page-white px-3 shadow-sm">
          <Search size={16} className="shrink-0 text-text-secondary" />
          <input
            className="min-w-0 flex-1 bg-transparent text-[12px] font-medium text-text-secondary outline-none placeholder:text-text-secondary focus:placeholder-transparent"
            value={search}
            onChange={(event) => onSearch(event.target.value)}
            placeholder={searchPlaceholder}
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
            placeholder={areaPlaceholder}
          />
        </div>
      )}

      <div className="w-full sm:w-[420px]">
        <DateRangePicker
          split
          name="report-finance-range"
          value={range}
          onChange={onRange}
          placeholder={rangePlaceholder}
        />
      </div>
    </div>
  );
}
