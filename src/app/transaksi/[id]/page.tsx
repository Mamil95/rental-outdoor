"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import AppShell from "@/components/AppShell";
import {
  CONDITION_LABELS,
  formatDateTimeID,
  formatDurationBadge,
  formatRupiah,
  GUARANTEE_LABELS,
  PAYMENT_STATUS_LABELS,
  STATUS_LABELS,
  STORE_INFO,
  toLocalDatetimeInputValue,
} from "@/lib/format";
import { buildWhatsAppReceiptUrl } from "@/lib/whatsapp";
import type {
  CustomerFlag,
  GuaranteeType,
  PaymentStatus,
  ReturnCondition,
  TransactionStatus,
} from "@prisma/client";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  MessageCircle,
  PackageCheck,
  Printer,
  Wallet,
  X,
  CheckSquare,
  Square,
  MapPin,
} from "lucide-react";

interface TxDetail {
  id: string;
  invoiceCode: string;
  pickupAt: string;
  returnAt: string;
  actualReturnAt: string | null;
  durationHours: number;
  durationDays: number;
  priceMultiplier: number;
  guaranteeType: GuaranteeType;
  guaranteeNote: string | null;
  status: TransactionStatus;
  paymentStatus: PaymentStatus;
  rentalSubtotal: number;
  dpAmount: number;
  paidAmount: number;
  lateFee: number;
  damageFee: number;
  cleaningFee: number;
  discountAmount: number;
  totalAmount: number;
  notes: string | null;
  returnNotes: string | null;
  createdAt: string;
  customer: {
    id: string;
    name: string;
    whatsapp: string;
    flag: CustomerFlag;
  };
  bundles: Array<{
    id: string;
    bundleId: string;
    bundleNameSnapshot: string;
    dailyPriceSnapshot: number;
    qty: number;
    subtotal: number;
  }>;
  items: Array<{
    id: string;
    itemId: string;
    transactionBundleId: string | null;
    itemNameSnapshot: string;
    subCategorySnapshot: string | null;
    brandSnapshot: string | null;
    dailyPriceSnapshot: number;
    qty: number;
    subtotal: number;
    returnedQty: number;
    isCheckedIn: boolean;
    conditionStatus: ReturnCondition;
    conditionNote: string | null;
  }>;
}

interface CheckinItemDraft {
  transactionItemId: string;
  itemName: string;
  qty: number;
  returnedQty: number;
  isCheckedIn: boolean;
  conditionStatus: ReturnCondition;
  conditionNote: string;
  moveDamagedToMaintenance: boolean;
  damagedUnitsCount: number;
}

