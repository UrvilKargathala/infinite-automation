"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Plus, PanelLeftClose } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { NavLinks, useNavItems } from "@/components/layout/NavLinks";
import { useAuthStore } from "@/lib/store/useAuthStore";
import { useSidebarStore } from "@/lib/store/useSidebarStore";

export function Sidebar() {
  const items = useNavItems();
  const user = useAuthStore((s) => s.user);
  const { collapsed: pinnedCollapsed, toggle } = useSidebarStore();
  // Hovering (or focusing) the logo of a collapsed sidebar opens it over the page; leaving the sidebar closes it again.
  // The page layout keys off the pinned state, so peeking never shifts the content.
  const [peek, setPeek] = useState(false);
  const collapsed = pinnedCollapsed && !peek;

  return (
    <aside
      onMouseLeave={() => setPeek(false)}
      className={`hidden lg:flex flex-col fixed left-3 top-3 bottom-3 z-40 rounded-[28px] bg-sidebar-gradient backdrop-blur-2xl backdrop-saturate-150 border border-white/10 shadow-sidebar text-white overflow-hidden transition-[width,box-shadow] duration-200 print:hidden ${
        collapsed ? "w-[76px]" : "w-[248px]"
      } ${pinnedCollapsed && peek ? "!shadow-[0_40px_80px_-20px_rgba(14,37,51,0.7)]" : ""}`}
    >
      <div className={`flex items-center pt-5 pb-4 ${collapsed ? "flex-col gap-3 px-0" : "gap-1.5 pl-4 pr-2.5"}`}>
        <Link
          href="/dashboard"
          onMouseEnter={() => pinnedCollapsed && setPeek(true)}
          onFocus={() => pinnedCollapsed && setPeek(true)}
          // Clicking the logo of a collapsed sidebar pins it open (hover alone only peeks); once open it goes to the dashboard.
          onClick={(e) => { if (pinnedCollapsed) { e.preventDefault(); setPeek(false); toggle(); } }}
          title={pinnedCollapsed ? "Click to keep the sidebar open" : undefined}
          className="flex items-center gap-2.5 min-w-0 flex-1"
        >
          <span className={`w-9 h-9 rounded-xl bg-white flex items-center justify-center shrink-0 ${collapsed ? "mx-auto" : ""}`}>
            <Image src="/logo.png" alt="Infinite Automation" width={28} height={28} className="w-7 h-7" />
          </span>
          {!collapsed && (
            <span className="leading-tight min-w-0">
              <span className="block text-[15px]">Infinite</span>
              <span className="block text-xs text-white/55 truncate">Automation workspace</span>
            </span>
          )}
        </Link>
        {/* Only shown while the sidebar is pinned open — when collapsed, the logo is what opens it. */}
        {!pinnedCollapsed && (
          <button
            onClick={toggle}
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 transition-colors shrink-0"
          >
            <PanelLeftClose size={17} strokeWidth={1.75} />
          </button>
        )}
      </div>

      {/* Links and the bottom cards scroll as one column: on a short screen the cards follow the links
          instead of sitting on top of them; on a tall one mt-auto still pins the cards to the bottom. */}
      <div className="flex-1 min-h-0 flex flex-col overflow-y-auto overflow-x-hidden">
      <nav className="px-3 pt-2">
        <NavLinks items={items} collapsed={collapsed} />
      </nav>

      <div className="mt-auto px-3 pb-3 pt-2 space-y-2">
        {collapsed ? (
          <Link
            href="/quote?new=1"
            title="New quote"
            className="mx-auto w-10 h-10 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center hover:bg-white/15 transition-colors"
          >
            <Plus size={16} />
          </Link>
        ) : (
          <Link
            href="/quote?new=1"
            className="relative flex items-center justify-between rounded-2xl bg-white/10 border border-white/15 p-4 hover:bg-white/15 transition-colors"
          >
            <span>
              <span className="block text-sm">New quote</span>
              <span className="block text-xs text-white/60">Build and send in minutes</span>
            </span>
            <span className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center">
              <Plus size={16} />
            </span>
          </Link>
        )}
        {user && (
          <Link
            href="/profile"
            title={collapsed ? `${user.fullName} · ${user.role}` : undefined}
            className={`flex items-center rounded-2xl transition-colors ${
              collapsed
                ? "justify-center py-1 hover:bg-white/10"
                : "gap-3 bg-white/10 border border-white/10 px-3 py-2.5 hover:bg-white/15"
            }`}
          >
            <Avatar name={user.fullName} size="md" />
            {!collapsed && (
              <span className="min-w-0 leading-tight">
                <span className="block text-sm truncate">{user.fullName}</span>
                <span className="block text-xs text-white/55">{user.role}</span>
              </span>
            )}
          </Link>
        )}
      </div>
      </div>
    </aside>
  );
}
