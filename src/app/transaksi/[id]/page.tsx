"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import AppShell from "@/components/AppShell";
import {
  CONDITION_LABELS,
  formatDateTimeID,
  formatDateTimeWIB,
  formatDurationBadge,
  formatRupiah,
  formatStoreWhatsappDisplay,
  GUARANTEE_LABELS,
  normalizeWhatsapp,
  PAYMENT_STATUS_LABELS,
  STATUS_LABELS,
  STORE_INFO,
  toLocalDatetimeInputValue,
} from "@/lib/format";
import { buildWhatsAppReceiptUrl } from "@/lib/whatsapp";
import {
  generateReceiptPngBlob,
  generateReceiptPngFile,
  preloadReceiptLogo,
} from "@/lib/receipt-image";
import type {
  CustomerFlag,
  GuaranteeType,
  ItemPricingType,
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
  Copy,
  Download,
  ExternalLink,
  Loader2,
} from "lucide-react";

interface TxDetail {
  id: string;
  invoiceCode: string;
  renterName: string | null;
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
    pricingTypeSnapshot?: ItemPricingType | null;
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
  pricingTypeSnapshot: ItemPricingType;
  isSale: boolean;
  qty: number;
  returnedQty: number;
  isCheckedIn: boolean;
  conditionStatus: ReturnCondition;
  conditionNote: string;
  returnAction: "DIRTY" | "READY" | "DAMAGED";
  damagedUnitsCount: number;
}

