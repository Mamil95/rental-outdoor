"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import AppShell from "@/components/AppShell";
import {
  derivePaymentInfo,
  formatDateShortID,
  formatDateTimeCsvWIB,
  formatRupiah,
  STATUS_LABELS,
} from "@/lib/format";
import {
  EXPENSE_CATEGORIES,
  EXPENSE_PAYMENT_METHODS,
  getCurrentWibMonthYear,
  getTodayWibDateInput,
  MONTH_NAMES_ID,
  toWibDateInputValue,
} from "@/lib/reports";
import type { PaymentStatus, TransactionStatus, UserRole } from "@prisma/client";
import {
  AlertCircle,
  Calendar,
  Download,
  Edit3,
  Plus,
  Receipt,
  Trash2,
  TrendingDown,
  TrendingUp,
  Trophy,
  Wallet,
  X,
} from "lucide-react";

interface ReportSummary {
  totalTransactions: number;
  totalRevenue: number;
  totalPaid: number;
  totalReceivable: number;
  totalPenalty: number;
  totalLateFee: number;
  totalDamageFee: number;
  totalCleaningFee: number;
  totalDiscount: number;
  totalExpenses: number;
  netCashflow: number;
  netProfitEstimate: number;
}

interface TopItemRow {
  itemId: string;
  itemName: string;
  categoryName: string;
  brand: string | null;
  subCategory: string | null;
  txCount: number;
  totalUnits: number;
  estimatedRevenue: number;
}

interface ExpenseCategorySummary {
  category: string;
  count: number;
  totalAmount: number;
}

interface ExpenseRow {
  id: string;
  expenseDate: string;
  category: string;
  paymentMethod?: string;
  description: string;
  amount: number;
  createdBy?: { id: string; name: string } | null;
}

interface ReportTxRow {
  id: string;
  invoiceCode: string;
  createdAt: string;
  pickupAt: string;
  returnAt: string;
  renterName: string;
  customerName: string;
  customerWhatsapp: string;
  itemsSummary: string;
  totalUnits: number;
  rentalSubtotal: number;
  discountAmount: number;
  penaltyAmount: number;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  paymentStatus: PaymentStatus;
  status: TransactionStatus;
}

interface ReportResponse {
  userRole?: UserRole;
  period: { month: number; year: number };
  summary: ReportSummary;
  topItems: TopItemRow[];
  expenseByCategory: ExpenseCategorySummary[];
  expenses: ExpenseRow[];
  transactions: ReportTxRow[];
}

