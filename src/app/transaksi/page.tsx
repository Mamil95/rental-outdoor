"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import AppShell from "@/components/AppShell";
import {
  formatDateShortID,
  formatDurationBadge,
  formatRupiah,
  GUARANTEE_LABELS,
  STATUS_LABELS,
} from "@/lib/format";
import type { GuaranteeType, TransactionStatus } from "@prisma/client";
import {
  AlertTriangle,
  ChevronRight,
  Search,
  Clock,
  CheckCircle2,
} from "lucide-react";

interface TxRow {
  id: string;
  invoiceCode: string;
  renterName?: string | null;
  pickupAt: string;
  returnAt: string;
  durationHours: number;
  priceMultiplier: number;
  status: TransactionStatus;
  paymentStatus: string;
  guaranteeType: GuaranteeType;
  totalAmount: number;
  paidAmount: number;
  customer: {
    id: string;
    name: string;
    whatsapp: string;
    flag: string;
  };
  bundles: Array<{ id: string; bundleNameSnapshot: string; qty: number }>;
  items: Array<{
    id: string;
    itemNameSnapshot: string;
    brandSnapshot?: string | null;
    qty: number;
    transactionBundleId: string | null;
  }>;
}

const FILTER_TABS = [
  { key: "ALL", label: "Semua" },
  { key: "BOOKING", label: "Booking" },
  { key: "SEDANG_DISEWA", label: "Sedang Disewa" },
  { key: "overdue", label: "Terlambat" },
  { key: "SELESAI", label: "Selesai" },
];

function TransaksiContent() {
  const searchParams = useSearchParams();
  const initialFilter = searchParams.get("filter") || "ALL";

  const [activeTab, setActiveTab] = useState(initialFilter);
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<TxRow[]>([]);
  const [loading, setLoading] = useState(true);

  const loadTransactions = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (
        activeTab === "pickup_today" ||
        activeTab === "return_today" ||
        activeTab === "overdue"
      ) {
        params.set("filter", activeTab);
      } else if (activeTab !== "ALL") {
        params.set("status", activeTab);
      }
      if (search.trim()) {
        params.set("q", search.trim());
      }
      const res = await fetch(`/api/transactions?${params.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setRows(data.transactions ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [activeTab, search]);

  useEffect(() => {
    const t = setTimeout(loadTransactions, 200);
    return () => clearTimeout(t);
  }, [loadTransactions]);

  const nowMs = Date.now();

  return (
    <AppShell
      title="Daftar Transaksi"
      subtitle="Pantau booking, barang keluar, keterlambatan, dan nota"
    >
      <div className="space-y-4">
        <div className="relative">
          <Search className="w-5 h-5 text-charcoal-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kode invoice, nama penyewa, atau no WA..."
            className="w-full min-h-[48px] pl-11 pr-4 rounded-xl bg-white border border-charcoal-200 focus:border-sunset-500 outline-none"
          />
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
          {FILTER_TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setActiveTab(t.key)}
              className={`min-h-[42px] px-4 rounded-full text-xs font-bold whitespace-nowrap border transition ${
                activeTab === t.key
                  ? t.key === "overdue"
                    ? "bg-red-600 text-white border-red-600"
                    : "bg-charcoal-900 text-white border-charcoal-900"
                  : "bg-white text-charcoal-600 border-charcoal-200"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="py-12 text-center text-sm text-charcoal-400">
            Memuat transaksi...
          </div>
        ) : rows.length === 0 ? (
          <div className="py-12 text-center text-sm text-charcoal-400 bg-white rounded-2xl border border-charcoal-200">
            Tidak ada transaksi ditemukan.
          </div>
        ) : (
          <div className="space-y-2.5">
            {rows.map((tx) => {
              const isOverdue =
                tx.status === "SEDANG_DISEWA" &&
                new Date(tx.returnAt).getTime() < nowMs;
              const sisa = Math.max(0, tx.totalAmount - tx.paidAmount);
              const standalone = tx.items.filter((i) => !i.transactionBundleId);

              return (
                <Link
                  key={tx.id}
                  href={`/transaksi/${tx.id}`}
                  className={`block rounded-2xl p-4 border shadow-sm transition active:scale-[0.995] ${
                    isOverdue
                      ? "bg-red-50/70 border-red-300"
                      : "bg-white border-charcoal-200 hover:border-sunset-400"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-charcoal-900 text-base">
                          {tx.renterName?.trim() || tx.customer.name}
                        </span>
                        {tx.renterName &&
                          tx.renterName.trim().toLowerCase() !==
                            tx.customer.name.trim().toLowerCase() && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                              WA: {tx.customer.name}
                            </span>
                          )}
                        <span className="text-xs font-mono text-charcoal-500">
                          {tx.invoiceCode}
                        </span>
                      </div>
                      <p className="text-xs text-charcoal-500">
                        {tx.customer.whatsapp} •{" "}
                        {GUARANTEE_LABELS[tx.guaranteeType]} •{" "}
                        <span className="font-semibold text-sunset-700">
                          {formatDurationBadge(
                            tx.durationHours ?? 36,
                            tx.priceMultiplier ?? 1
                          )}
                        </span>
                      </p>
                    </div>

                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span
                        className={`text-[11px] font-bold px-2.5 py-1 rounded-full flex items-center gap-1 ${
                          isOverdue
                            ? "bg-red-600 text-white"
                            : tx.status === "BOOKING"
                            ? "bg-sunset-100 text-sunset-800"
                            : tx.status === "SEDANG_DISEWA"
                            ? "bg-blue-100 text-blue-800"
                            : tx.status === "SELESAI"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-charcoal-200 text-charcoal-600"
                        }`}
                      >
                        {isOverdue && <AlertTriangle className="w-3 h-3" />}
                        {tx.status === "SELESAI" && (
                          <CheckCircle2 className="w-3 h-3" />
                        )}
                        {tx.status === "BOOKING" && (
                          <Clock className="w-3 h-3" />
                        )}
                        <span>
                          {isOverdue ? "TERLAMBAT" : STATUS_LABELS[tx.status]}
                        </span>
                      </span>
                    </div>
                  </div>

                  <div className="mt-2.5 text-xs text-charcoal-600 line-clamp-1">
                    {[
                      ...tx.bundles.map(
                        (b) => `${b.qty}x ${b.bundleNameSnapshot}`
                      ),
                      ...standalone.map(
                        (i) =>
                          `${i.qty}x ${i.itemNameSnapshot}${
                            i.brandSnapshot ? ` (${i.brandSnapshot})` : ""
                          }`
                      ),
                    ].join(", ")}
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-charcoal-100 flex items-center justify-between text-xs">
                    <div className="text-charcoal-500">
                      <span>Ambil: {formatDateShortID(tx.pickupAt)}</span>
                      <span className="mx-1.5">•</span>
                      <span
                        className={isOverdue ? "text-red-700 font-bold" : ""}
                      >
                        Kembali: {formatDateShortID(tx.returnAt)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 font-bold text-charcoal-900">
                      <span>{formatRupiah(tx.totalAmount)}</span>
                      {sisa > 0 && (
                        <span className="text-sunset-700">
                          (Sisa {formatRupiah(sisa)})
                        </span>
                      )}
                      <ChevronRight className="w-4 h-4 text-charcoal-400" />
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function TransaksiPage() {
  return (
    <Suspense
      fallback={
        <AppShell title="Daftar Transaksi">
          <div className="py-12 text-center text-sm text-charcoal-400">
            Memuat transaksi...
          </div>
        </AppShell>
      }
    >
      <TransaksiContent />
    </Suspense>
  );
}
