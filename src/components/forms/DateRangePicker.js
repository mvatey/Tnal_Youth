"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";

import calendarData from "@/data/calendar.json";
import { useLanguage } from "@/context/LanguageContext";

const KHMER_MONTHS = Object.keys(calendarData.months);
const KHMER_WEEKDAYS = ["អា", "ច", "អ", "ព", "ព្រ", "សុ", "ស"];
const EN_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const EN_WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

function parseIsoDate(value) {
  if (!value || typeof value !== "string") {
    return null;
  }

  const [year, month, day] = value.split("-").map(Number);

  if (!year || !month || !day) {
    return null;
  }

  return new Date(year, month - 1, day);
}

function toIsoDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function formatDisplayDate(isoValue, locale = "km") {
  const date = parseIsoDate(isoValue);

  if (!date) {
    return "";
  }

  const months = locale === "en" ? EN_MONTHS : KHMER_MONTHS;
  return `${date.getDate()} ${months[date.getMonth()]}, ${date.getFullYear()}`;
}

const KHMER_DIGITS = "០១២៣៤៥៦៧៨៩";

// "5/3/2026", "05-03-2026", "05.03.2026" (Khmer digits too) -> "2026-03-05",
// or null when it isn't a real day.
function parseTypedDate(text) {
  const normalized = String(text || "")
    .trim()
    .replace(/[០-៩]/g, (digit) => String(KHMER_DIGITS.indexOf(digit)));

  const match = normalized.match(/^(\d{1,2})[\/.\-\s](\d{1,2})[\/.\-\s](\d{4})$/);

  if (!match) {
    return null;
  }

  const [, day, month, year] = match.map(Number);
  const date = new Date(year, month - 1, day);

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }

  return toIsoDate(date);
}

function formatTypedDate(isoValue) {
  const date = parseIsoDate(isoValue);

  if (!date) {
    return "";
  }

  return `${String(date.getDate()).padStart(2, "0")}/${String(date.getMonth() + 1).padStart(2, "0")}/${date.getFullYear()}`;
}

function buildMonthGrid(year, month) {
  const firstOfMonth = new Date(year, month, 1);
  const startOffset = firstOfMonth.getDay();
  const gridStart = new Date(year, month, 1 - startOffset);

  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(gridStart);
    date.setDate(gridStart.getDate() + index);

    return date;
  });
}


/*
 * One date box with its own calendar -- two of them side by side make the
 * split from/to layout. `min`/`max` (ISO) grey out days outside the allowed
 * span so the end can't be picked before the start.
 */
