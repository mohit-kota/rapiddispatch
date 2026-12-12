"use client";
import type { ReactNode } from "react";
import Link from "next/link";
import {
  Ambulance,
  BookOpen,
  HeartPulse,
  History,
  LayoutGrid,
  MapPin,
} from "lucide-react";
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
  connection,
  connectionError,
  lastSync,
  actions,
  children,
}: {
  view: DispatchView;
  onViewChange: (view: DispatchView) => void;
  connection: ConnectionState;
  connectionError: string;
  lastSync: Date | null;
  actions: ReactNode;
  children: ReactNode;
}) {
  const connected = connection === "connected" && !connectionError;
  return (
    <div className="dispatch-workspace">
      <aside className="dispatch-sidebar">
        <Link
          href="/"
          aria-label="RapidDispatch home"
          className="flex h-[76px] items-center gap-2.5 px-5"
        >
          <HeartPulse
            className="size-9 shrink-0 rounded-lg bg-red-600 p-1.5 text-white"
            strokeWidth={2}
          />
          <span className="leading-none">
            <span className="block whitespace-nowrap text-[clamp(21px,1.75vw,25px)] font-bold tracking-tight text-red-600">
              RED<span className="font-normal text-stone-950">.Health</span>
            </span>
            <span className="mt-1 block text-sm text-stone-600">
              RapidDispatch
            </span>
          </span>
        </Link>
        <div className="mx-4 mt-4 flex items-center gap-3 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2.5">
          <MapPin className="size-5 shrink-0 text-stone-500" />
          <div>
            <p className="text-sm font-semibold leading-tight">Hyderabad</p>
            <p className="mt-0.5 text-xs text-stone-600">City operations</p>
          </div>
          <span className="ml-auto size-1.5 rounded-full bg-emerald-600" />
        </div>
        <nav className="mt-9 space-y-2 px-3" aria-label="Main navigation">
          {navigation.map((item) => (
            <button
              key={item.id}
              onClick={() => onViewChange(item.id)}
              aria-current={view === item.id ? "page" : undefined}
              className={cn(
                "flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-left text-base font-medium transition-colors",
                view === item.id
                  ? "bg-red-50 text-red-700"
                  : "text-stone-600 hover:bg-stone-50 hover:text-stone-950",
              )}
            >
              <item.icon className="size-5 shrink-0" />
              {item.label}
            </button>
          ))}
        </nav>
        <div className="mt-auto space-y-5 px-5 pb-6 pt-8">
          <Link
            href="/docs"
            className="flex items-center gap-2 text-sm text-stone-600 hover:text-red-700"
          >
            <BookOpen className="size-4" />
            API documentation
          </Link>
          <p className="border-t border-stone-200 pt-4 text-xs leading-relaxed text-stone-500">
            Fictional demo data
            <br />
            RED.Health assignment
          </p>
        </div>
      </aside>
      <div className="dispatch-main">
        <header className="dispatch-header">
          <div className="min-w-0">
            <Link
              href="/"
              className="mb-1 block text-xs font-semibold text-red-700 lg:hidden"
            >
              RED.Health
            </Link>
            <h1 className="whitespace-nowrap text-xl font-semibold tracking-tight sm:text-2xl">
              {navigation.find((item) => item.id === view)?.label}
            </h1>
          </div>
          <div className="ml-auto flex items-center gap-4">
            <span
              role="status"
              className={cn(
                "dispatch-connection inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium",
                connected
                  ? "bg-emerald-50 text-emerald-800"
                  : "bg-amber-50 text-amber-800",
              )}
            >
              <span
                className={cn(
                  "size-1.5 shrink-0 rounded-full",
                  connected ? "bg-emerald-600" : "bg-amber-500",
                )}
              />
              {connectionError
                ? "Connection interrupted"
                : connection === "reconnecting"
                  ? "Reconnecting"
                  : connected && lastSync
                    ? "Live updates"
                    : "Connecting"}
            </span>
            {lastSync && (
              <time
                dateTime={lastSync.toISOString()}
                title="Last synced · Asia/Kolkata"
                className="hidden whitespace-nowrap border-l border-stone-200 pl-4 text-sm text-stone-600 xl:block"
              >
                {lastSync.toLocaleString("en-GB", {
                  weekday: "short",
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                  hour12: false,
                  timeZone: "Asia/Kolkata",
                })}{" "}
                IST
              </time>
            )}
            {actions}
          </div>
        </header>
        <nav className="dispatch-mobile-nav" aria-label="Mobile navigation">
          {navigation.map((item) => (
            <button
              key={item.id}
              onClick={() => onViewChange(item.id)}
              aria-current={view === item.id ? "page" : undefined}
              className={cn(
                "flex min-h-11 flex-1 items-center justify-center gap-2 border-b-2 px-2 text-sm font-medium",
                view === item.id
                  ? "border-red-600 text-red-700"
                  : "border-transparent text-stone-600",
              )}
            >
              <item.icon className="hidden size-4 min-[480px]:block" />
              {item.label}
            </button>
          ))}
        </nav>
        <main>{children}</main>
      </div>
    </div>
  );
}
