"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Award,
  Briefcase,
  Building2,
  FilePlus2,
  Home,
  Layers,
  LogOut,
  Menu,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import type { User, UserRole } from "@/lib/types";
import { cn } from "cn";
import { Button } from "@/components/ui/button";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

function getNavItems(user: User): NavItem[] {
  const readinessHref = user.employee_id
    ? `/people/${user.employee_id}`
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

interface AuthGuardProps {
  children: (user: User) => React.ReactNode;
}

export function AuthGuard({ children }: AuthGuardProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .getSession()
      .then((session) => {
        if (!active) return;
        if (!session) {
          router.replace("/login");
          return;
        }
        setUser(session);
        setChecking(false);
      })
      .catch(() => {
        if (!active) return;
        router.replace("/login");
      });

    return () => {
      active = false;
    };
  }, [router]);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await api.logout();
    } finally {
      setUser(null);
      setChecking(true);
      setLoggingOut(false);
      setMobileMenuOpen(false);
      router.replace("/login");
    }
  }

  if (checking || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F9FC] px-4">
        <div className="flex items-center gap-3 text-sm text-slate-500">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0B4FCD] text-white">
            <Layers className="h-4 w-4" />
          </div>
          <span>Checking session...</span>
        </div>
      </div>
    );
  }

  const navItems = getNavItems(user);

  const renderNavLinks = (onNavigate?: () => void) => (
    <nav aria-label="Sidebar navigation" className="flex-1 space-y-1 p-3">
      {navItems.map((item) => {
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

  return (
    <div className="flex min-h-screen bg-[#F7F9FC] text-slate-900">
      {/* Desktop sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-slate-200 bg-white md:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-200 px-5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0B4FCD] text-white shadow-xs">
            <Layers className="h-4 w-4" />
          </div>
          <span className="text-base font-semibold tracking-tight text-slate-900">
            TalentOS
          </span>
        </div>
        {renderNavLinks()}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div
            className="fixed inset-0 bg-slate-900/30 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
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
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close menu"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNavLinks(() => setMobileMenuOpen(false))}
          </aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
          <div className="flex min-h-16 flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open menu"
                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 md:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700">
                <Building2 className="h-3.5 w-3.5 shrink-0 text-[#0B4FCD]" />
                <span className="truncate max-w-[160px] sm:max-w-none">
                  {user.tenant_name}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              <div className="text-right">
                <p className="text-sm font-medium leading-tight text-slate-900">
                  {user.name}
                </p>
                <p className="text-xs capitalize text-slate-500">{user.role}</p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleLogout}
                disabled={loggingOut}
                className="gap-1.5 border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{loggingOut ? "Logging out..." : "Logout"}</span>
              </Button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children(user)}
        </main>
      </div>
    </div>
  );
}
