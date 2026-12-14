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
  CalendarClock,
  CheckCircle2,
  PackageCheck,
  RefreshCw,
  Phone,
  PlusCircle,
  ChevronRight,
  AlertCircle,
} from "lucide-react";

interface DashboardTx {
  id: string;
  invoiceCode: string;
  renterName?: string | null;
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
      dirtyUnits: number;
      damagedUnits: number;
    };
  };
  pickupToday: DashboardTx[];
  returnToday: DashboardTx[];
  overdueList: DashboardTx[];
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setFetchError("");
    try {
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setFetchError(
          err.error ||
            "Gagal memuat data dashboard. Pastikan database sudah dimigrasi."
        );
        return;
      }
      const json = await res.json();
      setData(json);
    } catch {
      setFetchError("Tidak dapat terhubung ke server.");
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
      subtitle="Ringkasan operasional harian & status sewa"
    >
      <div className="space-y-4">
        {/* Tanggal & Quick Action */}
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs sm:text-sm text-slate-500 font-medium">
            {new Intl.DateTimeFormat("id-ID", {
              weekday: "long",
              day: "numeric",
              month: "short",
              year: "numeric",
            }).format(new Date())}
          </p>
          <button
            onClick={loadDashboard}
            disabled={loading}
            className="min-h-[38px] px-3 rounded-xl bg-white border border-slate-200/80 text-slate-600 text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-50 active:scale-95"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
            />
            <span>Segarkan</span>
          </button>
        </div>

        {/* Quick Action Mobile (menggantikan tombol melayang agar tidak menutupi kartu) */}
        <Link
          href="/pos"
          className="md:hidden w-full min-h-[48px] px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 active:scale-[0.99] text-white font-semibold text-sm flex items-center justify-between shadow-sm transition"
        >
          <span className="flex items-center gap-2.5">
            <PlusCircle className="w-5 h-5 text-amber-400" />
            <span>Buat Transaksi Sewa Baru</span>
          </span>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </Link>

        {fetchError && (
          <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
            <span>{fetchError}</span>
          </div>
        )}

        {/* 3 Kartu Status Ringkas (3 Kolom sejajar agar rapi & ringkas di iPhone) */}
        <section className="grid grid-cols-3 gap-2.5 sm:gap-3">
          <Link
            href="/transaksi?filter=pickup_today"
            className="rounded-2xl bg-white border border-slate-200/80 p-3.5 sm:p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-slate-300 transition active:scale-[0.98]"
          >
            <p className="text-[11px] font-semibold text-slate-500 truncate">
              Ambil Hari Ini
            </p>
            <p className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1">
              {loading ? "…" : s?.pickupTodayCount ?? 0}
            </p>
            <p className="text-[11px] text-amber-600 font-medium mt-0.5 truncate">
              Booking
            </p>
          </Link>

          <Link
            href="/transaksi?filter=return_today"
            className="rounded-2xl bg-white border border-slate-200/80 p-3.5 sm:p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-slate-300 transition active:scale-[0.98]"
          >
            <p className="text-[11px] font-semibold text-slate-500 truncate">
              Kembali Hari Ini
            </p>
            <p className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1">
              {loading ? "…" : s?.returnTodayCount ?? 0}
            </p>
            <p className="text-[11px] text-blue-600 font-medium mt-0.5 truncate">
              Disewa: {s?.activeRentalsCount ?? 0}
            </p>
          </Link>

          <Link
            href="/transaksi?filter=overdue"
            className={`rounded-2xl p-3.5 sm:p-4 border transition active:scale-[0.98] ${
              (s?.overdueCount ?? 0) > 0
                ? "bg-red-600 border-red-700 text-white shadow-sm"
                : "bg-white border-red-200/80 text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
            }`}
          >
            <p
              className={`text-[11px] font-semibold truncate ${
                (s?.overdueCount ?? 0) > 0 ? "text-red-100" : "text-red-600"
              }`}
            >
              Terlambat
            </p>
            <p className="text-2xl sm:text-3xl font-bold mt-1">
              {loading ? "…" : s?.overdueCount ?? 0}
            </p>
            <p
              className={`text-[11px] font-medium mt-0.5 truncate ${
                (s?.overdueCount ?? 0) > 0 ? "text-red-100" : "text-slate-400"
              }`}
            >
              {(s?.overdueCount ?? 0) > 0 ? "Perlu cek" : "Aman"}
            </p>
          </Link>
        </section>

        {/* Omzet (2 Kolom Clean White) */}
        <section className="grid grid-cols-2 gap-2.5 sm:gap-3">
          <div className="rounded-2xl bg-white border border-slate-200/80 p-3.5 sm:p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
              Omzet Hari Ini
            </p>
            <p className="text-lg sm:text-2xl font-bold text-slate-900 mt-1 truncate">
              {s ? formatRupiah(s.todayRevenueTotal) : "Rp 0"}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5 truncate">
              Masuk: {s ? formatRupiah(s.todayRevenuePaid) : "Rp 0"}
            </p>
          </div>

          <Link
            href="/laporan"
            className="rounded-2xl bg-white border border-slate-200/80 p-3.5 sm:p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-amber-300 transition active:scale-[0.98]"
          >
            <div className="flex items-center justify-between gap-1">
              <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider truncate">
                Omzet Bulan Ini
              </p>
              <span className="text-[10px] font-semibold text-amber-600 flex items-center shrink-0">
                Laporan <ChevronRight className="w-3 h-3" />
              </span>
            </div>
            <p className="text-lg sm:text-2xl font-bold text-amber-600 mt-1 truncate">
              {s ? formatRupiah(s.monthRevenueTotal) : "Rp 0"}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5 truncate">
              Masuk: {s ? formatRupiah(s.monthRevenuePaid) : "Rp 0"}
            </p>
          </Link>
        </section>

        {/* Kondisi Stok Alat Ringkas */}
        <section className="rounded-2xl bg-white border border-slate-200/80 p-3.5 sm:p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <Link
            href="/inventaris"
            className="flex items-center justify-between mb-2.5 hover:opacity-80"
          >
            <span className="text-xs font-semibold text-slate-500">
              Ringkasan Stok Alat ({s?.stockSummary.totalUnits ?? 0} unit)
            </span>
            <span className="text-xs font-semibold text-slate-400 flex items-center gap-0.5">
              Inventaris <ChevronRight className="w-3.5 h-3.5" />
            </span>
          </Link>
          <div className="grid grid-cols-4 gap-2 text-center">
            <Link
              href="/inventaris"
              className="rounded-xl bg-emerald-50/80 hover:bg-emerald-100/80 py-2 px-1 transition"
            >
              <p className="text-base font-bold text-emerald-700">
                {s?.stockSummary.readyUnits ?? 0}
              </p>
              <p className="text-[11px] text-emerald-700 font-medium">Ready</p>
            </Link>
            <Link
              href="/inventaris"
              className="rounded-xl bg-blue-50/80 hover:bg-blue-100/80 py-2 px-1 transition"
            >
              <p className="text-base font-bold text-blue-700">
                {s?.stockSummary.rentedUnits ?? 0}
              </p>
              <p className="text-[11px] text-blue-700 font-medium">Disewa</p>
            </Link>
            <Link
              href="/inventaris?filter=dirty"
              className="rounded-xl bg-amber-50/80 hover:bg-amber-100/80 py-2 px-1 transition"
            >
              <p className="text-base font-bold text-amber-700">
                {s?.stockSummary.dirtyUnits ?? 0}
              </p>
              <p className="text-[11px] text-amber-700 font-medium">Blm Cuci</p>
            </Link>
            <Link
              href="/inventaris?filter=damaged"
              className="rounded-xl bg-red-50/80 hover:bg-red-100/80 py-2 px-1 transition"
            >
              <p className="text-base font-bold text-red-700">
                {s?.stockSummary.damagedUnits ?? 0}
              </p>
              <p className="text-[11px] text-red-700 font-medium">Rusak</p>
            </Link>
          </div>
        </section>

        {/* Daftar Overdue (Jika Ada) */}
        {data && data.overdueList.length > 0 && (
          <section className="rounded-2xl bg-red-50 border border-red-200 p-4 space-y-3">
            <h2 className="font-bold text-red-900 flex items-center gap-2 text-sm">
              <AlertTriangle className="w-4 h-4 text-red-600" />
              <span>Terlambat Kembali ({data.overdueList.length})</span>
            </h2>
            <div className="space-y-2">
              {data.overdueList.map((tx) => {
                const sisa = Math.max(0, tx.totalAmount - tx.paidAmount);
                return (
                  <div
                    key={tx.id}
                    className="bg-white rounded-xl p-3.5 border border-red-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-slate-900 text-sm">
                          {tx.renterName?.trim() || tx.customer.name}
                        </span>
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-red-100 text-red-700 font-semibold">
                          {tx.invoiceCode}
                        </span>
                      </div>
                      <p className="text-xs text-red-700 font-medium">
                        Batas kembali: {formatDateShortID(tx.returnAt)}
                      </p>
                      <p className="text-xs text-slate-500">
                        Jaminan: {GUARANTEE_LABELS[tx.guaranteeType]} • Sisa:{" "}
                        {formatRupiah(sisa)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <a
                        href={`https://wa.me/${tx.customer.whatsapp}?text=${encodeURIComponent(
                          `Halo Kak ${
                            tx.renterName?.trim() || tx.customer.name
                          }, mengingatkan jadwal pengembalian alat TKTDW ADVENTURE (${tx.invoiceCode}) sudah melewati waktu kembali. Mohon konfirmasinya ya.`
                        )}`}
                        target="_blank"
                        rel="noreferrer"
                        className="min-h-[42px] px-3 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold text-xs flex items-center gap-1.5"
                      >
                        <Phone className="w-4 h-4" />
                        <span>WA</span>
                      </a>
                      <Link
                        href={`/transaksi/${tx.id}?checkin=1`}
                        className="min-h-[42px] px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold text-xs flex items-center justify-center"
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

        {/* Jadwal Ambil & Kembali Hari Ini */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          <div className="rounded-2xl bg-white border border-slate-200/80 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-amber-600" />
                <span>Jadwal Ambil Hari Ini</span>
              </h2>
              <Link
                href="/transaksi?filter=pickup_today"
                className="text-xs font-semibold text-slate-500 hover:text-slate-900"
              >
                Semua
              </Link>
            </div>

            {!data || data.pickupToday.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">
                Belum ada jadwal pengambilan hari ini.
              </p>
            ) : (
              <div className="space-y-2.5">
                {data.pickupToday.map((tx) => (
                  <div
                    key={tx.id}
                    className="rounded-xl border border-slate-200/80 p-3 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <Link
                          href={`/transaksi/${tx.id}`}
                          className="font-bold text-slate-900 text-sm"
                        >
                          {tx.renterName?.trim() || tx.customer.name}
                        </Link>
                        <p className="text-xs text-slate-500">
                          {tx.invoiceCode} • {formatDateShortID(tx.pickupAt)}
                        </p>
                      </div>
                      <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
                        Booking
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleSerahkanBarang(tx.id)}
                        disabled={busyId === tx.id}
                        className="flex-1 min-h-[42px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-4 h-4 text-amber-400" />
                        <span>
                          {busyId === tx.id ? "Memproses..." : "Serahkan Barang"}
                        </span>
                      </button>
                      <Link
                        href={`/transaksi/${tx.id}`}
                        className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 text-slate-700 font-semibold text-xs flex items-center justify-center"
                      >
                        Detail
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-white border border-slate-200/80 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <PackageCheck className="w-4 h-4 text-blue-600" />
                <span>Jadwal Kembali Hari Ini</span>
              </h2>
              <Link
                href="/transaksi?filter=return_today"
                className="text-xs font-semibold text-slate-500 hover:text-slate-900"
              >
                Semua
              </Link>
            </div>

            {!data || data.returnToday.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">
                Tidak ada jadwal pengembalian tersisa hari ini.
              </p>
            ) : (
              <div className="space-y-2.5">
                {data.returnToday.map((tx) => (
                  <div
                    key={tx.id}
                    className="rounded-xl border border-slate-200/80 p-3 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <Link
                          href={`/transaksi/${tx.id}`}
                          className="font-bold text-slate-900 text-sm"
                        >
                          {tx.renterName?.trim() || tx.customer.name}
                        </Link>
                        <p className="text-xs text-slate-500">
                          {tx.invoiceCode} • {formatDateShortID(tx.returnAt)}
                        </p>
                      </div>
                      <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700">
                        {GUARANTEE_LABELS[tx.guaranteeType]}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/transaksi/${tx.id}?checkin=1`}
                        className="flex-1 min-h-[42px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs flex items-center justify-center gap-1.5"
                      >
                        <PackageCheck className="w-4 h-4" />
                        <span>Proses Pengembalian</span>
                      </Link>
                      <Link
                        href={`/transaksi/${tx.id}`}
                        className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 text-slate-700 font-semibold text-xs flex items-center justify-center"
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
