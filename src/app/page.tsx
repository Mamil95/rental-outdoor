"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import AppShell from "@/components/AppShell";
import {
  formatDateShortID,
  formatRupiah,
  GUARANTEE_LABELS,
} from "@/lib/format";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  PackageCheck,
  RefreshCw,
  TrendingUp,
  Wallet,
  Tent,
  Phone,
} from "lucide-react";

interface DashboardTx {
  id: string;
  invoiceCode: string;
  pickupAt: string;
  returnAt: string;
  guaranteeType: keyof typeof GUARANTEE_LABELS;
  totalAmount: number;
  paidAmount: number;
  customer: {
    id: string;
    name: string;
    whatsapp: string;
    flag: string;
  };
  _count: { items: number };
}

interface DashboardData {
  summary: {
    pickupTodayCount: number;
    returnTodayCount: number;
    overdueCount: number;
    activeRentalsCount: number;
    todayTxCount: number;
    todayRevenueTotal: number;
    todayRevenuePaid: number;
    monthRevenueTotal: number;
    monthRevenuePaid: number;
    stockSummary: {
      totalUnits: number;
      readyUnits: number;
      rentedUnits: number;
      maintenanceUnits: number;
    };
  };
  pickupToday: DashboardTx[];
  returnToday: DashboardTx[];
  overdueList: DashboardTx[];
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  async function handleSerahkanBarang(txId: string) {
    setBusyId(txId);
    try {
      const res = await fetch(`/api/transactions/${txId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "SEDANG_DISEWA" }),
      });
      if (res.ok) {
        await loadDashboard();
      }
    } finally {
      setBusyId(null);
    }
  }

  const s = data?.summary;

  return (
    <AppShell
      title="TKTDW ADVENTURE"
      subtitle="Dashboard operasional harian, omzet, & keterlambatan"
    >
      <div className="space-y-5">
        {/* Top Banner + Refresh */}
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs sm:text-sm text-charcoal-500 font-medium">
            {new Intl.DateTimeFormat("id-ID", {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            }).format(new Date())}
          </p>
          <button
            onClick={loadDashboard}
            disabled={loading}
            className="min-h-[44px] px-3.5 rounded-xl bg-white border border-charcoal-200 text-charcoal-700 text-xs sm:text-sm font-semibold flex items-center gap-1.5 hover:bg-charcoal-50 active:scale-95"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            <span>Segarkan</span>
          </button>
        </div>

        {/* 3 Kartu Status Jadwal Hari Ini */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* Overdue - Highlight Merah Mencolok */}
          <Link
            href="/transaksi?filter=overdue"
            className={`rounded-2xl p-4 border-2 transition active:scale-[0.99] flex items-center justify-between ${
              (s?.overdueCount ?? 0) > 0
                ? "bg-red-600 border-red-700 text-white shadow-lg shadow-red-600/25"
                : "bg-red-50 border-red-200 text-red-900"
            }`}
          >
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider opacity-90">
                <AlertTriangle className="w-4 h-4" />
                <span>Terlambat Kembali</span>
              </div>
              <p className="text-3xl font-extrabold">
                {s ? s.overdueCount : "-"}
              </p>
              <p className="text-xs opacity-90">
                {(s?.overdueCount ?? 0) > 0
                  ? "Segera hubungi penyewa!"
                  : "Tidak ada keterlambatan"}
              </p>
            </div>
            <ArrowRight className="w-5 h-5 opacity-80 shrink-0" />
          </Link>

          {/* Jadwal Ambil Hari Ini */}
          <Link
            href="/transaksi?filter=pickup_today"
            className="rounded-2xl p-4 bg-white border border-charcoal-200 shadow-sm hover:border-sunset-400 transition active:scale-[0.99] flex items-center justify-between"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sunset-600">
                <CalendarClock className="w-4 h-4" />
                <span>Jadwal Ambil Hari Ini</span>
              </div>
              <p className="text-3xl font-extrabold text-charcoal-900">
                {s ? s.pickupTodayCount : "-"}
              </p>
              <p className="text-xs text-charcoal-500">Booking siap diambil</p>
            </div>
            <ArrowRight className="w-5 h-5 text-charcoal-400 shrink-0" />
          </Link>

          {/* Jadwal Kembali Hari Ini */}
          <Link
            href="/transaksi?filter=return_today"
            className="rounded-2xl p-4 bg-white border border-charcoal-200 shadow-sm hover:border-blue-400 transition active:scale-[0.99] flex items-center justify-between"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-blue-700">
                <PackageCheck className="w-4 h-4" />
                <span>Jadwal Kembali Hari Ini</span>
              </div>
              <p className="text-3xl font-extrabold text-charcoal-900">
                {s ? s.returnTodayCount : "-"}
              </p>
              <p className="text-xs text-charcoal-500">
                Total sedang disewa: {s ? s.activeRentalsCount : "-"}
              </p>
            </div>
            <ArrowRight className="w-5 h-5 text-charcoal-400 shrink-0" />
          </Link>
        </section>

        {/* Ringkasan Omzet & Stok */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="rounded-2xl bg-white border border-charcoal-200 p-4 shadow-sm space-y-1">
            <div className="flex items-center justify-between text-xs font-semibold text-charcoal-500">
              <span>OMZET HARI INI</span>
              <Wallet className="w-4 h-4 text-sunset-500" />
            </div>
            <p className="text-2xl font-extrabold text-charcoal-900">
              {s ? formatRupiah(s.todayRevenueTotal) : "Rp 0"}
            </p>
            <p className="text-xs text-charcoal-500">
              Uang masuk: {s ? formatRupiah(s.todayRevenuePaid) : "Rp 0"} (
              {s?.todayTxCount ?? 0} transaksi)
            </p>
          </div>

          <div className="rounded-2xl bg-charcoal-900 text-white border border-charcoal-800 p-4 shadow-sm space-y-1 relative overflow-hidden">
            <div className="flex items-center justify-between text-xs font-semibold text-charcoal-300">
              <span>OMZET BULAN BERJALAN</span>
              <TrendingUp className="w-4 h-4 text-sunset-400" />
            </div>
            <p className="text-2xl font-extrabold text-sunset-400">
              {s ? formatRupiah(s.monthRevenueTotal) : "Rp 0"}
            </p>
            <p className="text-xs text-charcoal-300">
              Kas diterima: {s ? formatRupiah(s.monthRevenuePaid) : "Rp 0"}
            </p>
          </div>

          <Link
            href="/inventaris"
            className="rounded-2xl bg-white border border-charcoal-200 p-4 shadow-sm space-y-2 hover:border-sunset-400 transition"
          >
            <div className="flex items-center justify-between text-xs font-semibold text-charcoal-500">
              <span>KONDISI STOK ALAT</span>
              <Tent className="w-4 h-4 text-sunset-500" />
            </div>
            <div className="grid grid-cols-3 gap-2 text-center pt-1">
              <div className="rounded-xl bg-emerald-50 py-1.5 px-1">
                <p className="text-base font-bold text-emerald-700">
                  {s?.stockSummary.readyUnits ?? 0}
                </p>
                <p className="text-[11px] text-emerald-700 font-medium">Ready</p>
              </div>
              <div className="rounded-xl bg-blue-50 py-1.5 px-1">
                <p className="text-base font-bold text-blue-700">
                  {s?.stockSummary.rentedUnits ?? 0}
                </p>
                <p className="text-[11px] text-blue-700 font-medium">Disewa</p>
              </div>
              <div className="rounded-xl bg-sunset-50 py-1.5 px-1">
                <p className="text-base font-bold text-sunset-700">
                  {s?.stockSummary.maintenanceUnits ?? 0}
                </p>
                <p className="text-[11px] text-sunset-700 font-medium">Maint.</p>
              </div>
            </div>
          </Link>
        </section>

        {/* Daftar Overdue */}
        {data && data.overdueList.length > 0 && (
          <section className="rounded-2xl bg-red-50 border-2 border-red-300 p-4 space-y-3">
            <h2 className="font-bold text-red-900 flex items-center gap-2 text-base">
              <AlertTriangle className="w-5 h-5 text-red-600" />
              <span>Perlu Tindak Lanjut: Terlambat Kembali</span>
            </h2>
            <div className="space-y-2.5">
              {data.overdueList.map((tx) => {
                const sisa = Math.max(0, tx.totalAmount - tx.paidAmount);
                return (
                  <div
                    key={tx.id}
                    className="bg-white rounded-xl p-3.5 border border-red-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-charcoal-900 text-sm">
                          {tx.customer.name}
                        </span>
                        <span className="text-xs px-2 py-0.5 rounded-full bg-red-100 text-red-700 font-semibold">
                          {tx.invoiceCode}
                        </span>
                      </div>
                      <p className="text-xs text-red-700 font-medium">
                        Seharusnya kembali: {formatDateShortID(tx.returnAt)}
                      </p>
                      <p className="text-xs text-charcoal-500">
                        Jaminan: {GUARANTEE_LABELS[tx.guaranteeType]} • Sisa:{" "}
                        {formatRupiah(sisa)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <a
                        href={`https://wa.me/${tx.customer.whatsapp}?text=${encodeURIComponent(
                          `Halo Kak ${tx.customer.name}, mengingatkan jadwal pengembalian alat TKTDW ADVENTURE (${tx.invoiceCode}) sudah melewati waktu kembali. Mohon konfirmasinya ya.`
                        )}`}
                        target="_blank"
                        rel="noreferrer"
                        className="min-h-[44px] px-3 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold text-xs flex items-center gap-1.5"
                      >
                        <Phone className="w-4 h-4" />
                        <span>WA</span>
                      </a>
                      <Link
                        href={`/transaksi/${tx.id}?checkin=1`}
                        className="min-h-[44px] px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold text-xs flex items-center justify-center"
                      >
                        Proses Kembali
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Daftar Jadwal Ambil & Kembali Hari Ini */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-white border border-charcoal-200 p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-charcoal-900 flex items-center gap-2">
                <CalendarClock className="w-5 h-5 text-sunset-600" />
                <span>Jadwal Ambil Hari Ini</span>
              </h2>
              <Link
                href="/transaksi?filter=pickup_today"
                className="text-xs font-semibold text-sunset-600"
              >
                Lihat Semua
              </Link>
            </div>

            {!data || data.pickupToday.length === 0 ? (
              <div className="py-8 text-center text-sm text-charcoal-400">
                Belum ada jadwal pengambilan hari ini.
              </div>
            ) : (
              <div className="space-y-2.5">
                {data.pickupToday.map((tx) => (
                  <div
                    key={tx.id}
                    className="rounded-xl border border-charcoal-200 p-3 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <Link
                          href={`/transaksi/${tx.id}`}
                          className="font-bold text-charcoal-900 hover:text-sunset-600 text-sm"
                        >
                          {tx.customer.name}
                        </Link>
                        <p className="text-xs text-charcoal-500">
                          {tx.invoiceCode} • Ambil:{" "}
                          {formatDateShortID(tx.pickupAt)}
                        </p>
                      </div>
                      <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-sunset-100 text-sunset-800">
                        Booking
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleSerahkanBarang(tx.id)}
                        disabled={busyId === tx.id}
                        className="flex-1 min-h-[44px] rounded-xl bg-charcoal-900 hover:bg-charcoal-800 text-white font-semibold text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-4 h-4 text-sunset-400" />
                        <span>
                          {busyId === tx.id ? "Memproses..." : "Serahkan Barang"}
                        </span>
                      </button>
                      <Link
                        href={`/transaksi/${tx.id}`}
                        className="min-h-[44px] px-3.5 rounded-xl border border-charcoal-200 text-charcoal-700 font-semibold text-xs flex items-center justify-center"
                      >
                        Detail
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-white border border-charcoal-200 p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-charcoal-900 flex items-center gap-2">
                <PackageCheck className="w-5 h-5 text-blue-700" />
                <span>Jadwal Kembali Hari Ini</span>
              </h2>
              <Link
                href="/transaksi?filter=return_today"
                className="text-xs font-semibold text-sunset-600"
              >
                Lihat Semua
              </Link>
            </div>

            {!data || data.returnToday.length === 0 ? (
              <div className="py-8 text-center text-sm text-charcoal-400">
                Tidak ada jadwal pengembalian tersisa hari ini.
              </div>
            ) : (
              <div className="space-y-2.5">
                {data.returnToday.map((tx) => (
                  <div
                    key={tx.id}
                    className="rounded-xl border border-charcoal-200 p-3 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <Link
                          href={`/transaksi/${tx.id}`}
                          className="font-bold text-charcoal-900 hover:text-sunset-600 text-sm"
                        >
                          {tx.customer.name}
                        </Link>
                        <p className="text-xs text-charcoal-500">
                          {tx.invoiceCode} • Kembali:{" "}
                          {formatDateShortID(tx.returnAt)}
                        </p>
                      </div>
                      <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-blue-100 text-blue-800">
                        {GUARANTEE_LABELS[tx.guaranteeType]}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/transaksi/${tx.id}?checkin=1`}
                        className="flex-1 min-h-[44px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs flex items-center justify-center gap-1.5"
                      >
                        <PackageCheck className="w-4 h-4" />
                        <span>Proses Pengembalian</span>
                      </Link>
                      <Link
                        href={`/transaksi/${tx.id}`}
                        className="min-h-[44px] px-3.5 rounded-xl border border-charcoal-200 text-charcoal-700 font-semibold text-xs flex items-center justify-center"
                      >
                        Detail
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
