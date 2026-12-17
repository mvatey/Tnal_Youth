"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { useLanguage } from "@/context/LanguageContext";

const TABS = [
  { href: "/report/branch", labelKey: "reportPage.tabBranches" },
  { href: "/report/member", labelKey: "reportPage.tabMembers" },
  { href: "/report/activity", labelKey: "reportPage.tabActivities" },
  { href: "/report/finance", labelKey: "reportPage.tabFinance" },
];

export default function ReportTabs() {
  const pathname = usePathname();
  const { t } = useLanguage();

  return (
    <nav
      className="flex gap-3 overflow-x-auto sm:grid sm:grid-cols-4 sm:overflow-visible"
      aria-label="Report categories"
    >
      {TABS.map((tab) => {
        const active = pathname === tab.href || pathname?.startsWith(`${tab.href}/`);

        return (
          <Link
            key={tab.href}
            href={tab.href}
            prefetch={false}
            className={`flex h-[58px] min-w-[180px] flex-1 items-center justify-center rounded-sm px-3 text-14 font-medium transition sm:min-w-0 ${
              active
                ? "border-t-4 border-secondary bg-secondary-light text-secondary"
                : "text-text-primary hover:bg-primary-lighter"
            }`}
          >
            {t(tab.labelKey)}
          </Link>
        );
      })}
    </nav>
  );
}
