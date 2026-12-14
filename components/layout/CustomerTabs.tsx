"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const tabs = [
  { label: "Customers", href: "/customers" },
  { label: "Architects", href: "/customers/architects" },
];

/** Customers section switcher: the customer list and the architect directory. */
export function CustomerTabs() {
  const pathname = usePathname();
  return (
    <div className="seg mb-4">
      {tabs.map(({ label, href }) => {
        // Exact match for /customers so it isn't also active on /customers/architects.
        const active = href === "/customers" ? pathname === href : pathname.startsWith(href);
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
