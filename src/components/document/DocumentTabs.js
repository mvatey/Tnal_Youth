"use client";

import { useRouter, usePathname } from "next/navigation";

import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { normalizeRole } from "@/lib/navigation";

export default function DocumentTabs() {

  const router = useRouter();
  const pathname = usePathname();
  const { user } = useAuth();
  const { t } = useLanguage();

  const role = normalizeRole(user?.role);

  /*
   * A MEMBER only ever sees documents dedicated to them (their own
   * certificates/letters of appointment) — the organizational tab
   * stays staff/admin/viewer-only, so it's dropped from the tab list
   * entirely rather than shown-but-empty.
   */
  const allTabs = [
    {
      key: "company",
      label: t("documentPage.organizationDocuments"),
      path: "/document/company",
    },

    {
      key: "member",
      label: t("documentPage.memberDocuments"),
      path: "/document/member",
    },
  ];

  const tabs =
    role === "member"
      ? allTabs.filter((tab) => tab.key === "member")
      : allTabs;



  // Same look as the report tabs: full width, flat, a purple top edge on the
  // open one.
  return (
    <nav
      className="flex shrink-0 gap-3 overflow-x-auto sm:grid sm:overflow-visible"
      style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
      aria-label="Document categories"
    >
      {tabs.map((tab) => (
        <button
          key={tab.key}
          type="button"
          onClick={() => router.push(tab.path)}
          className={`flex h-[58px] min-w-[180px] flex-1 items-center justify-center rounded-sm px-3 font-medium transition sm:min-w-0 ${
            pathname === tab.path
              ? "border-t-4 border-secondary bg-secondary-light text-secondary"
              : "text-text-primary hover:bg-primary-lighter"
          }`}
        >
          {tab.label}
        </button>
      ))}
    </nav>
  );
}
