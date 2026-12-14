"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const tabs = [
  { label: "Master File", href: "/master" },
  { label: "Kits", href: "/master/kits" },
];

/** Master File section switcher: products and the kits built from them. */
export function MasterTabs() {
  const pathname = usePathname();
  return (
    <div className="seg mb-4">
      {tabs.map(({ label, href }) => {
        const active = href === "/master" ? pathname === "/master" : pathname.startsWith(href);
        return (
          <Link key={href} href={href}
            className={`seg-item px-4 py-1.5 text-sm ${active ? "is-active" : ""}`}>
            {label}
          </Link>
        );
      })}
    </div>
  );
}
