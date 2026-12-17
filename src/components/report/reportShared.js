// Small pieces the report tabs share: loading JSON, saving the Excel file the
// server builds (named from the filters), and turning lookup lists into the
// options a SearchableSelect takes.

export async function getJson(path, fallbackMessage) {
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

// Downloads the file at `url` under the name the server chose (sent in
// Content-Disposition's UTF-8 form, since the names are Khmer).
export async function downloadReportFile(url, fallbackName, fallbackMessage) {
  const response = await fetch(url, {
    credentials: "include",
    cache: "no-store",
  });

  if (!response.ok) {
    const body = await response.json().catch(() => null);

    throw new Error(body?.message || fallbackMessage);
  }

  const header = response.headers.get("content-disposition") || "";
  const encoded = header.match(/filename\*=UTF-8''([^;]+)/i);
  let fileName = fallbackName;

  if (encoded) {
    try {
      fileName = decodeURIComponent(encoded[1]);
    } catch {
      // keep the fallback name
    }
  }

  const objectUrl = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");

  link.href = objectUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}

// A lookup list as select options. `valueOf` picks what each option stands
// for (its id by default).
export function toOptions(items, valueOf = (item) => item.value ?? item.id) {
  return (Array.isArray(items) ? items : [])
    .map((item) => ({ ...item, value: String(valueOf(item) ?? "") }))
    .filter((option) => option.value !== "");
}

export function pickName(locale, km, en) {
  return locale === "en" ? en || km || "" : km || en || "";
}

// The colours of the summary cards. Every card in a row takes a different one,
// so the figures are told apart at a glance. Full class names are written out
// so Tailwind keeps them.
export const CARD_TONES = {
  navy: { iconColor: "text-primary", iconBg: "bg-primary-light", accent: "bg-primary" },
  purple: { iconColor: "text-secondary", iconBg: "bg-secondary-light", accent: "bg-secondary" },
  green: { iconColor: "text-success", iconBg: "bg-success-bg", accent: "bg-success" },
  amber: { iconColor: "text-warning", iconBg: "bg-warning-bg", accent: "bg-warning" },
  sky: { iconColor: "text-sky-600", iconBg: "bg-sky-500/15", accent: "bg-sky-600" },
  rose: { iconColor: "text-rose-600", iconBg: "bg-rose-500/15", accent: "bg-rose-600" },
  teal: { iconColor: "text-teal-600", iconBg: "bg-teal-500/15", accent: "bg-teal-600" },
};
