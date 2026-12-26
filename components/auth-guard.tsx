"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, Layers, LogOut, Menu } from "lucide-react";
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
    <div className="flex min-h-screen bg-[#F7F9FC] text-slate-900">
      <Sidebar
        user={user}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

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
                <span className="max-w-[160px] truncate sm:max-w-none">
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