function TransaksiDetailContent() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const txId = params.id;

  const [tx, setTx] = useState<TxDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Modal Pengembalian (Check-in)
  const [checkinOpen, setCheckinOpen] = useState(false);
  const [actualReturnAt, setActualReturnAt] = useState(() =>
    toLocalDatetimeInputValue(new Date())
  );
  const [itemDrafts, setItemDrafts] = useState<CheckinItemDraft[]>([]);
  const [lateFee, setLateFee] = useState("0");
  const [damageFee, setDamageFee] = useState("0");
  const [cleaningFee, setCleaningFee] = useState("0");
  const [additionalPaid, setAdditionalPaid] = useState("0");
  const [returnNotes, setReturnNotes] = useState("");

  const loadTx = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/transactions/${txId}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setTx(data.transaction);
      }
    } finally {
      setLoading(false);
    }
  }, [txId]);

  useEffect(() => {
    loadTx();
  }, [loadTx]);

  // Hitung saran denda keterlambatan: 50% dari tarif dasar 1 periode (36 jam) per blok keterlambatan 36 jam (dengan toleransi 2 jam)
  const computeSuggestedLateFee = useCallback(
    (transaction: TxDetail, actualDate: Date) => {
      const due = new Date(transaction.returnAt);
      const diffHours = (actualDate.getTime() - due.getTime()) / (1000 * 60 * 60);
      if (diffHours <= 2) return 0; // Toleransi awal 2 jam
      const basePerPeriod =
        transaction.priceMultiplier > 0
          ? Math.round(transaction.rentalSubtotal / transaction.priceMultiplier)
          : transaction.rentalSubtotal;
      const lateBlocks = Math.max(1, Math.ceil((diffHours - 2) / 36));
      return Math.round(lateBlocks * 0.5 * basePerPeriod);
    },
    []
  );

  const openCheckinModal = useCallback(
    (transaction: TxDetail) => {
      const now = new Date();
      setActualReturnAt(toLocalDatetimeInputValue(now));

      const autoLateFee = computeSuggestedLateFee(transaction, now);

      setLateFee(String(autoLateFee));
      setDamageFee("0");
      setCleaningFee("0");
      setReturnNotes("");

      const initialRemaining = Math.max(
        0,
        transaction.totalAmount - transaction.paidAmount
      );
      setAdditionalPaid(String(initialRemaining + autoLateFee));

      setItemDrafts(
        transaction.items.map((i) => ({
          transactionItemId: i.id,
          itemName: `${i.itemNameSnapshot}${
            i.brandSnapshot ? ` (${i.brandSnapshot})` : ""
          }`,
          qty: i.qty,
          returnedQty: i.qty,
          isCheckedIn: true,
          conditionStatus: "BAIK",
          conditionNote: "",
          moveDamagedToMaintenance: false,
          damagedUnitsCount: 1,
        }))
      );
      setCheckinOpen(true);
    },
    [computeSuggestedLateFee]
  );

  useEffect(() => {
    if (
      tx &&
      searchParams.get("checkin") === "1" &&
      tx.status === "SEDANG_DISEWA"
    ) {
      openCheckinModal(tx);
    }
  }, [tx, searchParams, openCheckinModal]);

  function handleActualReturnChange(newVal: string) {
    setActualReturnAt(newVal);
    if (!tx) return;
    const actual = new Date(newVal);
    if (Number.isNaN(actual.getTime())) return;
    const suggested = computeSuggestedLateFee(tx, actual);
    setLateFee(String(suggested));
  }

  async function updateStatus(nextStatus: TransactionStatus) {
    if (!tx) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/transactions/${tx.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (res.ok) await loadTx();
    } finally {
      setBusy(false);
    }
  }

  async function markLunas() {
    if (!tx) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/transactions/${tx.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markLunas: true }),
      });
      if (res.ok) await loadTx();
    } finally {
      setBusy(false);
    }
  }

  async function submitCheckin(e: React.FormEvent) {
    e.preventDefault();
    if (!tx) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/transactions/${tx.id}/checkin`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actualReturnAt: new Date(actualReturnAt).toISOString(),
          lateFee: Number(lateFee || 0),
          damageFee: Number(damageFee || 0),
          cleaningFee: Number(cleaningFee || 0),
          additionalPaid: Number(additionalPaid || 0),
          returnNotes,
          items: itemDrafts.map((d) => ({
            transactionItemId: d.transactionItemId,
            returnedQty: d.returnedQty,
            isCheckedIn: d.isCheckedIn,
            conditionStatus: d.conditionStatus,
            conditionNote: d.conditionNote || null,
            moveDamagedToMaintenance: d.moveDamagedToMaintenance,
            damagedUnitsCount: d.damagedUnitsCount,
          })),
        }),
      });
      if (res.ok) {
        setCheckinOpen(false);
        await loadTx();
      }
    } finally {
      setBusy(false);
    }
  }

  const totalCheckinFines =
    Math.max(0, Number(lateFee || 0)) +
    Math.max(0, Number(damageFee || 0)) +
    Math.max(0, Number(cleaningFee || 0));

  const checkinGrandTotal = tx
    ? Math.max(0, tx.rentalSubtotal + totalCheckinFines - tx.discountAmount)
    : 0;
  const checkinRemainingDue = tx
    ? Math.max(0, checkinGrandTotal - tx.paidAmount)
    : 0;

  const waUrl = useMemo(() => {
    if (!tx) return "#";
    return buildWhatsAppReceiptUrl({
      invoiceCode: tx.invoiceCode,
      customerName: tx.customer.name,
      customerWhatsapp: tx.customer.whatsapp,
      pickupAt: tx.pickupAt,
      returnAt: tx.returnAt,
      durationHours: tx.durationHours ?? 36,
      durationDays: tx.durationDays ?? 1,
      priceMultiplier: tx.priceMultiplier ?? 1,
      guaranteeType: tx.guaranteeType,
      guaranteeNote: tx.guaranteeNote,
      status: tx.status,
      paymentStatus: tx.paymentStatus,
      rentalSubtotal: tx.rentalSubtotal,
      dpAmount: tx.dpAmount,
      paidAmount: tx.paidAmount,
      lateFee: tx.lateFee,
      damageFee: tx.damageFee,
      cleaningFee: tx.cleaningFee,
      discountAmount: tx.discountAmount,
      totalAmount: tx.totalAmount,
      notes: tx.notes,
      bundles: tx.bundles,
      items: tx.items,
    });
  }, [tx]);

  if (loading) {
    return (
      <AppShell title="Detail Transaksi">
        <div className="py-12 text-center text-sm text-charcoal-400">
          Memuat detail nota...
        </div>
      </AppShell>
    );
  }

  if (!tx) {
    return (
      <AppShell title="Detail Transaksi">
        <div className="py-12 text-center space-y-3">
          <p className="text-charcoal-500">Transaksi tidak ditemukan.</p>
          <Link
            href="/transaksi"
            className="inline-flex min-h-[44px] px-4 rounded-xl bg-charcoal-900 text-white font-semibold items-center"
          >
            Kembali ke Daftar Transaksi
          </Link>
        </div>
      </AppShell>
    );
  }

  const remaining = Math.max(0, tx.totalAmount - tx.paidAmount);
  const isOverdue =
    tx.status === "SEDANG_DISEWA" &&
    new Date(tx.returnAt).getTime() < Date.now();
  const standaloneItems = tx.items.filter((i) => !i.transactionBundleId);

  const overdueDiffHours =
    tx.status === "SEDANG_DISEWA"
      ? (new Date(actualReturnAt).getTime() -
          new Date(tx.returnAt).getTime()) /
        (1000 * 60 * 60)
      : 0;

  return (
    <AppShell
      title={tx.invoiceCode}
      subtitle={`Penyewa: ${tx.customer.name} (${tx.customer.whatsapp})`}
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <Link
            href="/transaksi"
            className="min-h-[44px] px-3 rounded-xl bg-white border border-charcoal-200 text-charcoal-700 font-semibold text-xs flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Daftar Transaksi</span>
          </Link>
          <button
            onClick={() => window.print()}
            className="min-h-[44px] px-3.5 rounded-xl bg-white border border-charcoal-200 text-charcoal-700 font-semibold text-xs flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak / PDF Struk</span>
          </button>
        </div>

        {/* Banner Overdue */}
        {isOverdue && (
          <div className="rounded-2xl bg-red-600 text-white p-4 flex items-center justify-between gap-3 shadow-md">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <div>
                <p className="font-extrabold text-sm">
                  TERLAMBAT MENGEMBALIKAN ALAT
                </p>
                <p className="text-xs opacity-90">
                  Jadwal kembali: {formatDateTimeID(tx.returnAt)}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Tombol Aksi Utama */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <a
            href={waUrl}
            target="_blank"
            rel="noreferrer"
            className="min-h-[50px] px-4 rounded-2xl bg-[#25D366] hover:bg-[#1fb858] text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-sm"
          >
            <MessageCircle className="w-5 h-5" />
            <span>Kirim Nota ke WA</span>
          </a>

          {tx.status === "BOOKING" && (
            <button
              onClick={() => updateStatus("SEDANG_DISEWA")}
              disabled={busy}
              className="min-h-[50px] px-4 rounded-2xl bg-charcoal-900 hover:bg-charcoal-800 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-sm border-b-4 border-sunset-500"
            >
              <CheckCircle2 className="w-5 h-5 text-sunset-400" />
              <span>Serahkan Barang (Mulai Sewa)</span>
            </button>
          )}

          {tx.status === "SEDANG_DISEWA" && (
            <button
              onClick={() => openCheckinModal(tx)}
              disabled={busy}
              className="min-h-[50px] px-4 rounded-2xl bg-sunset-500 hover:bg-sunset-600 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-sm"
            >
              <PackageCheck className="w-5 h-5" />
              <span>Proses Pengembalian (Check-in)</span>
            </button>
          )}
        </div>

        {/* Tombol Sekunder: Pelunasan / Batal */}
        {(remaining > 0 && tx.status !== "DIBATALKAN") ||
        tx.status === "BOOKING" ? (
          <div className="flex flex-wrap gap-2">
            {remaining > 0 && (
              <button
                onClick={markLunas}
                disabled={busy}
                className="min-h-[44px] px-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold text-xs flex items-center gap-1.5"
              >
                <Wallet className="w-4 h-4" />
                <span>Lunasi Sisa ({formatRupiah(remaining)})</span>
              </button>
            )}
            {tx.status === "BOOKING" && (
              <button
                onClick={() => {
                  if (confirm("Yakin ingin membatalkan booking ini?")) {
                    updateStatus("DIBATALKAN");
                  }
                }}
                disabled={busy}
                className="min-h-[44px] px-4 rounded-xl bg-red-50 border border-red-200 text-red-700 font-bold text-xs"
              >
                Batalkan Booking
              </button>
            )}
          </div>
        ) : null}

        {/* TAMPILAN NOTA RESMI TKTDW ADVENTURE (Print / Screenshot Ready) */}
        <section
          id="printable-receipt"
          className="bg-white rounded-3xl border border-charcoal-200 shadow-md max-w-xl mx-auto overflow-hidden"
        >
          {/* Kop Nota Bergaya Outdoor Brand */}
          <div className="bg-charcoal-900 text-white px-5 py-5 border-b-4 border-sunset-500">
            <div className="flex items-center gap-3.5">
              <div className="w-16 h-16 rounded-2xl bg-white p-1 shrink-0 overflow-hidden shadow">
                <img
                  src="/logo.jpg"
                  alt="TKTDW Adventure"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-lg font-extrabold tracking-tight text-white">
                  {STORE_INFO.name}
                </p>
                <p className="text-[11px] font-bold uppercase tracking-widest text-sunset-400">
                  {STORE_INFO.tagline}
                </p>
                <p className="text-[11px] text-charcoal-300 mt-1 flex items-start gap-1 leading-snug">
                  <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-sunset-400" />
                  <span>{STORE_INFO.address}</span>
                </p>
              </div>
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-5">
            {/* Baris Invoice & Status */}
            <div className="flex items-center justify-between gap-2 pb-4 border-b border-dashed border-charcoal-200 flex-wrap">
              <div>
                <p className="text-[11px] uppercase tracking-wider font-bold text-charcoal-400">
                  Nomor Nota
                </p>
                <p className="text-lg font-extrabold text-charcoal-900 font-mono">
                  {tx.invoiceCode}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold px-3 py-1 rounded-full bg-charcoal-100 text-charcoal-800">
                  {STATUS_LABELS[tx.status]}
                </span>
                <span
                  className={`text-xs font-bold px-3 py-1 rounded-full ${
                    remaining === 0
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-sunset-100 text-sunset-800"
                  }`}
                >
                  {remaining === 0
                    ? "LUNAS"
                    : PAYMENT_STATUS_LABELS[tx.paymentStatus]}
                </span>
              </div>
            </div>

            {/* Data Penyewa & Jadwal */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-charcoal-50 rounded-2xl p-3.5 border border-charcoal-100">
              <div className="space-y-1.5">
                <div>
                  <span className="text-charcoal-400 block">Penyewa</span>
                  <span className="font-bold text-charcoal-900 text-sm">
                    {tx.customer.name}
                  </span>
                  <span className="block text-charcoal-600">
                    {tx.customer.whatsapp}
                  </span>
                </div>
                <div>
                  <span className="text-charcoal-400 block">Jaminan</span>
                  <span className="font-semibold text-charcoal-800">
                    {GUARANTEE_LABELS[tx.guaranteeType]}
                    {tx.guaranteeNote ? ` (${tx.guaranteeNote})` : ""}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <div>
                  <span className="text-charcoal-400 block">Ambil Alat</span>
                  <span className="font-semibold text-charcoal-800">
                    {formatDateTimeID(tx.pickupAt)}
                  </span>
                </div>
                <div>
                  <span className="text-charcoal-400 block">
                    Jadwal Kembali
                  </span>
                  <span className="font-semibold text-charcoal-800">
                    {formatDateTimeID(tx.returnAt)}
                  </span>
                </div>
                <div>
                  <span className="inline-block px-2 py-0.5 rounded bg-sunset-100 text-sunset-800 font-bold">
                    {formatDurationBadge(
                      tx.durationHours ?? 36,
                      tx.priceMultiplier ?? 1
                    )}
                  </span>
                </div>
                {tx.actualReturnAt && (
                  <div>
                    <span className="text-charcoal-400 block">
                      Dikembalikan
                    </span>
                    <span className="font-bold text-emerald-700">
                      {formatDateTimeID(tx.actualReturnAt)}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Tabel Rincian Barang */}
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-charcoal-400">
                Rincian Sewa
              </p>
              <div className="border border-charcoal-200 rounded-2xl overflow-hidden">
                <table className="w-full text-xs sm:text-sm">
                  <thead className="bg-charcoal-50 text-charcoal-500 text-[11px] uppercase">
                    <tr>
                      <th className="text-left py-2.5 px-3 font-bold">
                        Alat / Paket
                      </th>
                      <th className="text-center py-2.5 px-2 font-bold">Qty</th>
                      <th className="text-right py-2.5 px-3 font-bold">
                        Subtotal
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-charcoal-100">
                    {tx.bundles.map((b) => (
                      <tr key={b.id}>
                        <td className="py-2.5 px-3">
                          <p className="font-bold text-charcoal-900">
                            {b.bundleNameSnapshot}
                          </p>
                          <p className="text-[11px] text-charcoal-500">
                            Paket @ {formatRupiah(b.dailyPriceSnapshot)}/36j ×{" "}
                            {tx.priceMultiplier ?? 1}
                          </p>
                        </td>
                        <td className="py-2.5 px-2 text-center font-bold">
                          {b.qty}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-charcoal-900 whitespace-nowrap">
                          {formatRupiah(b.subtotal)}
                        </td>
                      </tr>
                    ))}
                    {standaloneItems.map((item) => {
                      const extra = [
                        item.subCategorySnapshot,
                        item.brandSnapshot,
                      ]
                        .filter(Boolean)
                        .join(" • ");
                      return (
                        <tr key={item.id}>
                          <td className="py-2.5 px-3">
                            <p className="font-bold text-charcoal-900">
                              {item.itemNameSnapshot}
                            </p>
                            <p className="text-[11px] text-charcoal-500">
                              {extra ? `${extra} • ` : ""}
                              {formatRupiah(item.dailyPriceSnapshot)}/36j ×{" "}
                              {tx.priceMultiplier ?? 1}
                            </p>
                          </td>
                          <td className="py-2.5 px-2 text-center font-bold">
                            {item.qty}
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold text-charcoal-900 whitespace-nowrap">
                            {formatRupiah(item.subtotal)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {(tx.status === "SELESAI" || tx.bundles.length > 0) && (
                <div className="pt-2 space-y-1">
                  <p className="text-[11px] font-bold text-charcoal-400 uppercase">
                    Checklist Fisik ({tx.items.length} item)
                  </p>
                  {tx.items.map((it) => (
                    <div
                      key={it.id}
                      className="flex items-center justify-between text-xs text-charcoal-600"
                    >
                      <span>
                        • {it.qty}x {it.itemNameSnapshot}
                        {it.brandSnapshot ? ` (${it.brandSnapshot})` : ""}
                      </span>
                      {tx.status === "SELESAI" && (
                        <span
                          className={`text-[11px] font-semibold ${
                            it.conditionStatus === "BAIK"
                              ? "text-emerald-700"
                              : "text-red-600"
                          }`}
                        >
                          {it.returnedQty}/{it.qty} (
                          {CONDITION_LABELS[it.conditionStatus]})
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Ringkasan Pembayaran */}
            <div className="space-y-1.5 text-xs sm:text-sm pt-2 border-t border-dashed border-charcoal-200">
              <div className="flex justify-between text-charcoal-600">
                <span>Subtotal Sewa</span>
                <span className="font-semibold">
                  {formatRupiah(tx.rentalSubtotal)}
                </span>
              </div>
              {tx.lateFee > 0 && (
                <div className="flex justify-between text-red-600">
                  <span>Denda Keterlambatan</span>
                  <span>+{formatRupiah(tx.lateFee)}</span>
                </div>
              )}
              {tx.damageFee > 0 && (
                <div className="flex justify-between text-red-600">
                  <span>Denda Kerusakan</span>
                  <span>+{formatRupiah(tx.damageFee)}</span>
                </div>
              )}
              {tx.cleaningFee > 0 && (
                <div className="flex justify-between text-sunset-700">
                  <span>Biaya Cuci Kotor</span>
                  <span>+{formatRupiah(tx.cleaningFee)}</span>
                </div>
              )}
              {tx.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Diskon</span>
                  <span>-{formatRupiah(tx.discountAmount)}</span>
                </div>
              )}

              <div className="flex justify-between text-base font-extrabold text-charcoal-900 pt-2 border-t border-charcoal-200">
                <span>Total Tagihan</span>
                <span>{formatRupiah(tx.totalAmount)}</span>
              </div>
              <div className="flex justify-between text-charcoal-600">
                <span>Sudah Dibayar</span>
                <span className="font-semibold">
                  {formatRupiah(tx.paidAmount)}
                </span>
              </div>
              <div className="flex justify-between items-center text-sm font-extrabold pt-2 px-3 py-2 rounded-xl bg-charcoal-50 border border-charcoal-200">
                <span>Sisa Tagihan</span>
                <span
                  className={
                    remaining === 0 ? "text-emerald-700" : "text-red-600"
                  }
                >
                  {remaining === 0 ? "LUNAS (Rp 0)" : formatRupiah(remaining)}
                </span>
              </div>
            </div>

            {(tx.notes || tx.returnNotes) && (
              <div className="rounded-xl bg-sunset-50 border border-sunset-200 p-3 text-xs text-charcoal-700 space-y-1">
                {tx.notes && (
                  <p>
                    <span className="font-bold">Catatan:</span> {tx.notes}
                  </p>
                )}
                {tx.returnNotes && (
                  <p>
                    <span className="font-bold">Catatan Kembali:</span>{" "}
                    {tx.returnNotes}
                  </p>
                )}
              </div>
            )}

            <div className="text-center pt-2 border-t border-dashed border-charcoal-200 text-[11px] text-charcoal-400 leading-relaxed">
              Terima kasih telah mempercayakan perlengkapan outdoor Anda pada{" "}
              <span className="font-bold text-charcoal-600">
                {STORE_INFO.name}
              </span>
              . Mohon cek kelengkapan alat saat pengambilan &amp; konfirmasi
              admin jika ada perpanjangan waktu sewa.
            </div>
          </div>
        </section>
      </div>

      {/* MODAL PROSES PENGEMBALIAN (CHECK-IN) & KALKULATOR DENDA */}
      {checkinOpen && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-2xl rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 max-h-[92vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b border-charcoal-100 pb-3">
              <div>
                <h2 className="text-lg font-extrabold text-charcoal-900">
                  Proses Pengembalian (Check-in)
                </h2>
                <p className="text-xs text-charcoal-500">
                  {tx.invoiceCode} • {tx.customer.name}
                </p>
              </div>
              <button
                onClick={() => setCheckinOpen(false)}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-charcoal-100 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={submitCheckin} className="space-y-4">
              <div className="rounded-2xl bg-charcoal-50 border border-charcoal-200 p-3.5 space-y-2">
                <label className="block text-xs font-bold text-charcoal-700">
                  Waktu Aktual Pengembalian
                </label>
                <input
                  type="datetime-local"
                  value={actualReturnAt}
                  onChange={(e) => handleActualReturnChange(e.target.value)}
                  className="w-full min-h-[46px] px-3 rounded-xl border border-charcoal-300 bg-white"
                />
                {overdueDiffHours > 2 ? (
                  <p className="text-xs font-bold text-red-600">
                    Terlambat sekitar {Math.round(overdueDiffHours)} jam dari
                    jadwal ({formatDateTimeID(tx.returnAt)}). Saran denda
                    tambahan 50% / 36 jam bisa disesuaikan di bawah jika diberi
                    toleransi.
                  </p>
                ) : (
                  <p className="text-xs text-emerald-700 font-semibold">
                    Dikembalikan tepat waktu / masih dalam batas toleransi.
                  </p>
                )}
              </div>

              <div className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-charcoal-500">
                  Checklist Kelengkapan &amp; Kondisi Alat
                </h3>
                {itemDrafts.map((draft, idx) => (
                  <div
                    key={draft.transactionItemId}
                    className="rounded-2xl border border-charcoal-200 p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const next = [...itemDrafts];
                          next[idx] = {
                            ...next[idx],
                            isCheckedIn: !next[idx].isCheckedIn,
                          };
                          setItemDrafts(next);
                        }}
                        className="flex items-center gap-2.5 text-left font-bold text-sm text-charcoal-900 min-h-[40px]"
                      >
                        {draft.isCheckedIn ? (
                          <CheckSquare className="w-5 h-5 text-sunset-600 shrink-0" />
                        ) : (
                          <Square className="w-5 h-5 text-charcoal-400 shrink-0" />
                        )}
                        <span>
                          {draft.qty}x {draft.itemName}
                        </span>
                      </button>

                      <div className="flex items-center gap-1.5 text-xs">
                        <span>Kembali:</span>
                        <input
                          type="number"
                          min={0}
                          max={draft.qty}
                          value={draft.returnedQty}
                          onChange={(e) => {
                            const next = [...itemDrafts];
                            next[idx] = {
                              ...next[idx],
                              returnedQty: Math.min(
                                draft.qty,
                                Math.max(0, Number(e.target.value))
                              ),
                            };
                            setItemDrafts(next);
                          }}
                          className="w-14 min-h-[38px] text-center rounded-lg border border-charcoal-300 font-bold"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <select
                        value={draft.conditionStatus}
                        onChange={(e) => {
                          const val = e.target.value as ReturnCondition;
                          const next = [...itemDrafts];
                          next[idx] = {
                            ...next[idx],
                            conditionStatus: val,
                            moveDamagedToMaintenance:
                              val === "RUSAK" || val === "KOTOR",
                          };
                          setItemDrafts(next);
                        }}
                        className="min-h-[42px] px-3 rounded-xl border border-charcoal-300 bg-white text-xs font-semibold"
                      >
                        {(Object.keys(CONDITION_LABELS) as ReturnCondition[]).map(
                          (c) => (
                            <option key={c} value={c}>
                              {CONDITION_LABELS[c]}
                            </option>
                          )
                        )}
                      </select>

                      <input
                        type="text"
                        value={draft.conditionNote}
                        onChange={(e) => {
                          const next = [...itemDrafts];
                          next[idx] = {
                            ...next[idx],
                            conditionNote: e.target.value,
                          };
                          setItemDrafts(next);
                        }}
                        placeholder="Catatan kondisi (misal: frame patah)"
                        className="min-h-[42px] px-3 rounded-xl border border-charcoal-200 text-xs"
                      />
                    </div>

                    {(draft.conditionStatus === "RUSAK" ||
                      draft.conditionStatus === "KOTOR") && (
                      <label className="flex items-center gap-2 text-xs text-sunset-900 bg-sunset-50 p-2 rounded-xl border border-sunset-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draft.moveDamagedToMaintenance}
                          onChange={(e) => {
                            const next = [...itemDrafts];
                            next[idx] = {
                              ...next[idx],
                              moveDamagedToMaintenance: e.target.checked,
                            };
                            setItemDrafts(next);
                          }}
                          className="w-4 h-4 accent-sunset-600"
                        />
                        <span>
                          Pindahkan {draft.damagedUnitsCount} unit ke stok
                          Maintenance/Cuci
                        </span>
                      </label>
                    )}
                  </div>
                ))}
              </div>

              <div className="rounded-2xl bg-charcoal-50 border border-charcoal-200 p-4 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-charcoal-600">
                  Kalkulator Denda &amp; Pelunasan Akhir
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-charcoal-600 mb-1">
                      Denda Telat (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={lateFee}
                      onChange={(e) => setLateFee(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-charcoal-300 bg-white font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-charcoal-600 mb-1">
                      Denda Kerusakan (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={damageFee}
                      onChange={(e) => setDamageFee(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-charcoal-300 bg-white font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-charcoal-600 mb-1">
                      Biaya Cuci Kotor (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={cleaningFee}
                      onChange={(e) => setCleaningFee(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-charcoal-300 bg-white font-bold"
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-charcoal-200 space-y-1 text-xs sm:text-sm">
                  <div className="flex justify-between">
                    <span className="text-charcoal-600">
                      Sisa Tagihan Sewa Awal
                    </span>
                    <span className="font-semibold">
                      {formatRupiah(
                        Math.max(0, tx.totalAmount - tx.paidAmount)
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-charcoal-600">
                      Total Denda Tambahan
                    </span>
                    <span className="font-semibold text-red-600">
                      +{formatRupiah(totalCheckinFines)}
                    </span>
                  </div>
                  <div className="flex justify-between text-base font-extrabold text-charcoal-900 pt-1">
                    <span>Kurang Bayar Akhir</span>
                    <span className="text-sunset-600">
                      {formatRupiah(checkinRemainingDue)}
                    </span>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-charcoal-600">
                      Nominal Pelunasan Diterima Sekarang (Rp)
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setAdditionalPaid(String(checkinRemainingDue))
                      }
                      className="text-xs font-bold text-sunset-600"
                    >
                      Isi Bayar Pas ({formatRupiah(checkinRemainingDue)})
                    </button>
                  </div>
                  <input
                    type="number"
                    min={0}
                    value={additionalPaid}
                    onChange={(e) => setAdditionalPaid(e.target.value)}
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-charcoal-300 bg-white font-extrabold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-charcoal-600 mb-1">
                    Catatan Pengembalian / Toleransi (Opsional)
                  </label>
                  <input
                    type="text"
                    value={returnNotes}
                    onChange={(e) => setReturnNotes(e.target.value)}
                    placeholder="Jaminan KTP sudah dikembalikan, bebas denda telat"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-charcoal-300 bg-white"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[52px] rounded-xl bg-charcoal-900 hover:bg-charcoal-800 text-white font-extrabold text-base shadow-md border-b-4 border-sunset-500"
              >
                {busy
                  ? "Menyimpan Pengembalian..."
                  : "Selesaikan Pengembalian Barang"}
              </button>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}

export default function TransaksiDetailPage() {
  return (
    <Suspense
      fallback={
        <AppShell title="Detail Transaksi">
          <div className="py-12 text-center text-sm text-charcoal-400">
            Memuat detail nota...
          </div>
        </AppShell>
      }
    >
      <TransaksiDetailContent />
    </Suspense>
  );
}
