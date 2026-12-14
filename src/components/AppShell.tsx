"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Home,
  Plus,
  ClipboardList,
  Tent,
  Users,
  LogOut,
  PlusCircle,
  BarChart3,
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
  { href: "/pos", label: "Kasir", icon: Plus, isCenter: true },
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
    <div className="min-h-screen bg-[#f5f6f8] text-slate-900 flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:flex-col md:w-64 md:fixed md:inset-y-0 bg-white border-r border-slate-200/80 z-30">
        <div className="px-4 py-4 border-b border-slate-100 flex items-center gap-3">
          <img
            src="/logo.png"
            alt="TKTDW Adventure"
            className="w-12 h-12 object-contain shrink-0"
          />
          <div className="min-w-0">
            <p className="font-bold text-sm tracking-tight text-slate-900 truncate">
              TKTDW ADVENTURE
            </p>
            <p className="text-[11px] text-slate-400 truncate">
              Internal POS System
            </p>
          </div>
        </div>

        <div className="p-4">
          <Link
            href="/pos"
            className="w-full min-h-[46px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm transition-colors"
          >
            <PlusCircle className="w-4 h-4 text-amber-400" />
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
                className={`min-h-[44px] px-3.5 rounded-xl flex items-center gap-3 text-sm transition-colors ${
                  active
                    ? "bg-slate-900 text-white font-semibold shadow-sm"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 font-medium"
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active ? "text-amber-400" : "text-slate-400"
                  }`}
                />
                <span>{item.label}</span>
              </Link>
            );
          })}

          <Link
            href="/laporan"
            className={`min-h-[44px] px-3.5 rounded-xl flex items-center gap-3 text-sm transition-colors ${
              isActive("/laporan")
                ? "bg-slate-900 text-white font-semibold shadow-sm"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 font-medium"
            }`}
          >
            <BarChart3
              className={`w-4 h-4 shrink-0 ${
                isActive("/laporan") ? "text-amber-400" : "text-slate-400"
              }`}
            />
            <span>Laporan</span>
          </Link>
        </nav>

        <div className="p-4 border-t border-slate-100 space-y-2.5">
          {userName && (
            <div className="px-2">
              <p className="text-[11px] text-slate-400">Login sebagai</p>
              <p className="text-sm font-semibold text-slate-800 truncate">
                {userName}
              </p>
            </div>
          )}
          <button
            onClick={handleLogout}
            disabled={loggingOut}
            className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 hover:bg-red-50 hover:border-red-200 hover:text-red-700 text-slate-600 flex items-center gap-2.5 text-sm font-medium transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>{loggingOut ? "Keluar..." : "Keluar"}</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:pl-64 flex flex-col min-h-screen">
        {/* Top Header dengan safe-area-inset-top agar tidak pernah tabrakan dengan jam/notch iPhone */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200/80 pt-[env(safe-area-inset-top)]">
          <div className="px-4 h-14 md:h-16 md:px-8 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src="/logo.png"
                alt="TKTDW"
                className="md:hidden w-10 h-10 object-contain shrink-0"
              />
              <div className="min-w-0">
                <h1 className="text-base md:text-xl font-bold text-slate-900 truncate tracking-tight">
                  {title}
                </h1>
                {subtitle && (
                  <p className="hidden sm:block text-xs text-slate-500 truncate">
                    {subtitle}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {!hideFab && (
                <Link
                  href="/pos"
                  className="hidden md:inline-flex min-h-[42px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm items-center gap-2 transition-colors"
                >
                  <PlusCircle className="w-4 h-4 text-amber-400" />
                  <span>Sewa Baru</span>
                </Link>
              )}
              <Link
                href="/laporan"
                title="Laporan & Keuangan"
                className={`md:hidden min-h-[40px] px-2.5 rounded-xl flex items-center gap-1.5 text-xs font-semibold transition-colors ${
                  isActive("/laporan")
                    ? "bg-slate-900 text-amber-400"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                <BarChart3 className="w-4 h-4" />
                <span>Laporan</span>
              </Link>
              <button
                onClick={handleLogout}
                disabled={loggingOut}
                title="Keluar"
                className="md:hidden min-h-[40px] min-w-[40px] rounded-xl text-slate-500 hover:text-red-600 hover:bg-slate-100 flex items-center justify-center"
              >
                <LogOut className="w-5 h-5" />
              </button>
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 px-4 py-4 md:px-8 md:py-6 pb-24 md:pb-10 max-w-5xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar — Solid White, Zero Bleed, iPhone Safe Area */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200/90 shadow-[0_-4px_20px_rgba(15,23,42,0.05)] pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-5 h-16 items-center">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);

            if (item.isCenter) {
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex flex-col items-center justify-center gap-0.5"
                >
                  <div
                    className={`w-11 h-11 rounded-2xl flex items-center justify-center shadow-sm transition-transform active:scale-95 ${
                      active
                        ? "bg-amber-500 text-white"
                        : "bg-slate-900 text-amber-400"
                    }`}
                  >
                    <Icon className="w-5 h-5 stroke-[2.5]" />
                  </div>
                  <span
                    className={`text-[10px] font-semibold ${
                      active ? "text-amber-600" : "text-slate-700"
                    }`}
                  >
                    {item.label}
                  </span>
                </Link>
              );
            }

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center gap-1 py-1 text-[11px] transition-colors ${
                  active
                    ? "text-slate-900 font-bold"
                    : "text-slate-400 hover:text-slate-600 font-medium"
                }`}
              >
                <Icon
                  className={`w-5 h-5 ${
                    active ? "text-slate-900 stroke-[2.2]" : "stroke-[1.8]"
                  }`}
                />
                <span className="truncate max-w-full px-1">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
