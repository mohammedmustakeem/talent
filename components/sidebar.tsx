"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Award,
  Briefcase,
  FilePlus2,
  Home,
  Layers,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import type { User, UserRole } from "@/lib/types";
import { cn } from "cn";

export interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

export function getNavItems(user: User): NavItem[] {
  const readinessHref = user.employee_id
    ? `/employees/${user.employee_id}/readiness`
    : "/readiness";

  const byRole: Record<UserRole, NavItem[]> = {
    employee: [
      { label: "Home", href: "/", icon: Home },
      { label: "New note", href: "/notes/new", icon: FilePlus2 },
      { label: "My readiness", href: readinessHref, icon: Award },
    ],
    manager: [
      { label: "Home", href: "/", icon: Home },
      { label: "New note", href: "/notes/new", icon: FilePlus2 },
    ],
    hr: [
      { label: "Home", href: "/", icon: Home },
      { label: "New note", href: "/notes/new", icon: FilePlus2 },
      { label: "Import", href: "/import", icon: Upload },
      { label: "Roles", href: "/roles", icon: Briefcase },
    ],
    admin: [{ label: "Admin", href: "/admin", icon: ShieldCheck }],
  };

  return byRole[user.role];
}

function SidebarNav({
  items,
  pathname,
  onNavigate,
}: {
  items: NavItem[];
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <nav aria-label="Sidebar navigation" className="flex-1 space-y-1 p-3">
      {items.map((item) => {
        const Icon = item.icon;
        const isActive =
          item.href === "/"
            ? pathname === "/"
            : pathname === item.href || pathname.startsWith(`${item.href}/`);

        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
              isActive
                ? "bg-[#EEF4FF] text-[#0B4FCD]"
                : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            )}
          >
            <Icon
              className={cn(
                "h-4 w-4 shrink-0",
                isActive ? "text-[#0B4FCD]" : "text-slate-400"
              )}
            />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

interface SidebarProps {
  user: User;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({ user, mobileOpen, onCloseMobile }: SidebarProps) {
  const pathname = usePathname();
  const items = getNavItems(user);

  return (
    <>
      <aside className="hidden w-60 shrink-0 flex-col border-r border-slate-200 bg-white md:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-200 px-5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0B4FCD] text-white shadow-xs">
            <Layers className="h-4 w-4" />
          </div>
          <span className="text-base font-semibold tracking-tight text-slate-900">
            TalentOS
          </span>
        </div>
        <SidebarNav items={items} pathname={pathname} />
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div
            className="fixed inset-0 bg-slate-900/30 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-50 flex w-64 max-w-[80vw] flex-col border-r border-slate-200 bg-white shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0B4FCD] text-white shadow-xs">
                  <Layers className="h-4 w-4" />
                </div>
                <span className="text-base font-semibold tracking-tight text-slate-900">
                  TalentOS
                </span>
              </div>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close menu"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <SidebarNav
              items={items}
              pathname={pathname}
              onNavigate={onCloseMobile}
            />
          </aside>
        </div>
      )}
    </>
  );
}
