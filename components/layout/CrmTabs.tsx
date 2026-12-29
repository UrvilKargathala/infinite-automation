"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const tabs = [
  { label: "CRM", href: "/crm" },
  { label: "Complaints", href: "/complaints" },
  { label: "Tasks", href: "/tasks" },
];

/** CRM section switcher: the pipeline board, the complaints list, and tasks between users. */
export function CrmTabs() {
  const pathname = usePathname();
  return (
    <div className="seg mb-4">
      {tabs.map(({ label, href }) => {
        const active = pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            className={`seg-item px-4 py-1.5 text-sm ${active ? "is-active" : ""}`}
          >
            {label}
          </Link>
        );
      })}
    </div>
  );
}
