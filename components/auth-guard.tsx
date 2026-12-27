"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, CircleUserRound, Layers, LogOut, Menu } from "lucide-react";
import { api } from "@/lib/api";
import type { User } from "@/lib/types";
import { Sidebar } from "@/components/sidebar";
import { Button } from "@/components/ui/button";

interface AuthGuardProps {
  children: (user: User) => React.ReactNode;
}

export function AuthGuard({ children }: AuthGuardProps) {
  const router = useRouter();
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

  return (
    <div className="flex min-h-screen bg-[#F7F9FC] text-slate-900 print:bg-white">
      <Sidebar
        user={user}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white print:hidden">
          <div className="flex min-h-20 flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open menu"
                className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 hover:text-slate-900 md:hidden"
              >
                <Menu className="h-6 w-6" />
              </button>
              <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-sm font-medium text-slate-700">
                <Building2 className="h-4 w-4 shrink-0 text-[#0B4FCD]" />
                <span className="max-w-[160px] truncate sm:max-w-none">
                  {user.tenant_name}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3 sm:gap-4">
              <div className="flex items-center gap-2.5">
                <div
                  aria-hidden="true"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#EEF4FF] text-[#0B4FCD]"
                >
                  <CircleUserRound className="h-5 w-5" />
                </div>
                <div className="text-left">
                  <p className="text-sm font-semibold leading-tight text-slate-900">
                    {user.name}
                  </p>
                  <p className="text-xs capitalize text-slate-500">
                    {user.role}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                size="default"
                onClick={handleLogout}
                disabled={loggingOut}
                className="gap-2 bg-red-600 px-3.5 text-sm font-medium text-white shadow-xs hover:bg-red-700"
              >
                <LogOut className="h-4 w-4" />
                <span>{loggingOut ? "Logging out..." : "Logout"}</span>
              </Button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8 print:max-w-none print:p-0">
          {children(user)}
        </main>
      </div>
    </div>
  );
}
