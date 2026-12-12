"use client";
import type { ReactNode } from "react";
import Link from "next/link";
import {
  Ambulance,
  BookOpen,
  ChevronRight,
  HeartPulse,
  History,
  LayoutGrid,
  MapPin,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ConnectionState } from "@/lib/realtime";
import { cn } from "@/lib/utils";
export type DispatchView = "dispatch" | "fleet" | "history";
const navigation = [
  { id: "dispatch" as const, label: "Live dispatch", icon: LayoutGrid },
  { id: "fleet" as const, label: "Ambulance fleet", icon: Ambulance },
  { id: "history" as const, label: "Trip history", icon: History },
];

export function WorkspaceShell({
  view,
  onViewChange,
  activeCount,
  connection,
  connectionError,
  lastSync,
  children,
}: {
  view: DispatchView;
  onViewChange: (view: DispatchView) => void;
  activeCount: number | null;
  connection: ConnectionState;
  connectionError: string;
  lastSync: Date | null;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#f7f8fa] text-stone-900">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[216px] flex-col border-r border-stone-200 bg-white lg:flex">
        <Link
          href="/"
          className="flex h-[76px] items-center gap-2.5 px-6"
          aria-label="RapidDispatch home"
        >
          <div className="flex size-8 items-center justify-center rounded-lg bg-red-600 text-white">
            <HeartPulse className="size-5" strokeWidth={2.5} />
          </div>
          <div>
            <span className="text-[21px] font-extrabold tracking-[-1px] text-red-600">
              RED<span className="font-normal text-stone-900">.Health</span>
            </span>
          </div>
        </Link>
        <div className="mx-4 mt-3 flex items-center gap-2.5 rounded-lg border border-stone-200 bg-stone-50 px-3 py-3">
          <div className="flex size-8 items-center justify-center rounded-md border border-stone-200 bg-white">
            <MapPin className="size-4 text-stone-500" />
          </div>
          <div>
            <p className="text-xs font-semibold">Hyderabad</p>
            <p className="mt-0.5 text-[10px] text-stone-400">City operations</p>
          </div>
          <span className="ml-auto size-1.5 rounded-full bg-emerald-500" />
        </div>
        <p className="mt-8 px-6 text-[9px] font-semibold uppercase tracking-[0.16em] text-stone-400">
          Workspace
        </p>
        <nav className="mt-3 space-y-1 px-3" aria-label="Main navigation">
          {navigation.map((item) => (
            <button
              key={item.id}
              onClick={() => onViewChange(item.id)}
              aria-current={view === item.id ? "page" : undefined}
              className={cn(
                "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-xs font-medium transition-colors",
                view === item.id
                  ? "bg-red-50 text-red-700"
                  : "text-stone-500 hover:bg-stone-50 hover:text-stone-900",
              )}
            >
              <item.icon className="size-4" />
              {item.label}
              {item.id === "dispatch" && activeCount !== null && (
                <span className="ml-auto rounded bg-red-100 px-1.5 py-0.5 text-[10px] text-red-700">
                  {activeCount}
                </span>
              )}
            </button>
          ))}
        </nav>
        <Link
          href="/docs"
          className="mx-6 mt-6 flex items-center gap-2 text-xs text-stone-500 hover:text-red-700"
        >
          <BookOpen className="size-4" />
          API documentation
        </Link>
        <div className="mx-4 mt-auto mb-5 rounded-xl border border-stone-200 bg-stone-50 p-3.5">
          <div className="flex items-center gap-2 text-[11px] font-semibold text-stone-600">
            <ShieldCheck className="size-4" />
            Demo environment
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-stone-400">
            Built for the RED.Health assignment. All patient information is
            fictional.
          </p>
        </div>
        <div className="flex items-center gap-3 border-t px-5 py-4">
          <div className="flex size-8 items-center justify-center rounded-full bg-stone-100 text-[10px] font-semibold text-stone-600">
            DS
          </div>
          <div>
            <p className="text-[11px] font-semibold">Dispatch station</p>
            <p className="mt-0.5 text-[10px] text-stone-400">
              RapidDispatch v1.0
            </p>
          </div>
        </div>
      </aside>
      <div className="lg:ml-[216px]">
        <header className="flex h-[76px] items-center justify-between gap-3 border-b border-stone-200 bg-white px-5 sm:px-8">
          <div className="flex items-center gap-2 text-xs text-stone-400">
            <span className="font-semibold text-stone-900 lg:hidden">
              RED.Health
            </span>
            <span className="hidden sm:inline">Workspace</span>
            <ChevronRight className="size-3.5" />
            <span className="text-stone-700">
              {view === "dispatch"
                ? "Live dispatch"
                : view === "fleet"
                  ? "Ambulance fleet"
                  : "Trip history"}
            </span>
          </div>
          <div className="flex items-center gap-4">
            <span
              className={cn(
                "flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-medium",
                connectionError || connection !== "connected"
                  ? "bg-amber-50 text-amber-700"
                  : "bg-emerald-50 text-emerald-700",
              )}
            >
              <span
                className={cn(
                  "size-1.5 rounded-full",
                  connectionError || connection !== "connected"
                    ? "bg-amber-500"
                    : "bg-emerald-500",
                )}
              />
              {connectionError
                ? "Connection interrupted"
                : connection === "reconnecting"
                  ? "Reconnecting"
                  : connection === "connected" && lastSync
                    ? "Live updates"
                    : "Connecting"}
            </span>
            <span className="hidden border-l pl-4 text-[11px] text-stone-400 sm:block">
              Hyderabad, IN <span className="ml-1.5 text-stone-600">IST</span>
            </span>
          </div>
        </header>
        <main className="mx-auto max-w-[1600px] px-5 py-7 sm:px-8 sm:py-8">
          <nav
            className="mb-5 flex gap-2 overflow-x-auto lg:hidden"
            aria-label="Mobile navigation"
          >
            {navigation.map((item) => (
              <Button
                key={item.id}
                size="sm"
                variant={view === item.id ? "default" : "outline"}
                onClick={() => onViewChange(item.id)}
              >
                <item.icon className="size-3.5" />
                {item.label}
              </Button>
            ))}
          </nav>
          {children}
          <footer className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 pt-4 text-[10px] text-stone-400">
            <span className="flex items-center gap-1.5">
              <HeartPulse className="size-3 text-red-500" />
              RapidDispatch <span className="mx-1">/</span> Coordinated
              response. Connected care.
            </span>
            <span>Hyderabad operations · Fictional demo data</span>
          </footer>
        </main>
      </div>
    </div>
  );
}