function DateBox({ value, onPick, onClear, placeholder, min, max, align = "left", disabled = false }) {
  const { locale } = useLanguage();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(null);
  const [viewDate, setViewDate] = useState(() => parseIsoDate(value) || new Date());
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    function handleOutsideClick(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    }

    function handleEscape(event) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  const monthGrid = useMemo(
    () => buildMonthGrid(viewDate.getFullYear(), viewDate.getMonth()),
    [viewDate],
  );

  const monthLabels = locale === "en" ? EN_MONTHS : KHMER_MONTHS;
  const weekdayLabels = locale === "en" ? EN_WEEKDAYS : KHMER_WEEKDAYS;
  // Numeric (dd/mm/yyyy) like what is typed -- short enough for two boxes in one row.
  const displayText = formatTypedDate(value);

  function openPicker() {
    if (disabled) {
      return;
    }

    setViewDate(parseIsoDate(value) || parseIsoDate(min) || parseIsoDate(max) || new Date());
    setOpen(true);
  }

  function goToMonth(offset) {
    setViewDate((previous) => new Date(previous.getFullYear(), previous.getMonth() + offset, 1));
  }

  return (
    <div ref={containerRef} className="relative min-w-0 flex-1">
      <div
        className={`
          relative flex h-[34px] w-full min-w-0 items-center gap-2 rounded-lg
          border border-border bg-bg-page-white px-3 text-base text-text-secondary
          outline-none transition focus:border-primary
          ${disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:border-primary"}
        `}
        onClick={openPicker}
      >
        <Calendar size={16} className="shrink-0 text-text-secondary" />

        <input
          type="text"
          inputMode="numeric"
          disabled={disabled}
          value={draft ?? displayText}
          placeholder={draft !== null ? (locale === "en" ? "dd/mm/yyyy" : "ថ្ងៃ/ខែ/ឆ្នាំ") : placeholder}
          onFocus={() => {
            setDraft(formatTypedDate(value));
            openPicker();
          }}
          onChange={(event) => {
            const text = event.target.value;
            setDraft(text);

            // A complete, valid date applies straight away so the calendar
            // follows what is typed.
            const iso = parseTypedDate(text);
            if (iso && !((min && iso < min) || (max && iso > max))) {
              onPick(iso);
              setViewDate(parseIsoDate(iso));
            }
          }}
          onBlur={() => {
            const text = (draft ?? "").trim();

            if (!text && value) {
              onClear?.();
            } else {
              const iso = parseTypedDate(text);
              if (iso && !((min && iso < min) || (max && iso > max)) && iso !== value) {
                onPick(iso);
              }
            }

            setDraft(null);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              event.currentTarget.blur();
              setOpen(false);
            }
          }}
          className="min-w-0 flex-1 truncate bg-transparent text-base text-text-primary outline-none placeholder:text-text-mute"
        />

        {displayText && !disabled && (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onClear?.();
            }}
            aria-label="សម្អាតកាលបរិច្ឆេទ"
            className="ml-auto shrink-0 text-text-mute transition hover:text-text-primary"
          >
            ×
          </button>
        )}
      </div>

      {open && (
        <div
          className={`
            absolute top-[calc(100%+6px)] z-30 w-[280px] rounded-xl
            border border-border bg-bg-page-white p-3 shadow-lg
            ${align === "right" ? "right-0" : "left-0"}
          `}
        >
          <div className="mb-2 flex items-center justify-between">
            <button
              type="button"
              onClick={() => goToMonth(-1)}
              aria-label="ខែមុន"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-text-secondary transition hover:bg-bg-page-gray"
            >
              <ChevronLeft size={16} />
            </button>

            <span className="text-sm font-semibold text-text-primary">
              {monthLabels[viewDate.getMonth()]} {viewDate.getFullYear()}
            </span>

            <button
              type="button"
              onClick={() => goToMonth(1)}
              aria-label="ខែក្រោយ"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-text-secondary transition hover:bg-bg-page-gray"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-y-1 text-center text-xs text-text-mute">
            {weekdayLabels.map((weekday, weekdayIndex) => (
              <div key={`${weekday}-${weekdayIndex}`} className="py-1 font-medium">
                {weekday}
              </div>
            ))}

            {monthGrid.map((date) => {
              const iso = toIsoDate(date);
              const inCurrentMonth = date.getMonth() === viewDate.getMonth();
              const blocked = (min && iso < min) || (max && iso > max);

              return (
                <button
                  key={iso}
                  type="button"
                  disabled={blocked}
                  onClick={() => {
                    onPick(iso);
                    setOpen(false);
                  }}
                  className={`
                    flex h-8 w-8 items-center justify-center rounded-full text-xs transition
                    ${blocked ? "cursor-not-allowed text-text-mute opacity-40" : ""}
                    ${!inCurrentMonth ? "text-text-mute" : "text-text-primary"}
                    ${iso === value ? "bg-primary font-semibold text-white hover:bg-primary" : blocked ? "" : "hover:bg-bg-page-gray"}
                  `}
                >
                  {date.getDate()}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/*
 * A range-selecting equivalent of FormDate: pick a start day, then an end
 * day, and both are handed back as { from, to } ISO strings. Picking just
 * one day and clicking away leaves `to` equal to `from` -- a single-day
 * selection -- so this can also stand in wherever only one date is needed.
 */
export default function DateRangePicker({
  name,
  value,
  onChange,
  placeholder = "ថ្ងៃ/ខែ/ឆ្នាំ",
  disabled = false,
  split = false,
}) {
  const { locale, t } = useLanguage();
  const from = value?.from || "";
  const to = value?.to || "";

  const [open, setOpen] = useState(false);
  const [pendingFrom, setPendingFrom] = useState(from);
  const [viewDate, setViewDate] = useState(() => parseIsoDate(from) || new Date());

  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    function handleOutsideClick(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    }

    function handleEscape(event) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  const monthGrid = useMemo(
    () => buildMonthGrid(viewDate.getFullYear(), viewDate.getMonth()),
    [viewDate],
  );

  const displayText =
    from && to
      ? from === to
        ? formatDisplayDate(from, locale)
        : `${formatDisplayDate(from, locale)} - ${formatDisplayDate(to, locale)}`
      : from
        ? formatDisplayDate(from, locale)
        : "";

  const monthLabels = locale === "en" ? EN_MONTHS : KHMER_MONTHS;
  const weekdayLabels = locale === "en" ? EN_WEEKDAYS : KHMER_WEEKDAYS;

  function openPicker() {
    if (disabled) {
      return;
    }

    setPendingFrom(from);
    setViewDate(parseIsoDate(from) || new Date());
    setOpen(true);
  }

  function goToMonth(offset) {
    setViewDate((previous) => new Date(previous.getFullYear(), previous.getMonth() + offset, 1));
  }

  function handleDayClick(date) {
    const iso = toIsoDate(date);

    // No range started yet, or a full range was already picked -- either
    // way this click starts fresh, matching how most range pickers behave.
    if (!pendingFrom || (from && to)) {
      setPendingFrom(iso);
      onChange?.({ from: iso, to: "" });
      return;
    }

    // Second click completes the range -- reordered if picked backwards.
    const rangeFrom = iso < pendingFrom ? iso : pendingFrom;
    const rangeTo = iso < pendingFrom ? pendingFrom : iso;

    setPendingFrom(rangeFrom);
    onChange?.({ from: rangeFrom, to: rangeTo });
    setOpen(false);
  }

  function handleClear(event) {
    event.stopPropagation();
    setPendingFrom("");
    onChange?.({ from: "", to: "" });
  }

  const activeFrom = from || pendingFrom;
  const activeTo = to;

  // Two date boxes side by side (start, end) instead of one range popover.
  // Still reports { from, to }; either side may be left empty.
  if (split) {
    return (
      <div className="flex min-w-0 items-center gap-2">
        <DateBox
          value={from}
          max={to || undefined}
          placeholder={t("common.dateFrom")}
          disabled={disabled}
          onPick={(iso) => onChange?.({ from: iso, to })}
          onClear={() => onChange?.({ from: "", to })}
        />

        <DateBox
          value={to}
          min={from || undefined}
          placeholder={t("common.dateTo")}
          disabled={disabled}
          align="right"
          onPick={(iso) => onChange?.({ from, to: iso })}
          onClear={() => onChange?.({ from, to: "" })}
        />

        <input type="hidden" name={name} value={from && to ? `${from}_${to}` : ""} readOnly />
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative min-w-0">
      <div
        className={`
          relative flex h-[34px] w-full min-w-0 items-center gap-2 rounded-lg
          border border-border bg-bg-page-white px-3 text-base text-text-secondary
          outline-none transition focus:border-primary
          ${disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:border-primary"}
        `}
        onClick={openPicker}
      >
        <Calendar size={16} className="shrink-0 text-text-secondary" />

        <span className={`truncate ${displayText ? "text-text-primary" : "text-text-mute"}`}>
          {displayText || placeholder}
        </span>

        {displayText && !disabled && (
          <button
            type="button"
            onClick={handleClear}
            aria-label="សម្អាតកាលបរិច្ឆេទ"
            className="ml-auto shrink-0 text-text-mute transition hover:text-text-primary"
          >
            ×
          </button>
        )}
      </div>

      {open && (
        <div
          className="
            absolute left-0 top-[calc(100%+6px)] z-30 w-[280px] rounded-xl
            border border-border bg-bg-page-white p-3 shadow-lg
          "
        >
          <div className="mb-2 flex items-center justify-between">
            <button
              type="button"
              onClick={() => goToMonth(-1)}
              aria-label="ខែមុន"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-text-secondary transition hover:bg-bg-page-gray"
            >
              <ChevronLeft size={16} />
            </button>

            <span className="text-sm font-semibold text-text-primary">
              {monthLabels[viewDate.getMonth()]} {viewDate.getFullYear()}
            </span>

            <button
              type="button"
              onClick={() => goToMonth(1)}
              aria-label="ខែក្រោយ"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-text-secondary transition hover:bg-bg-page-gray"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-y-1 text-center text-xs text-text-mute">
            {weekdayLabels.map((weekday, weekdayIndex) => (
              <div key={`${weekday}-${weekdayIndex}`} className="py-1 font-medium">
                {weekday}
              </div>
            ))}

            {monthGrid.map((date) => {
              const iso = toIsoDate(date);
              const inCurrentMonth = date.getMonth() === viewDate.getMonth();

              const isRangeStart = iso === activeFrom;
              const isRangeEnd = iso === activeTo;
              const isInRange =
                activeFrom &&
                activeTo &&
                iso > activeFrom &&
                iso < activeTo;

              const isEndpoint = isRangeStart || isRangeEnd;

              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => handleDayClick(date)}
                  className={`
                    flex h-8 w-8 items-center justify-center rounded-full text-xs transition
                    ${!inCurrentMonth ? "text-text-mute" : "text-text-primary"}
                    ${isInRange ? "rounded-none bg-primary-light" : ""}
                    ${isEndpoint ? "bg-primary font-semibold text-white hover:bg-primary" : "hover:bg-bg-page-gray"}
                  `}
                >
                  {date.getDate()}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Hidden field so this control participates in a <form> like any
          other named input, even though selection happens via the popover
          above rather than typing. */}
      <input type="hidden" name={name} value={from && to ? `${from}_${to}` : ""} readOnly />
    </div>
  );
}
