"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Layers, LogOut } from "lucide-react";
import { api } from "@/lib/api";
import type { User } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface AuthGuardProps {
  children: (user: User) => React.ReactNode;
}

export function AuthGuard({ children }: AuthGuardProps) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);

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
    <div className="flex min-h-screen flex-col bg-[#F7F9FC] text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0B4FCD] text-white shadow-xs">
              <Layers className="h-4 w-4" />
            </div>
            <span className="text-base font-semibold tracking-tight text-slate-900">
              TalentOS
            </span>
            <span className="hidden text-slate-300 sm:inline">|</span>
            <span className="hidden text-sm text-slate-500 sm:inline">
              {user.tenant_name}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="flex items-center gap-2 text-right">
              <div className="hidden flex-col sm:flex">
                <span className="text-sm font-medium leading-tight text-slate-900">
                  {user.name}
                </span>
                <span className="text-xs text-slate-500">{user.email}</span>
              </div>
              <span className="text-sm font-medium text-slate-900 sm:hidden">
                {user.name}
              </span>
              <Badge variant="secondary" className="capitalize">
                {user.role}
              </Badge>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleLogout}
              disabled={loggingOut}
              className="gap-1.5 border-slate-200"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{loggingOut ? "Logging out..." : "Log out"}</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {children(user)}
      </main>
    </div>
  );
}