function csvCell(value: unknown): string {
  const str = String(value ?? "");
  const escaped = str.replace(/"/g, '""');
  return `"${escaped}"`;
}

function formatThousandsInput(digits: string): string {
  const clean = digits.replace(/\D/g, "");
  if (!clean) return "";
  return new Intl.NumberFormat("id-ID").format(Number(clean));
}

function paymentBadgeClass(status: "LUNAS" | "DP" | "BELUM_BAYAR") {
  if (status === "LUNAS") {
    return "bg-emerald-100 text-emerald-800 border-emerald-200";
  }
  if (status === "DP") {
    return "bg-amber-100 text-amber-800 border-amber-200";
  }
  return "bg-red-100 text-red-700 border-red-200";
}

export default function LaporanPage() {
  const initialPeriod = useMemo(() => getCurrentWibMonthYear(), []);
  const [month, setMonth] = useState<number>(initialPeriod.month);
  const [year, setYear] = useState<number>(initialPeriod.year);
  const [tab, setTab] = useState<"overview" | "expenses" | "transactions">(
    "overview"
  );
  const [txPayFilter, setTxPayFilter] = useState<"ALL" | "UNPAID" | "PAID">(
    "ALL"
  );

  const [report, setReport] = useState<ReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");

  // Modal Tambah / Edit Pengeluaran
  const [expModalOpen, setExpModalOpen] = useState(false);
  const [editingExp, setEditingExp] = useState<ExpenseRow | null>(null);
  const [expDate, setExpDate] = useState(() => getTodayWibDateInput());
  const [expCategory, setExpCategory] = useState<string>(EXPENSE_CATEGORIES[0]);
  const [expPaymentMethod, setExpPaymentMethod] = useState<string>(
    EXPENSE_PAYMENT_METHODS[0]
  );
  const [expDescription, setExpDescription] = useState("");
  const [expAmountDigits, setExpAmountDigits] = useState("");
  const [expError, setExpError] = useState("");
  const [savingExp, setSavingExp] = useState(false);

  const yearOptions = useMemo(() => {
    const cur = initialPeriod.year;
    const list: number[] = [];
    for (let y = 2025; y <= Math.max(2027, cur + 1); y++) {
      list.push(y);
    }
    return list;
  }, [initialPeriod.year]);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const res = await fetch(`/api/reports?month=${month}&year=${year}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Gagal memuat data laporan.");
        return;
      }
      setReport(data);
    } catch {
      setErrorMsg("Gagal terhubung ke server saat memuat laporan.");
    } finally {
      setLoading(false);
    }
  }, [month, year]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  function openNewExpenseModal() {
    setEditingExp(null);
    setExpError("");
    const todayWib = getTodayWibDateInput();
    const sameCurrentMonth =
      month === initialPeriod.month && year === initialPeriod.year;
    const defaultDate = sameCurrentMonth
      ? todayWib
      : `${year}-${String(month).padStart(2, "0")}-01`;

    setExpDate(defaultDate);
    setExpCategory(EXPENSE_CATEGORIES[0]);
    setExpPaymentMethod(EXPENSE_PAYMENT_METHODS[0]);
    setExpDescription("");
    setExpAmountDigits("");
    setExpModalOpen(true);
  }

  function openEditExpenseModal(exp: ExpenseRow) {
    setEditingExp(exp);
    setExpError("");
    setExpDate(toWibDateInputValue(exp.expenseDate));
    setExpCategory(exp.category);
    setExpPaymentMethod(exp.paymentMethod || EXPENSE_PAYMENT_METHODS[0]);
    setExpDescription(exp.description);
    setExpAmountDigits(String(exp.amount));
    setExpModalOpen(true);
  }

  async function handleSaveExpense(e: React.FormEvent) {
    e.preventDefault();
    setExpError("");
    const numericAmount = Number(expAmountDigits || 0);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setExpError("Nominal pengeluaran harus lebih dari Rp 0.");
      return;
    }

    setSavingExp(true);
    try {
      const res = await fetch(
        editingExp ? `/api/expenses/${editingExp.id}` : "/api/expenses",
        {
          method: editingExp ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            expenseDate: expDate,
            category: expCategory,
            paymentMethod: expPaymentMethod,
            description: expDescription,
            amount: numericAmount,
          }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setExpError(data.error || "Gagal menyimpan pengeluaran.");
        return;
      }
      setExpModalOpen(false);
      await loadReport();
    } finally {
      setSavingExp(false);
    }
  }

  async function handleDeleteExpense(exp: ExpenseRow) {
    if (!confirm(`Hapus catatan pengeluaran "${exp.description}"?`)) return;
    const res = await fetch(`/api/expenses/${exp.id}`, { method: "DELETE" });
    if (res.ok) {
      await loadReport();
    }
  }

  const isKasir = report?.userRole === "KASIR";

  const filteredTransactions = useMemo(() => {
    const list = report?.transactions ?? [];
    if (txPayFilter === "UNPAID") {
      return list.filter((tx) => tx.paidAmount < tx.totalAmount);
    }
    if (txPayFilter === "PAID") {
      return list.filter((tx) => tx.paidAmount >= tx.totalAmount);
    }
    return list;
  }, [report?.transactions, txPayFilter]);

  function handleExportCsv() {
    if (!report) return;

    const lines: string[] = [];

    // Baris sep=, agar Microsoft Excel regional Indonesia otomatis memisah kolom dengan benar
    lines.push("sep=,");

    // Bagian 1: Rincian Transaksi Bulanan
    lines.push(
      [
        "No",
        "No Invoice",
        "Tgl Transaksi",
        "Tgl Ambil",
        "Tgl Kembali",
        "Nama Penyewa",
        "Nama Profil WA",
        "No WhatsApp",
        "Daftar Alat",
        "Total Unit",
        "Subtotal",
        "Diskon",
        "Denda",
        "Total Tagihan",
        "Sudah Dibayar",
        "Sisa Pembayaran",
        "Status Pembayaran",
        "Status Sewa",
      ]
        .map(csvCell)
        .join(",")
    );

    report.transactions.forEach((tx, idx) => {
      const payInfo = derivePaymentInfo(tx.paidAmount, tx.totalAmount);
      lines.push(
        [
          idx + 1,
          tx.invoiceCode,
          formatDateTimeCsvWIB(tx.createdAt),
          formatDateTimeCsvWIB(tx.pickupAt),
          formatDateTimeCsvWIB(tx.returnAt),
          tx.renterName,
          tx.customerName,
          tx.customerWhatsapp,
          tx.itemsSummary,
          tx.totalUnits,
          tx.rentalSubtotal,
          tx.discountAmount,
          tx.penaltyAmount,
          tx.totalAmount,
          tx.paidAmount,
          tx.remainingAmount,
          payInfo.label,
          STATUS_LABELS[tx.status] ?? tx.status,
        ]
          .map(csvCell)
          .join(",")
      );
    });

    // Bagian 2: Rincian Pengeluaran Operasional (kecuali role KASIR jika disembunyikan)
    if (!isKasir) {
      lines.push("");
      lines.push(csvCell("RINCIAN PENGELUARAN OPERASIONAL"));
      lines.push(
        ["No", "Tanggal", "Kategori", "Metode Bayar", "Keterangan", "Nominal"]
          .map(csvCell)
          .join(",")
      );

      report.expenses.forEach((exp, idx) => {
        lines.push(
          [
            idx + 1,
            toWibDateInputValue(exp.expenseDate),
            exp.category,
            exp.paymentMethod || "Tunai (Kasir)",
            exp.description,
            exp.amount,
          ]
            .map(csvCell)
            .join(",")
        );
      });
    }

    // Bagian 3: Ringkasan Keuangan Bulanan
    const s = report.summary;
    const monthLabel = MONTH_NAMES_ID[month - 1] ?? String(month);
    lines.push("");
    lines.push(csvCell(`RINGKASAN KEUANGAN - ${monthLabel.toUpperCase()} ${year}`));
    lines.push(["Keterangan", "Nilai"].map(csvCell).join(","));
    const summaryRows: Array<[string, number | string]> = [
      ["Total Transaksi", s.totalTransactions],
      ["Total Omzet Tagihan", s.totalRevenue],
      ["Uang Masuk (Terbayar)", s.totalPaid],
      ["Piutang (Belum Lunas)", s.totalReceivable],
      ["Total Denda", s.totalPenalty],
      ["Total Diskon", s.totalDiscount],
    ];
    if (!isKasir) {
      summaryRows.push(
        ["Total Pengeluaran", s.totalExpenses],
        ["Kas Bersih (Uang Masuk - Pengeluaran)", s.netCashflow],
        ["Estimasi Laba (Total Omzet - Pengeluaran)", s.netProfitEstimate]
      );
    }
    for (const [label, val] of summaryRows) {
      lines.push([label, val].map(csvCell).join(","));
    }

    const csvContent = "\uFEFF" + lines.join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const monthPad = String(month).padStart(2, "0");
    a.href = url;
    a.download = `Rekap-TKTDW-ADVENTURE-${year}-${monthPad}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const s = report?.summary;
  const monthLabel = MONTH_NAMES_ID[month - 1] ?? "";

  return (
    <AppShell
      title="Laporan & Keuangan"
      subtitle={`Rekap bulanan ${monthLabel} ${year} (berdasarkan Tgl Ambil WIB)`}
    >
      <div className="space-y-3">
        {/* Filter Periode & Tombol Aksi */}
        <section className="bg-white rounded-2xl border border-slate-200/80 p-3.5 sm:p-4 shadow-sm space-y-2.5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
            <div className="grid grid-cols-2 sm:flex sm:items-center gap-2">
              <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 min-h-[44px]">
                <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
                <select
                  value={month}
                  onChange={(e) => setMonth(Number(e.target.value))}
                  aria-label="Pilih Bulan"
                  className="bg-transparent font-semibold text-sm text-slate-900 outline-none w-full"
                >
                  {MONTH_NAMES_ID.map((mName, idx) => (
                    <option key={mName} value={idx + 1}>
                      {mName}
                    </option>
                  ))}
                </select>
              </div>

              <select
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                aria-label="Pilih Tahun"
                className="min-h-[44px] px-3.5 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-sm text-slate-900 outline-none"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={openNewExpenseModal}
                className="min-h-[44px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm"
              >
                <Plus className="w-4 h-4 text-amber-400" />
                <span>Catat Pengeluaran</span>
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={loading || !report}
                className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm"
              >
                <Download className="w-4 h-4" />
                <span>Export CSV (Google Sheets)</span>
              </button>
            </div>
          </div>

          <p className="text-[11px] text-slate-500">
            Transaksi dikelompokkan ke bulan <strong>Tanggal Ambil Alat</strong>{" "}
            (WIB) — booking DP H-1 untuk bulan depan otomatis masuk ke laporan
            bulan pengambilan.
          </p>
        </section>

        {errorMsg && (
          <div className="p-3 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Ringkasan Keuangan */}
        <section className="space-y-2.5">
          {/* Baris 1: Kas Bersih (disembunyikan untuk KASIR) + Omzet + Uang Masuk */}
          <div
            className={`grid grid-cols-1 ${
              isKasir ? "md:grid-cols-2" : "md:grid-cols-3"
            } gap-2.5 sm:gap-3`}
          >
            {!isKasir && (
              <div
                className={`rounded-2xl p-4 border shadow-sm ${
                  (s?.netCashflow ?? 0) >= 0
                    ? "bg-slate-900 border-slate-900 text-white"
                    : "bg-red-700 border-red-800 text-white"
                }`}
              >
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                    Kas Bersih (Masuk − Keluar)
                  </p>
                  {(s?.netCashflow ?? 0) >= 0 ? (
                    <TrendingUp className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <TrendingDown className="w-4 h-4 text-red-200" />
                  )}
                </div>
                <p className="text-2xl font-extrabold mt-1 tracking-tight">
                  {loading ? "…" : formatRupiah(s?.netCashflow ?? 0)}
                </p>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  Estimasi laba tagihan:{" "}
                  <strong className="text-amber-300">
                    {loading ? "…" : formatRupiah(s?.netProfitEstimate ?? 0)}
                  </strong>
                </p>
              </div>
            )}

            <div className="rounded-2xl bg-white border border-slate-200/80 p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Total Pendapatan / Omzet
                </p>
                <Receipt className="w-4 h-4 text-slate-400" />
              </div>
              <p className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-1">
                {loading ? "…" : formatRupiah(s?.totalRevenue ?? 0)}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Dari{" "}
                <strong className="text-slate-700">
                  {s?.totalTransactions ?? 0} transaksi
                </strong>{" "}
                aktif/selesai
              </p>
            </div>

            <div className="rounded-2xl bg-white border border-emerald-200 p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                  Uang Masuk / Terbayar
                </p>
                <Wallet className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="text-xl sm:text-2xl font-extrabold text-emerald-700 mt-1">
                {loading ? "…" : formatRupiah(s?.totalPaid ?? 0)}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                DP + Pelunasan + Denda terbayar
              </p>
            </div>
          </div>

          {/* Baris 2: Piutang + Pengeluaran (disembunyikan untuk KASIR) + Denda & Diskon */}
          <div
            className={`grid grid-cols-1 ${
              isKasir ? "sm:grid-cols-2" : "sm:grid-cols-3"
            } gap-2.5 sm:gap-3`}
          >
            <div className="rounded-2xl bg-white border border-amber-200 p-4 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">
                Piutang / Belum Lunas
              </p>
              <p
                className={`text-xl font-extrabold mt-1 ${
                  (s?.totalReceivable ?? 0) > 0
                    ? "text-red-600"
                    : "text-slate-900"
                }`}
              >
                {loading ? "…" : formatRupiah(s?.totalReceivable ?? 0)}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Sisa tagihan penyewa periode ini
              </p>
            </div>

            {!isKasir && (
              <div className="rounded-2xl bg-white border border-rose-200 p-4 shadow-sm">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-rose-700">
                  Total Pengeluaran
                </p>
                <p className="text-xl font-extrabold text-rose-700 mt-1">
                  {loading ? "…" : formatRupiah(s?.totalExpenses ?? 0)}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {report?.expenses.length ?? 0} catatan biaya keluar
                </p>
              </div>
            )}

            <div className="rounded-2xl bg-white border border-slate-200/80 p-4 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Denda &amp; Diskon
              </p>
              <div className="mt-1 space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Total Denda</span>
                  <span className="font-bold text-slate-900">
                    +{formatRupiah(s?.totalPenalty ?? 0)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Total Diskon</span>
                  <span className="font-bold text-emerald-700">
                    -{formatRupiah(s?.totalDiscount ?? 0)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Tabs Navigasi Konten Laporan */}
        <div className="grid grid-cols-3 bg-slate-200/70 p-1 rounded-2xl">
          <button
            type="button"
            onClick={() => setTab("overview")}
            className={`min-h-[42px] rounded-xl text-xs sm:text-sm font-bold transition ${
              tab === "overview"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600"
            }`}
          >
            Alat Terlaris
          </button>
          <button
            type="button"
            onClick={() => setTab("expenses")}
            className={`min-h-[42px] rounded-xl text-xs sm:text-sm font-bold transition ${
              tab === "expenses"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600"
            }`}
          >
            Pengeluaran ({report?.expenses.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setTab("transactions")}
            className={`min-h-[42px] rounded-xl text-xs sm:text-sm font-bold transition ${
              tab === "transactions"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600"
            }`}
          >
            Transaksi ({report?.transactions.length ?? 0})
          </button>
        </div>

        {/* TAB 1: TOP 10 ALAT TERLARIS & RINGKASAN PENGELUARAN PER KATEGORI */}
        {tab === "overview" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            <section
              className={`${
                isKasir ? "lg:col-span-3" : "lg:col-span-2"
              } bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm space-y-3`}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-bold text-slate-900 text-sm sm:text-base flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-amber-500" />
                  <span>Top 10 Alat &amp; Barang Terlaris</span>
                </h2>
                <span className="text-[11px] text-slate-400">
                  Satuan + Paket + Jual
                </span>
              </div>

              {loading ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  Memuat ranking alat...
                </div>
              ) : !report || report.topItems.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  Belum ada item keluar pada periode {monthLabel} {year}.
                </div>
              ) : (
                <div className="space-y-2">
                  {report.topItems.map((item, idx) => (
                    <div
                      key={item.itemId}
                      className="rounded-xl border border-slate-200/80 p-3 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-7 h-7 rounded-lg text-xs font-extrabold flex items-center justify-center shrink-0 ${
                            idx === 0
                              ? "bg-amber-500 text-white"
                              : idx === 1
                              ? "bg-slate-700 text-white"
                              : idx === 2
                              ? "bg-amber-100 text-amber-800"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          #{idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="font-bold text-sm text-slate-900 truncate">
                            {item.itemName}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {item.categoryName}
                            {item.subCategory ? ` • ${item.subCategory}` : ""}
                            {item.brand ? ` • ${item.brand}` : ""} •{" "}
                            {item.txCount}x transaksi
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <p className="font-extrabold text-sm text-slate-900">
                          {item.totalUnits} unit
                        </p>
                        <p className="text-[11px] font-semibold text-amber-700">
                          {formatRupiah(item.estimatedRevenue)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Ringkasan Pengeluaran Per Kategori (hanya non-KASIR) */}
            {!isKasir && (
              <section className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-bold text-slate-900 text-sm sm:text-base">
                    Pengeluaran per Kategori
                  </h2>
                  <button
                    type="button"
                    onClick={openNewExpenseModal}
                    className="text-xs font-bold text-amber-600 hover:text-amber-700"
                  >
                    + Tambah
                  </button>
                </div>

                {loading ? (
                  <div className="py-10 text-center text-xs text-slate-400">
                    Memuat pengeluaran...
                  </div>
                ) : !report || report.expenseByCategory.length === 0 ? (
                  <div className="py-8 text-center space-y-2">
                    <p className="text-xs text-slate-400">
                      Belum ada catatan pengeluaran di {monthLabel} {year}.
                    </p>
                    <button
                      type="button"
                      onClick={openNewExpenseModal}
                      className="min-h-[40px] px-3.5 rounded-xl bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5 text-amber-400" />
                      <span>Catat Pengeluaran</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {report.expenseByCategory.map((cat) => (
                      <div
                        key={cat.category}
                        className="rounded-xl bg-slate-50 border border-slate-200/70 p-3 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-xs text-slate-900 truncate">
                            {cat.category}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {cat.count} catatan
                          </p>
                        </div>
                        <span className="font-extrabold text-sm text-rose-700 shrink-0">
                          {formatRupiah(cat.totalAmount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        )}

        {/* TAB 2: DAFTAR PENGELUARAN OPERASIONAL */}
        {tab === "expenses" && (
          <section className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-bold text-slate-900 text-sm sm:text-base">
                  Catatan Pengeluaran — {monthLabel} {year}
                </h2>
                {!isKasir && (
                  <p className="text-xs text-slate-500">
                    Total:{" "}
                    <strong className="text-rose-700">
                      {formatRupiah(s?.totalExpenses ?? 0)}
                    </strong>
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={openNewExpenseModal}
                className="min-h-[42px] px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4 text-amber-400" />
                <span>Tambah</span>
              </button>
            </div>

            {loading ? (
              <div className="py-10 text-center text-xs text-slate-400">
                Memuat daftar pengeluaran...
              </div>
            ) : !report || report.expenses.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                Belum ada pengeluaran tercatat pada {monthLabel} {year}.
              </div>
            ) : (
              <div className="space-y-2">
                {report.expenses.map((exp) => (
                  <div
                    key={exp.id}
                    className="rounded-xl border border-slate-200/80 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200">
                          {exp.category}
                        </span>
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
                          {exp.paymentMethod || "Tunai (Kasir)"}
                        </span>
                        <span className="text-xs text-slate-500">
                          {toWibDateInputValue(exp.expenseDate)}
                        </span>
                      </div>
                      <p className="font-semibold text-sm text-slate-900">
                        {exp.description}
                      </p>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                      <span className="font-extrabold text-sm text-rose-700">
                        -{formatRupiah(exp.amount)}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditExpenseModal(exp)}
                          title="Edit Pengeluaran"
                          className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 flex items-center justify-center"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteExpense(exp)}
                          title="Hapus Pengeluaran"
                          className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 text-slate-500 hover:text-red-600 hover:bg-red-50 flex items-center justify-center"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB 3: RINCIAN TRANSAKSI BULANAN */}
        {tab === "transactions" && (
          <section className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <h2 className="font-bold text-slate-900 text-sm sm:text-base">
                  Rincian Transaksi — {monthLabel} {year}
                </h2>
                <p className="text-xs text-slate-500">
                  Klik transaksi untuk membuka detail nota atau proses pelunasan.
                </p>
              </div>

              {/* Filter Cepat Piutang */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {(
                  [
                    { key: "ALL", label: "Semua" },
                    { key: "UNPAID", label: "Belum Lunas" },
                    { key: "PAID", label: "Lunas" },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setTxPayFilter(f.key)}
                    className={`min-h-[36px] px-3 rounded-full text-xs font-bold border transition ${
                      txPayFilter === f.key
                        ? f.key === "UNPAID"
                          ? "bg-red-600 text-white border-red-600"
                          : "bg-slate-900 text-white border-slate-900"
                        : "bg-slate-50 text-slate-600 border-slate-200"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {loading ? (
              <div className="py-10 text-center text-xs text-slate-400">
                Memuat transaksi...
              </div>
            ) : filteredTransactions.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                Tidak ada transaksi yang sesuai filter di {monthLabel} {year}.
              </div>
            ) : (
              <>
                {/* Tabel Desktop */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 uppercase text-[11px]">
                        <th className="py-2.5 pr-3">Invoice</th>
                        <th className="py-2.5 pr-3">Tgl Ambil</th>
                        <th className="py-2.5 pr-3">Penyewa</th>
                        <th className="py-2.5 pr-3">Daftar Alat</th>
                        <th className="py-2.5 pr-3 text-right">Total</th>
                        <th className="py-2.5 pr-3 text-right">Dibayar</th>
                        <th className="py-2.5 pr-3 text-right">Sisa</th>
                        <th className="py-2.5 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredTransactions.map((tx) => {
                        const payInfo = derivePaymentInfo(
                          tx.paidAmount,
                          tx.totalAmount
                        );
                        return (
                          <tr key={tx.id} className="hover:bg-slate-50">
                            <td className="py-2.5 pr-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                              <Link
                                href={`/transaksi/${tx.id}`}
                                className="hover:text-amber-600 underline-offset-2 hover:underline"
                              >
                                {tx.invoiceCode}
                              </Link>
                            </td>
                            <td className="py-2.5 pr-3 text-slate-600 whitespace-nowrap">
                              {formatDateShortID(tx.pickupAt)}
                            </td>
                            <td className="py-2.5 pr-3">
                              <p className="font-semibold text-slate-900">
                                {tx.renterName}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {tx.customerWhatsapp}
                              </p>
                            </td>
                            <td className="py-2.5 pr-3 max-w-[230px]">
                              <p className="line-clamp-2 text-slate-600">
                                {tx.itemsSummary}
                              </p>
                            </td>
                            <td className="py-2.5 pr-3 text-right font-bold text-slate-900 whitespace-nowrap">
                              {formatRupiah(tx.totalAmount)}
                            </td>
                            <td className="py-2.5 pr-3 text-right font-semibold text-emerald-700 whitespace-nowrap">
                              {formatRupiah(tx.paidAmount)}
                            </td>
                            <td className="py-2.5 pr-3 text-right font-bold whitespace-nowrap">
                              <span
                                className={
                                  tx.remainingAmount > 0
                                    ? "text-red-600"
                                    : "text-slate-400"
                                }
                              >
                                {formatRupiah(tx.remainingAmount)}
                              </span>
                            </td>
                            <td className="py-2.5 text-right whitespace-nowrap">
                              <div className="inline-flex flex-col items-end gap-1">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${paymentBadgeClass(
                                    payInfo.status
                                  )}`}
                                >
                                  {payInfo.shortLabel}
                                </span>
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600">
                                  {STATUS_LABELS[tx.status]}
                                </span>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Kartu Mobile (iPhone) */}
                <div className="md:hidden space-y-2.5">
                  {filteredTransactions.map((tx) => {
                    const payInfo = derivePaymentInfo(
                      tx.paidAmount,
                      tx.totalAmount
                    );
                    return (
                      <Link
                        key={tx.id}
                        href={`/transaksi/${tx.id}`}
                        className="block rounded-xl border border-slate-200 p-3.5 space-y-2 hover:border-amber-400"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-bold text-sm text-slate-900 truncate">
                              {tx.renterName}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {tx.invoiceCode} • {formatDateShortID(tx.pickupAt)}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${paymentBadgeClass(
                                payInfo.status
                              )}`}
                            >
                              {payInfo.shortLabel}
                            </span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                              {STATUS_LABELS[tx.status]}
                            </span>
                          </div>
                        </div>

                        <p className="text-xs text-slate-600 line-clamp-2">
                          {tx.itemsSummary}
                        </p>

                        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-[11px]">
                          <div>
                            <p className="text-slate-400">Total</p>
                            <p className="font-bold text-slate-900">
                              {formatRupiah(tx.totalAmount)}
                            </p>
                          </div>
                          <div>
                            <p className="text-slate-400">Dibayar</p>
                            <p className="font-bold text-emerald-700">
                              {formatRupiah(tx.paidAmount)}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-slate-400">Sisa</p>
                            <p
                              className={`font-bold ${
                                tx.remainingAmount > 0
                                  ? "text-red-600"
                                  : "text-slate-500"
                              }`}
                            >
                              {tx.remainingAmount > 0
                                ? formatRupiah(tx.remainingAmount)
                                : "Lunas"}
                            </p>
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </>
            )}
          </section>
        )}
      </div>

      {/* Modal Tambah / Edit Pengeluaran */}
      {expModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-bold text-slate-900">
                {editingExp ? "Edit Pengeluaran" : "Catat Pengeluaran Baru"}
              </h2>
              <button
                type="button"
                onClick={() => setExpModalOpen(false)}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-100 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {expError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{expError}</span>
              </div>
            )}

            <form onSubmit={handleSaveExpense} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Tanggal Pengeluaran *
                </label>
                <input
                  type="date"
                  required
                  value={expDate}
                  onChange={(e) => setExpDate(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Kategori Pengeluaran *
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {EXPENSE_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setExpCategory(cat)}
                      className={`min-h-[36px] px-3 rounded-full text-xs font-semibold border transition ${
                        expCategory === cat
                          ? "bg-slate-900 text-white border-slate-900"
                          : "bg-slate-50 text-slate-700 border-slate-200"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Metode Bayar *
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {EXPENSE_PAYMENT_METHODS.map((pm) => (
                    <button
                      key={pm}
                      type="button"
                      onClick={() => setExpPaymentMethod(pm)}
                      className={`min-h-[42px] px-3 rounded-xl text-xs font-bold border transition ${
                        expPaymentMethod === pm
                          ? "bg-slate-900 text-white border-slate-900"
                          : "bg-slate-50 text-slate-700 border-slate-200"
                      }`}
                    >
                      {pm}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Keterangan / Keperluan *
                </label>
                <input
                  type="text"
                  required
                  value={expDescription}
                  onChange={(e) => setExpDescription(e.target.value)}
                  placeholder="Misal: Beli gas hicook 1 dus / jahit tenda"
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Nominal (Rp) *
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400">
                    Rp
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    value={formatThousandsInput(expAmountDigits)}
                    onChange={(e) =>
                      setExpAmountDigits(e.target.value.replace(/\D/g, ""))
                    }
                    placeholder="50.000"
                    className="w-full min-h-[46px] pl-10 pr-3.5 rounded-xl border border-slate-300 font-bold"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingExp}
                className="w-full min-h-[48px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm disabled:opacity-60"
              >
                {savingExp
                  ? "Menyimpan..."
                  : editingExp
                  ? "Simpan Perubahan"
                  : "Simpan Pengeluaran"}
              </button>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
