"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Home,
  PlusCircle,
  ClipboardList,
  Tent,
  Users,
  LogOut,
} from "lucide-react";
import { useState } from "react";

interface AppShellProps {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  userName?: string;
  hideFab?: boolean;
}

const NAV_ITEMS = [
  { href: "/", label: "Beranda", icon: Home },
  { href: "/transaksi", label: "Transaksi", icon: ClipboardList },
  { href: "/pos", label: "Kasir", icon: PlusCircle, highlight: true },
  { href: "/inventaris", label: "Alat", icon: Tent },
  { href: "/pelanggan", label: "Pelanggan", icon: Users },
];

export default function AppShell({
  title,
  subtitle,
  children,
  userName,
  hideFab = false,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <div className="min-h-screen bg-[#faf8f5] text-charcoal-900 flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:flex-col md:w-64 md:fixed md:inset-y-0 bg-charcoal-900 text-white border-r border-charcoal-800 z-30">
        <div className="p-5 border-b border-charcoal-800 flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-white p-0.5 flex items-center justify-center shrink-0 overflow-hidden shadow-sm">
            <img
              src="/logo.jpg"
              alt="TKTDW Adventure"
              className="w-full h-full object-contain rounded-lg"
            />
          </div>
          <div className="min-w-0">
            <p className="font-extrabold text-base tracking-tight truncate text-sunset-400">
              TKTDW
            </p>
            <p className="text-[11px] font-semibold tracking-wider text-charcoal-300 truncate uppercase">
              Adventure • Go &amp; Fun
            </p>
          </div>
        </div>

        <div className="p-4">
          <Link
            href="/pos"
            className="w-full min-h-[48px] rounded-xl bg-sunset-500 hover:bg-sunset-600 text-white font-bold flex items-center justify-center gap-2 shadow-md shadow-sunset-900/30 transition-colors"
          >
            <PlusCircle className="w-5 h-5" />
            <span>Transaksi Sewa Baru</span>
          </Link>
        </div>

        <nav className="flex-1 px-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`min-h-[46px] px-3.5 rounded-xl flex items-center gap-3 font-medium text-sm transition-colors ${
                  active
                    ? "bg-sunset-500/15 text-sunset-400 border border-sunset-500/30 font-semibold"
                    : "text-charcoal-200 hover:bg-charcoal-800 hover:text-white"
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-charcoal-800 space-y-3">
          {userName && (
            <div className="px-2">
              <p className="text-xs text-charcoal-400">Login sebagai</p>
              <p className="text-sm font-semibold truncate">{userName}</p>
            </div>
          )}
          <button
            onClick={handleLogout}
            disabled={loggingOut}
            className="w-full min-h-[44px] px-3.5 rounded-xl bg-charcoal-800 hover:bg-red-900/60 text-charcoal-200 hover:text-white flex items-center gap-2.5 text-sm font-medium transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>{loggingOut ? "Keluar..." : "Keluar"}</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:pl-64 flex flex-col min-h-screen">
        {/* Top Header */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-charcoal-100 px-4 py-3 md:px-8 md:py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="md:hidden w-10 h-10 rounded-xl bg-white border border-charcoal-200 p-0.5 flex items-center justify-center shrink-0 overflow-hidden">
              <img
                src="/logo.jpg"
                alt="TKTDW"
                className="w-full h-full object-contain rounded-lg"
              />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg md:text-2xl font-extrabold text-charcoal-900 truncate">
                {title}
              </h1>
              {subtitle && (
                <p className="text-xs md:text-sm text-charcoal-500 truncate">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!hideFab && (
              <Link
                href="/pos"
                className="hidden md:inline-flex min-h-[44px] px-4 rounded-xl bg-sunset-500 hover:bg-sunset-600 text-white font-bold text-sm items-center gap-2 transition-colors shadow-sm"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Sewa Baru</span>
              </Link>
            )}
            <button
              onClick={handleLogout}
              disabled={loggingOut}
              title="Keluar"
              className="md:hidden min-h-[44px] min-w-[44px] rounded-xl border border-charcoal-200 bg-white text-charcoal-600 hover:text-red-600 flex items-center justify-center"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 px-4 py-4 md:px-8 md:py-6 pb-28 md:pb-10 max-w-6xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Floating Action Button (Quick Sewa Baru) */}
      {!hideFab && pathname !== "/pos" && (
        <Link
          href="/pos"
          className="md:hidden fixed right-4 bottom-24 z-30 h-14 px-4 rounded-full bg-sunset-500 hover:bg-sunset-600 active:scale-95 text-white font-bold text-sm shadow-lg shadow-sunset-700/30 flex items-center gap-2 transition-transform"
        >
          <PlusCircle className="w-5 h-5" />
          <span>Sewa Baru</span>
        </Link>
      )}

      {/* Mobile Bottom Navigation Bar (iPhone Thumb-Friendly) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-charcoal-200 pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-5 h-16">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
                  active
                    ? "text-sunset-600 font-bold"
                    : item.highlight
                    ? "text-charcoal-800 font-semibold"
                    : "text-charcoal-400 hover:text-charcoal-700"
                }`}
              >
                <div
                  className={`p-1.5 rounded-xl ${
                    active
                      ? "bg-sunset-100 text-sunset-600"
                      : item.highlight
                      ? "bg-charcoal-900 text-sunset-400"
                      : ""
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <span className="truncate max-w-full px-1">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