function TransaksiDetailContent() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const txId = params.id;

  const [tx, setTx] = useState<TxDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [sharingImg, setSharingImg] = useState(false);
  const [shareHint, setShareHint] = useState("");
  const [waFallbackUrl, setWaFallbackUrl] = useState("");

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
    preloadReceiptLogo();
  }, [loadTx]);

  const computeSuggestedLateFee = useCallback(
    (transaction: TxDetail, actualDate: Date) => {
      const due = new Date(transaction.returnAt);
      const diffHours = (actualDate.getTime() - due.getTime()) / (1000 * 60 * 60);
      if (diffHours <= 2) return 0;

      // Hanya alat sewa berbasis durasi (36 jam) yang menjadi dasar denda telat
      const durationSubtotal =
        transaction.bundles.reduce((s, b) => s + b.subtotal, 0) +
        transaction.items
          .filter(
            (i) =>
              !i.transactionBundleId &&
              (i.pricingTypeSnapshot ?? "RENTAL_DURATION") === "RENTAL_DURATION"
          )
          .reduce((s, i) => s + i.subtotal, 0);

      if (durationSubtotal <= 0) return 0;
      const basePerPeriod =
        transaction.priceMultiplier > 0
          ? Math.round(durationSubtotal / transaction.priceMultiplier)
          : durationSubtotal;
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
        transaction.items.map((i) => {
          const pricingType = (i.pricingTypeSnapshot ??
            "RENTAL_DURATION") as ItemPricingType;
          const isSale = pricingType === "SALE";
          const defaultAction: "DIRTY" | "READY" | "DAMAGED" =
            isSale || pricingType === "RENTAL_FLAT" ? "READY" : "DIRTY";
          return {
            transactionItemId: i.id,
            itemName: `${i.itemNameSnapshot}${
              i.brandSnapshot ? ` (${i.brandSnapshot})` : ""
            }`,
            pricingTypeSnapshot: pricingType,
            isSale,
            qty: i.qty,
            returnedQty: isSale ? 0 : i.qty,
            isCheckedIn: true,
            conditionStatus: defaultAction === "DIRTY" ? "KOTOR" : "BAIK",
            conditionNote: isSale ? "Barang jual / habis pakai" : "",
            returnAction: defaultAction,
            damagedUnitsCount: 1,
          };
        })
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

  async function handleCopyReceiptAndOpenWa() {
    if (!tx) return;
    const cleanPhone = normalizeWhatsapp(tx.customer.whatsapp);
    const cleanWaUrl = `https://wa.me/${cleanPhone}`;
    setSharingImg(true);
    setShareHint("");
    setWaFallbackUrl("");

    try {
      const canClipboardWrite =
        typeof navigator !== "undefined" &&
        Boolean(navigator.clipboard?.write) &&
        typeof ClipboardItem !== "undefined";

      if (canClipboardWrite) {
        // Passing Promise<Blob> langsung agar tetap berada di dalam synchronous user gesture iOS Safari
        const blobPromise = generateReceiptPngBlob(tx);
        await navigator.clipboard.write([
          new ClipboardItem({ "image/png": blobPromise }),
        ]);

        const opened = window.open(cleanWaUrl, "_blank", "noopener,noreferrer");
        setWaFallbackUrl(cleanWaUrl);
        setShareHint(
          opened
            ? "Gambar nota disalin ke clipboard! Tinggal Tempel (Paste) di chat WhatsApp pelanggan."
            : "Gambar nota disalin ke clipboard! Klik tombol Buka WhatsApp di bawah lalu Tempel (Paste) gambarnya."
        );
      } else {
        // Fallback jika clipboard image tidak didukung browser
        const { file, blob } = await generateReceiptPngFile(tx);
        if (
          typeof navigator !== "undefined" &&
          navigator.share &&
          navigator.canShare &&
          navigator.canShare({ files: [file] })
        ) {
          await navigator.share({
            files: [file],
            title: `Nota ${tx.invoiceCode} — ${STORE_INFO.name}`,
          });
        } else {
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `Nota-${tx.invoiceCode}.png`;
          a.click();
          URL.revokeObjectURL(url);
          setWaFallbackUrl(cleanWaUrl);
          setShareHint(
            `Gambar Nota-${tx.invoiceCode}.png terunduh. Silakan buka WhatsApp dan kirim gambarnya.`
          );
        }
      }
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") {
        // Jika clipboard ditolak izinnya, fallback otomatis unduh gambar + siapkan link WA
        try {
          const { blob } = await generateReceiptPngFile(tx);
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `Nota-${tx.invoiceCode}.png`;
          a.click();
          URL.revokeObjectURL(url);
          setWaFallbackUrl(cleanWaUrl);
          setShareHint(
            "Browser membatasi salin gambar otomatis. Gambar nota telah diunduh — silakan buka WhatsApp dan lampirkan gambarnya."
          );
        } catch {
          setShareHint(
            "Gagal memproses gambar nota. Silakan gunakan tombol Unduh Gambar (.png)."
          );
        }
      }
    } finally {
      setSharingImg(false);
    }
  }

  async function handleDownloadReceiptImage() {
    if (!tx) return;
    setSharingImg(true);
    setShareHint("");
    try {
      const { blob } = await generateReceiptPngFile(tx);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Nota-${tx.invoiceCode}.png`;
      a.click();
      URL.revokeObjectURL(url);
      setShareHint(`Gambar Nota-${tx.invoiceCode}.png berhasil diunduh.`);
    } finally {
      setSharingImg(false);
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
          items: itemDrafts.map((d) => {
            if (d.isSale || d.returnedQty <= 0) {
              return {
                transactionItemId: d.transactionItemId,
                returnedQty: d.returnedQty,
                isCheckedIn: d.isCheckedIn,
                conditionStatus: d.conditionStatus,
                conditionNote: d.conditionNote || null,
                dirtyUnitsCount: 0,
                damagedUnitsCount: 0,
              };
            }
            const dmgCount =
              d.returnAction === "DAMAGED"
                ? Math.min(d.returnedQty, Math.max(1, d.damagedUnitsCount))
                : 0;
            const remainder = Math.max(0, d.returnedQty - dmgCount);
            const dirtyCount =
              d.returnAction === "DIRTY"
                ? d.returnedQty
                : d.returnAction === "DAMAGED" &&
                  d.pricingTypeSnapshot === "RENTAL_DURATION"
                ? remainder
                : 0;

            return {
              transactionItemId: d.transactionItemId,
              returnedQty: d.returnedQty,
              isCheckedIn: d.isCheckedIn,
              conditionStatus: d.conditionStatus,
              conditionNote: d.conditionNote || null,
              dirtyUnitsCount: dirtyCount,
              damagedUnitsCount: dmgCount,
            };
          }),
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

  const displayRenterName = tx?.renterName?.trim() || tx?.customer.name || "";
  const waUrl = useMemo(() => {
    if (!tx) return "#";
    return buildWhatsAppReceiptUrl({
      invoiceCode: tx.invoiceCode,
      customerName: displayRenterName,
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
        <div className="py-12 text-center text-sm text-slate-400">
          Memuat detail nota...
        </div>
      </AppShell>
    );
  }

  if (!tx) {
    return (
      <AppShell title="Detail Transaksi">
        <div className="py-12 text-center space-y-3">
          <p className="text-slate-500">Transaksi tidak ditemukan.</p>
          <Link
            href="/transaksi"
            className="inline-flex min-h-[44px] px-4 rounded-xl bg-slate-900 text-white font-semibold items-center"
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
  const totalItemTypes = tx.bundles.length + standaloneItems.length;
  const totalItemUnits =
    tx.bundles.reduce((sum, b) => sum + b.qty, 0) +
    standaloneItems.reduce((sum, i) => sum + i.qty, 0);

  const overdueDiffHours =
    tx.status === "SEDANG_DISEWA"
      ? (new Date(actualReturnAt).getTime() -
          new Date(tx.returnAt).getTime()) /
        (1000 * 60 * 60)
      : 0;

  return (
    <AppShell
      title={tx.invoiceCode}
      subtitle={`Penyewa: ${displayRenterName} (${tx.customer.whatsapp})${
        tx.renterName && tx.renterName !== tx.customer.name
          ? ` • Profil WA: ${tx.customer.name}`
          : ""
      }`}
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <Link
            href="/transaksi"
            className="min-h-[42px] px-3 rounded-xl bg-white border border-slate-200 text-slate-700 font-semibold text-xs flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Daftar Transaksi</span>
          </Link>

          {/* Status internal hanya tampil untuk kasir/admin di luar struk customer */}
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-slate-200/80 text-slate-700">
              {STATUS_LABELS[tx.status]}
            </span>
            <span
              className={`text-[11px] font-semibold px-2.5 py-1 rounded-full ${
                remaining === 0
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-amber-100 text-amber-800"
              }`}
            >
              {remaining === 0
                ? "Lunas"
                : PAYMENT_STATUS_LABELS[tx.paymentStatus]}
            </span>
          </div>
        </div>

        {/* Banner Overdue */}
        {isOverdue && (
          <div className="rounded-2xl bg-red-600 text-white p-4 flex items-center justify-between gap-3 shadow-sm">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <div>
                <p className="font-bold text-sm">
                  TERLAMBAT MENGEMBALIKAN ALAT
                </p>
                <p className="text-xs opacity-90">
                  Jadwal kembali: {formatDateTimeID(tx.returnAt)}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Tombol Kirim Gambar Nota & Teks WA + Aksi Operasional */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleCopyReceiptAndOpenWa}
            disabled={sharingImg}
            className="min-h-[48px] px-4 rounded-2xl bg-[#25D366] hover:bg-[#1fb858] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm disabled:opacity-60"
          >
            {sharingImg ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Copy className="w-4 h-4" />
            )}
            <span>Kirim Gambar Nota ke WA</span>
          </button>

          {tx.status === "BOOKING" && (
            <button
              onClick={() => updateStatus("SEDANG_DISEWA")}
              disabled={busy}
              className="min-h-[48px] px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm"
            >
              <CheckCircle2 className="w-4 h-4 text-amber-400" />
              <span>Serahkan Barang (Mulai Sewa)</span>
            </button>
          )}

          {tx.status === "SEDANG_DISEWA" && (
            <button
              onClick={() => openCheckinModal(tx)}
              disabled={busy}
              className="min-h-[48px] px-4 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm"
            >
              <PackageCheck className="w-4 h-4" />
              <span>Proses Pengembalian (Check-in)</span>
            </button>
          )}
        </div>

        {/* Tombol Sekunder */}
        <div className="flex flex-wrap gap-2">
          <a
            href={waUrl}
            target="_blank"
            rel="noreferrer"
            className="min-h-[42px] px-3.5 rounded-xl bg-white border border-slate-200 text-slate-700 font-semibold text-xs flex items-center gap-1.5"
          >
            <MessageCircle className="w-4 h-4 text-emerald-600" />
            <span>Kirim Teks WA</span>
          </a>

          <button
            type="button"
            onClick={handleDownloadReceiptImage}
            disabled={sharingImg}
            className="min-h-[42px] px-3.5 rounded-xl bg-white border border-slate-200 text-slate-700 font-semibold text-xs flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            <span>Unduh Gambar (.png)</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[42px] px-3.5 rounded-xl bg-white border border-slate-200 text-slate-700 font-semibold text-xs flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak / PDF</span>
          </button>

          {remaining > 0 && tx.status !== "DIBATALKAN" && (
            <button
              onClick={markLunas}
              disabled={busy}
              className="min-h-[42px] px-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold text-xs flex items-center gap-1.5"
            >
              <Wallet className="w-4 h-4" />
              <span>Lunasi ({formatRupiah(remaining)})</span>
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
              className="min-h-[42px] px-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 font-bold text-xs"
            >
              Batalkan Booking
            </button>
          )}
        </div>

        {shareHint && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-medium flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <span>{shareHint}</span>
            {waFallbackUrl && (
              <a
                href={waFallbackUrl}
                target="_blank"
                rel="noreferrer"
                className="min-h-[38px] px-3.5 rounded-lg bg-[#25D366] hover:bg-[#1fb858] text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Buka Chat WhatsApp</span>
              </a>
            )}
          </div>
        )}

        {/* TAMPILAN NOTA CLEAN UNTUK CUSTOMER (Tanpa Badge Status Sedang Disewa / DP) */}
        <section
          id="printable-receipt"
          className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_16px_rgba(15,23,42,0.05)] max-w-md mx-auto p-6 space-y-5"
        >
          {/* Header Tengah Clean dengan Logo Tanpa Background & Jarak Aman */}
          <div className="text-center space-y-1 pb-4 border-b border-slate-300">
            <div className="w-28 h-28 mx-auto mb-3.5 flex items-center justify-center">
              <img
                src="/logo.png"
                alt="TKTDW Adventure"
                className="w-full h-full object-contain"
              />
            </div>
            <h2 className="text-lg font-extrabold tracking-tight text-slate-900">
              {STORE_INFO.name}
            </h2>
            <p className="text-xs font-medium text-gray-600">{STORE_INFO.tagline}</p>
            <p className="text-[11px] text-gray-600 leading-relaxed max-w-xs mx-auto">
              {STORE_INFO.address}
            </p>
            <p className="text-[11px] font-bold text-slate-900 pt-0.5">
              WA: {formatStoreWhatsappDisplay(STORE_INFO.phone)}
            </p>
          </div>

          {/* Info Transaksi Ringkas & Rapi */}
          <div className="space-y-1.5 text-xs pb-4 border-b border-dashed border-slate-300">
            <div className="flex justify-between gap-2">
              <span className="text-gray-600">No. Nota</span>
              <span className="font-bold text-slate-900 font-mono">
                {tx.invoiceCode}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-gray-600">Tgl Cetak</span>
              <span className="font-medium text-slate-900 text-right">
                {formatDateTimeWIB(tx.createdAt)}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-gray-600">Penyewa</span>
              <span className="font-semibold text-slate-900 text-right">
                {displayRenterName} ({tx.customer.whatsapp})
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-gray-600">Jaminan</span>
              <span className="font-medium text-slate-800 text-right">
                {GUARANTEE_LABELS[tx.guaranteeType]}
                {tx.guaranteeNote ? ` (${tx.guaranteeNote})` : ""}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-gray-600">Ambil</span>
              <span className="font-medium text-slate-800">
                {formatDateTimeID(tx.pickupAt)}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-gray-600">Kembali</span>
              <span className="font-medium text-slate-800">
                {formatDateTimeID(tx.returnAt)}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-gray-600">Durasi Sewa</span>
              <span className="font-semibold text-slate-900">
                {formatDurationBadge(
                  tx.durationHours ?? 36,
                  tx.priceMultiplier ?? 1
                )}
              </span>
            </div>
            {tx.actualReturnAt && (
              <div className="flex justify-between gap-2">
                <span className="text-gray-600">Dikembalikan</span>
                <span className="font-semibold text-emerald-700">
                  {formatDateTimeID(tx.actualReturnAt)}
                </span>
              </div>
            )}
          </div>

          {/* Tabel Item Bersih */}
          <div className="space-y-2.5 pb-4 border-b border-dashed border-slate-300">
            <div className="grid grid-cols-12 text-[10px] font-bold uppercase tracking-wider text-gray-600">
              <span className="col-span-7">Item / Paket</span>
              <span className="col-span-2 text-center">Qty</span>
              <span className="col-span-3 text-right">Subtotal</span>
            </div>

            <div className="space-y-2.5">
              {tx.bundles.map((b) => (
                <div
                  key={b.id}
                  className="grid grid-cols-12 items-start text-xs gap-1"
                >
                  <div className="col-span-7">
                    <p className="font-semibold text-slate-900">
                      {b.bundleNameSnapshot}
                    </p>
                    <p className="text-[11px] text-gray-600">
                      {formatRupiah(b.dailyPriceSnapshot)}/36j ×{" "}
                      {tx.priceMultiplier ?? 1}
                    </p>
                  </div>
                  <span className="col-span-2 text-center font-medium text-slate-700">
                    {b.qty}
                  </span>
                  <span className="col-span-3 text-right font-semibold text-slate-900">
                    {formatRupiah(b.subtotal)}
                  </span>
                </div>
              ))}

              {standaloneItems.map((item) => {
                const extra = [item.subCategorySnapshot, item.brandSnapshot]
                  .filter(Boolean)
                  .join(" • ");
                return (
                  <div
                    key={item.id}
                    className="grid grid-cols-12 items-start text-xs gap-1"
                  >
                    <div className="col-span-7">
                      <p className="font-semibold text-slate-900">
                        {item.itemNameSnapshot}
                      </p>
                      <p className="text-[11px] text-gray-600">
                        {extra ? `${extra} • ` : ""}
                        {item.pricingTypeSnapshot === "SALE"
                          ? `${formatRupiah(item.dailyPriceSnapshot)}/pcs (beli)`
                          : item.pricingTypeSnapshot === "RENTAL_FLAT"
                          ? `${formatRupiah(item.dailyPriceSnapshot)}/flat`
                          : `${formatRupiah(item.dailyPriceSnapshot)}/36j × ${
                              tx.priceMultiplier ?? 1
                            }`}
                      </p>
                    </div>
                    <span className="col-span-2 text-center font-medium text-slate-700">
                      {item.qty}
                    </span>
                    <span className="col-span-3 text-right font-semibold text-slate-900">
                      {formatRupiah(item.subtotal)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Ringkasan Biaya Clean */}
          <div className="space-y-1.5 text-xs pb-4 border-b border-slate-300">
            <div className="flex justify-between font-semibold text-slate-800">
              <span>Total Alat</span>
              <span>
                {totalItemTypes} item ({totalItemUnits} unit)
              </span>
            </div>
            <div className="flex justify-between text-gray-600">
              <span>Subtotal Sewa</span>
              <span>{formatRupiah(tx.rentalSubtotal)}</span>
            </div>
            {tx.lateFee > 0 && (
              <div className="flex justify-between text-red-700 font-medium">
                <span>Denda Keterlambatan</span>
                <span>+{formatRupiah(tx.lateFee)}</span>
              </div>
            )}
            {tx.damageFee > 0 && (
              <div className="flex justify-between text-red-700 font-medium">
                <span>Denda Kerusakan</span>
                <span>+{formatRupiah(tx.damageFee)}</span>
              </div>
            )}
            {tx.cleaningFee > 0 && (
              <div className="flex justify-between text-amber-800 font-medium">
                <span>Biaya Cuci Kotor</span>
                <span>+{formatRupiah(tx.cleaningFee)}</span>
              </div>
            )}
            {tx.discountAmount > 0 && (
              <div className="flex justify-between text-emerald-700 font-medium">
                <span>Diskon</span>
                <span>-{formatRupiah(tx.discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between text-sm font-extrabold text-slate-900 pt-1.5">
              <span>Total Tagihan</span>
              <span>{formatRupiah(tx.totalAmount)}</span>
            </div>
            <div className="flex justify-between text-gray-600">
              <span>Sudah Dibayar</span>
              <span>{formatRupiah(tx.paidAmount)}</span>
            </div>
            {remaining > 0 && (
              <div className="flex justify-between font-bold text-red-700 pt-0.5">
                <span>Sisa Pembayaran</span>
                <span>{formatRupiah(remaining)}</span>
              </div>
            )}
          </div>

          {/* Status Akhir Tegas dengan Border agar tetap jelas saat cetak hitam-putih */}
          <div className="text-center space-y-2.5">
            <div
              className={`inline-block px-5 py-2 rounded-lg border-2 text-sm font-bold tracking-wide ${
                remaining === 0
                  ? "border-emerald-700 bg-emerald-50 text-emerald-800"
                  : "border-amber-700 bg-amber-50 text-amber-900"
              }`}
            >
              {remaining === 0
                ? "LUNAS"
                : `BELUM LUNAS • SISA ${formatRupiah(remaining)}`}
            </div>

            {(tx.notes || tx.returnNotes) && (
              <div className="text-[11px] text-gray-700 bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-left space-y-0.5">
                {tx.notes && <p>Catatan: {tx.notes}</p>}
                {tx.returnNotes && <p>Kembali: {tx.returnNotes}</p>}
              </div>
            )}

            <p className="text-[11px] text-gray-600 leading-relaxed pt-1">
              Terima kasih telah menyewa di {STORE_INFO.name}. Mohon jaga
              kelengkapan alat &amp; konfirmasi admin jika memperpanjang waktu
              sewa.
            </p>
          </div>
        </section>
      </div>

      {/* MODAL PROSES PENGEMBALIAN (CHECK-IN) & KALKULATOR DENDA */}
      {checkinOpen && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-2xl rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 max-h-[92vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  Proses Pengembalian (Check-in)
                </h2>
                <p className="text-xs text-slate-500">
                  {tx.invoiceCode} • {tx.customer.name}
                </p>
              </div>
              <button
                onClick={() => setCheckinOpen(false)}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-100 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={submitCheckin} className="space-y-4">
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-2">
                <label className="block text-xs font-bold text-slate-700">
                  Waktu Aktual Pengembalian
                </label>
                <input
                  type="datetime-local"
                  value={actualReturnAt}
                  onChange={(e) => handleActualReturnChange(e.target.value)}
                  className="w-full min-h-[46px] px-3 rounded-xl border border-slate-300 bg-white"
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
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Checklist &amp; Status Alat Kembali
                  </h3>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setItemDrafts((prev) =>
                          prev.map((d) =>
                            d.isSale
                              ? d
                              : {
                                  ...d,
                                  returnAction: "DIRTY",
                                  conditionStatus: "KOTOR",
                                }
                          )
                        )
                      }
                      className="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-bold"
                    >
                      Semua Belum Cuci
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setItemDrafts((prev) =>
                          prev.map((d) =>
                            d.isSale
                              ? d
                              : {
                                  ...d,
                                  returnAction: "READY",
                                  conditionStatus: "BAIK",
                                }
                          )
                        )
                      }
                      className="px-2.5 py-1 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-900 text-[11px] font-bold"
                    >
                      Semua Langsung Ready
                    </button>
                  </div>
                </div>
                {itemDrafts.map((draft, idx) =>
                  draft.isSale ? (
                    <div
                      key={draft.transactionItemId}
                      className="rounded-2xl border border-emerald-200 bg-emerald-50/50 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="font-bold text-slate-900">
                        {draft.qty}x {draft.itemName}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold shrink-0">
                        Barang Jual (Tidak Kembali)
                      </span>
                    </div>
                  ) : (
                    <div
                      key={draft.transactionItemId}
                      className="rounded-2xl border border-slate-200 p-3.5 space-y-2.5"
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
                          className="flex items-center gap-2.5 text-left font-bold text-sm text-slate-900 min-h-[40px]"
                        >
                          {draft.isCheckedIn ? (
                            <CheckSquare className="w-5 h-5 text-amber-600 shrink-0" />
                          ) : (
                            <Square className="w-5 h-5 text-slate-400 shrink-0" />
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
                            className="w-14 min-h-[38px] text-center rounded-lg border border-slate-300 font-bold"
                          />
                        </div>
                      </div>

                      {/* Pilih Status Tujuan Stok Setelah Kembali */}
                      <div className="grid grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...itemDrafts];
                            next[idx] = {
                              ...next[idx],
                              returnAction: "DIRTY",
                              conditionStatus: "KOTOR",
                            };
                            setItemDrafts(next);
                          }}
                          className={`min-h-[38px] px-2 rounded-xl text-[11px] font-bold border transition ${
                            draft.returnAction === "DIRTY"
                              ? "bg-amber-500 text-white border-amber-500"
                              : "bg-amber-50 text-amber-900 border-amber-200"
                          }`}
                        >
                          Belum Dicuci
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...itemDrafts];
                            next[idx] = {
                              ...next[idx],
                              returnAction: "READY",
                              conditionStatus: "BAIK",
                            };
                            setItemDrafts(next);
                          }}
                          className={`min-h-[38px] px-2 rounded-xl text-[11px] font-bold border transition ${
                            draft.returnAction === "READY"
                              ? "bg-emerald-600 text-white border-emerald-600"
                              : "bg-emerald-50 text-emerald-800 border-emerald-200"
                          }`}
                        >
                          Langsung Ready
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...itemDrafts];
                            next[idx] = {
                              ...next[idx],
                              returnAction: "DAMAGED",
                              conditionStatus: "RUSAK",
                            };
                            setItemDrafts(next);
                          }}
                          className={`min-h-[38px] px-2 rounded-xl text-[11px] font-bold border transition ${
                            draft.returnAction === "DAMAGED"
                              ? "bg-red-600 text-white border-red-600"
                              : "bg-red-50 text-red-700 border-red-200"
                          }`}
                        >
                          Ada yg Rusak
                        </button>
                      </div>

                      {draft.returnAction === "DAMAGED" && (
                        <div className="flex items-center justify-between gap-2 bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-xs text-red-900">
                          <span className="font-semibold">
                            Jumlah unit rusak (sisanya otomatis{" "}
                            {draft.pricingTypeSnapshot === "RENTAL_FLAT"
                              ? "Ready"
                              : "Belum Dicuci"}
                            ):
                          </span>
                          <input
                            type="number"
                            min={1}
                            max={Math.max(1, draft.returnedQty)}
                            value={draft.damagedUnitsCount}
                            onChange={(e) => {
                              const next = [...itemDrafts];
                              next[idx] = {
                                ...next[idx],
                                damagedUnitsCount: Math.min(
                                  Math.max(1, draft.returnedQty),
                                  Math.max(1, Number(e.target.value))
                                ),
                              };
                              setItemDrafts(next);
                            }}
                            className="w-14 min-h-[36px] text-center rounded-lg border border-red-300 bg-white font-bold"
                          />
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <select
                          value={draft.conditionStatus}
                          onChange={(e) => {
                            const val = e.target.value as ReturnCondition;
                            const next = [...itemDrafts];
                            next[idx] = {
                              ...next[idx],
                              conditionStatus: val,
                              returnAction:
                                val === "RUSAK"
                                  ? "DAMAGED"
                                  : val === "KOTOR"
                                  ? "DIRTY"
                                  : next[idx].returnAction,
                            };
                            setItemDrafts(next);
                          }}
                          className="min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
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
                          className="min-h-[42px] px-3 rounded-xl border border-slate-200 text-xs"
                        />
                      </div>
                    </div>
                  )
                )}
              </div>

              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Kalkulator Denda &amp; Pelunasan Akhir
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Denda Telat (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={lateFee}
                      onChange={(e) => setLateFee(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Denda Kerusakan (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={damageFee}
                      onChange={(e) => setDamageFee(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Biaya Cuci Kotor (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={cleaningFee}
                      onChange={(e) => setCleaningFee(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white font-bold"
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200 space-y-1 text-xs sm:text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-600">
                      Sisa Tagihan Sewa Awal
                    </span>
                    <span className="font-semibold">
                      {formatRupiah(
                        Math.max(0, tx.totalAmount - tx.paidAmount)
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">
                      Total Denda Tambahan
                    </span>
                    <span className="font-semibold text-red-600">
                      +{formatRupiah(totalCheckinFines)}
                    </span>
                  </div>
                  <div className="flex justify-between text-base font-extrabold text-slate-900 pt-1">
                    <span>Kurang Bayar Akhir</span>
                    <span className="text-amber-600">
                      {formatRupiah(checkinRemainingDue)}
                    </span>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-slate-600">
                      Nominal Pelunasan Diterima Sekarang (Rp)
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setAdditionalPaid(String(checkinRemainingDue))
                      }
                      className="text-xs font-bold text-amber-600"
                    >
                      Isi Bayar Pas ({formatRupiah(checkinRemainingDue)})
                    </button>
                  </div>
                  <input
                    type="number"
                    min={0}
                    value={additionalPaid}
                    onChange={(e) => setAdditionalPaid(e.target.value)}
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 bg-white font-extrabold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Catatan Pengembalian / Toleransi (Opsional)
                  </label>
                  <input
                    type="text"
                    value={returnNotes}
                    onChange={(e) => setReturnNotes(e.target.value)}
                    placeholder="Jaminan KTP sudah dikembalikan, bebas denda telat"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-white"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[52px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-base shadow-sm"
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
          <div className="py-12 text-center text-sm text-slate-400">
            Memuat detail nota...
          </div>
        </AppShell>
      }
    >
      <TransaksiDetailContent />
    </Suspense>
  );
}
