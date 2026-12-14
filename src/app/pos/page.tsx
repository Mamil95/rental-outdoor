"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import AppShell from "@/components/AppShell";
import {
  formatRupiah,
  GUARANTEE_LABELS,
  normalizeWhatsapp,
  toLocalDatetimeInputValue,
} from "@/lib/format";
import type {
  CustomerFlag,
  GuaranteeType,
  ItemPricingType,
  PaymentStatus,
  TransactionStatus,
} from "@prisma/client";
import {
  AlertOctagon,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Layers,
  Loader2,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Tag,
  Tent,
  UserCheck,
} from "lucide-react";

interface AvailItem {
  id: string;
  name: string;
  sku: string | null;
  categoryId: string;
  categoryName: string;
  subCategory: string | null;
  brand: string | null;
  pricingType?: ItemPricingType;
  dailyPrice: number;
  totalStock: number;
  dirtyStock: number;
  damagedStock: number;
  dirtyBlocked?: boolean;
  availableStock: number;
}

interface AvailBundle {
  id: string;
  name: string;
  description: string | null;
  dailyPrice: number;
  availableQty: number;
  components: Array<{
    itemId: string;
    itemName: string;
    qtyPerBundle: number;
    itemAvailableStock: number;
  }>;
}

interface CustomerLookup {
  id: string;
  name: string;
  whatsapp: string;
  flag: CustomerFlag;
  notes: string | null;
  _count?: { transactions: number };
}

const GUARANTEE_OPTIONS: GuaranteeType[] = [
  "KTP",
  "SIM",
  "KARTU_PELAJAR",
  "KTM",
  "DEPOSIT_UANG",
];

export default function PosPage() {
  const router = useRouter();

  // Default jadwal: sekarang -> +36 jam (1,5 hari = 100% tarif)
  const [pickupAt, setPickupAt] = useState<string>(() => {
    const d = new Date();
    d.setMinutes(0, 0, 0);
    return toLocalDatetimeInputValue(d);
  });
  const [returnAt, setReturnAt] = useState<string>(() => {
    const d = new Date();
    d.setMinutes(0, 0, 0);
    d.setTime(d.getTime() + 36 * 60 * 60 * 1000);
    return toLocalDatetimeInputValue(d);
  });

  const [durationHours, setDurationHours] = useState<number>(36);
  const [periods, setPeriods] = useState<number>(1);
  const [priceMultiplier, setPriceMultiplier] = useState<number>(1);

  const [availItems, setAvailItems] = useState<AvailItem[]>([]);
  const [availBundles, setAvailBundles] = useState<AvailBundle[]>([]);
  const [checkingStock, setCheckingStock] = useState(false);
  const [stockError, setStockError] = useState("");
  const [showUnavailable, setShowUnavailable] = useState(false);

  // Katalog tabs, kategori dinamis, sub-kategori & search
  const [catalogTab, setCatalogTab] = useState<"items" | "bundles">("items");
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("ALL");
  const [subCatFilter, setSubCatFilter] = useState("ALL");

  // Keranjang sewa
  const [itemCart, setItemCart] = useState<Record<string, number>>({});
  const [bundleCart, setBundleCart] = useState<Record<string, number>>({});

  // Data penyewa & pembayaran
  const [whatsapp, setWhatsapp] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [matchedCustomer, setMatchedCustomer] = useState<CustomerLookup | null>(
    null
  );
  const [lastLookupWa, setLastLookupWa] = useState("");
  const [lookingUpCustomer, setLookingUpCustomer] = useState(false);
  const [guaranteeType, setGuaranteeType] = useState<GuaranteeType>("KTP");
  const [guaranteeNote, setGuaranteeNote] = useState("");
  const [initialStatus, setInitialStatus] =
    useState<TransactionStatus>("SEDANG_DISEWA");
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>("DP");
  const [dpAmount, setDpAmount] = useState<string>("50000");
  const [discountAmount, setDiscountAmount] = useState<string>("0");
  const [notes, setNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  const fetchAvailability = useCallback(async (startStr: string, endStr: string) => {
    if (!startStr || !endStr) return;
    const p = new Date(startStr);
    const r = new Date(endStr);
    if (r <= p) {
      setStockError("Tanggal & jam kembali harus setelah waktu ambil.");
      setAvailItems([]);
      setAvailBundles([]);
      return;
    }

    setStockError("");
    setCheckingStock(true);
    try {
      const res = await fetch(
        `/api/availability?pickupAt=${encodeURIComponent(
          p.toISOString()
        )}&returnAt=${encodeURIComponent(r.toISOString())}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (!res.ok) {
        setStockError(data.error || "Gagal memeriksa ketersediaan stok.");
        return;
      }
      setDurationHours(data.durationHours);
      setPeriods(data.periods);
      setPriceMultiplier(data.priceMultiplier);
      setAvailItems(data.items ?? []);
      setAvailBundles(data.bundles ?? []);
      setItemCart({});
      setBundleCart({});
    } finally {
      setCheckingStock(false);
    }
  }, []);

  useEffect(() => {
    fetchAvailability(pickupAt, returnAt);
  }, [pickupAt, returnAt, fetchAvailability]);

  // Preset durasi kelipatan 36 jam (1,5 hari)
  function applyPresetHours(hours: number) {
    const start = new Date(pickupAt);
    if (Number.isNaN(start.getTime())) return;
    const end = new Date(start.getTime() + hours * 60 * 60 * 1000);
    setReturnAt(toLocalDatetimeInputValue(end));
  }

  function adjustPeriods(delta: number) {
    const nextPeriods = Math.max(1, periods + delta);
    setPeriods(nextPeriods);
    setPriceMultiplier(1 + (nextPeriods - 1) * 0.5);
  }

  const lookupCustomerByWa = useCallback(
    async (rawWa: string, force = false) => {
      const normalized = normalizeWhatsapp(rawWa);
      if (normalized.length < 9) {
        setMatchedCustomer(null);
        setLastLookupWa("");
        return;
      }
      if (!force && normalized === lastLookupWa) return;

      setLookingUpCustomer(true);
      try {
        const res = await fetch(
          `/api/customers?lookup=${encodeURIComponent(normalized)}`,
          { cache: "no-store" }
        );
        if (res.ok) {
          const data = await res.json();
          setLastLookupWa(normalized);
          if (data.customer) {
            setMatchedCustomer(data.customer);
            setCustomerName((prev) =>
              !prev.trim() || normalized !== lastLookupWa
                ? data.customer.name
                : prev
            );
          } else {
            setMatchedCustomer(null);
          }
        }
      } finally {
        setLookingUpCustomer(false);
      }
    },
    [lastLookupWa]
  );

  // Auto lookup pelanggan saat nomor WhatsApp diketik (debounce)
  useEffect(() => {
    const normalized = normalizeWhatsapp(whatsapp);
    if (normalized.length < 9) {
      setMatchedCustomer(null);
      setLastLookupWa("");
      return;
    }
    const timer = setTimeout(() => {
      lookupCustomerByWa(whatsapp);
    }, 350);

    return () => clearTimeout(timer);
  }, [whatsapp, lookupCustomerByWa]);

  // Daftar kategori unik dari item yang tersedia
  const categoryOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of availItems) {
      map.set(item.categoryId, item.categoryName);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [availItems]);

  // Sub-kategori unik sesuai kategori aktif
  const subCategoryOptions = useMemo(() => {
    const subs = new Set<string>();
    for (const item of availItems) {
      if (catFilter !== "ALL" && item.categoryId !== catFilter) continue;
      if (item.subCategory) subs.add(item.subCategory);
    }
    return Array.from(subs).sort();
  }, [availItems, catFilter]);

  // Pemakaian stok fisik di keranjang saat ini
  const usedInCartByItemId = useMemo(() => {
    const map: Record<string, number> = {};
    for (const [itemId, qty] of Object.entries(itemCart)) {
      if (qty > 0) map[itemId] = (map[itemId] ?? 0) + qty;
    }
    for (const [bundleId, bQty] of Object.entries(bundleCart)) {
      if (bQty <= 0) continue;
      const bundle = availBundles.find((b) => b.id === bundleId);
      if (!bundle) continue;
      for (const comp of bundle.components) {
        map[comp.itemId] = (map[comp.itemId] ?? 0) + comp.qtyPerBundle * bQty;
      }
    }
    return map;
  }, [itemCart, bundleCart, availBundles]);

  function getRemainingItemStock(item: AvailItem): number {
    const used = usedInCartByItemId[item.id] ?? 0;
    return Math.max(0, item.availableStock - used);
  }

  function getRemainingBundleQty(bundle: AvailBundle): number {
    if (bundle.components.length === 0) return 0;
    let maxMore = Infinity;
    for (const comp of bundle.components) {
      const itemObj = availItems.find((i) => i.id === comp.itemId);
      const baseAvail = itemObj ? itemObj.availableStock : 0;
      const used = usedInCartByItemId[comp.itemId] ?? 0;
      const remaining = Math.max(0, baseAvail - used);
      const possible = Math.floor(remaining / comp.qtyPerBundle);
      if (possible < maxMore) maxMore = possible;
    }
    return Number.isFinite(maxMore) ? maxMore : 0;
  }

  function updateItemQty(item: AvailItem, delta: number) {
    const current = itemCart[item.id] ?? 0;
    if (delta > 0 && getRemainingItemStock(item) < delta) return;
    const next = Math.max(0, current + delta);
    setItemCart((prev) => {
      const copy = { ...prev };
      if (next === 0) delete copy[item.id];
      else copy[item.id] = next;
      return copy;
    });
  }

  function updateBundleQty(bundle: AvailBundle, delta: number) {
    const current = bundleCart[bundle.id] ?? 0;
    if (delta > 0 && getRemainingBundleQty(bundle) < delta) return;
    const next = Math.max(0, current + delta);
    setBundleCart((prev) => {
      const copy = { ...prev };
      if (next === 0) delete copy[bundle.id];
      else copy[bundle.id] = next;
      return copy;
    });
  }

  // Kalkulasi total tagihan (Item RENTAL_DURATION dikali priceMultiplier; RENTAL_FLAT & SALE tetap x1)
  const rentalSubtotal = useMemo(() => {
    let sum = 0;
    for (const [itemId, qty] of Object.entries(itemCart)) {
      const item = availItems.find((i) => i.id === itemId);
      if (item) {
        const mult =
          item.pricingType === "RENTAL_FLAT" || item.pricingType === "SALE"
            ? 1
            : priceMultiplier;
        sum += Math.round(item.dailyPrice * qty * mult);
      }
    }
    for (const [bundleId, qty] of Object.entries(bundleCart)) {
      const bundle = availBundles.find((b) => b.id === bundleId);
      if (bundle) sum += Math.round(bundle.dailyPrice * qty * priceMultiplier);
    }
    return sum;
  }, [itemCart, bundleCart, availItems, availBundles, priceMultiplier]);

  const parsedDiscount = Math.max(0, Math.round(Number(discountAmount || 0)));
  const grandTotal = Math.max(0, rentalSubtotal - parsedDiscount);
  const parsedDp =
    paymentStatus === "LUNAS"
      ? grandTotal
      : Math.min(grandTotal, Math.max(0, Math.round(Number(dpAmount || 0))));
  const remainingPayment = Math.max(0, grandTotal - parsedDp);

  const totalCartUnits =
    Object.values(itemCart).reduce((a, b) => a + b, 0) +
    Object.values(bundleCart).reduce((a, b) => a + b, 0);

  const filteredItems = availItems.filter((item) => {
    const inCart = (itemCart[item.id] ?? 0) > 0;
    if (!showUnavailable && item.availableStock <= 0 && !inCart) return false;
    if (catFilter !== "ALL" && item.categoryId !== catFilter) return false;
    if (subCatFilter !== "ALL" && item.subCategory !== subCatFilter) return false;
    const q = search.trim().toLowerCase();
    if (
      q &&
      !item.name.toLowerCase().includes(q) &&
      !(item.brand && item.brand.toLowerCase().includes(q)) &&
      !(item.subCategory && item.subCategory.toLowerCase().includes(q)) &&
      !(item.sku && item.sku.toLowerCase().includes(q))
    ) {
      return false;
    }
    return true;
  });

  const filteredBundles = availBundles.filter((b) => {
    const inCart = (bundleCart[b.id] ?? 0) > 0;
    if (!showUnavailable && b.availableQty <= 0 && !inCart) return false;
    const q = search.trim().toLowerCase();
    if (q && !b.name.toLowerCase().includes(q)) return false;
    return true;
  });

  async function handleSubmitTransaction(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError("");

    if (totalCartUnits === 0) {
      setSubmitError("Pilih minimal 1 alat atau paket bundling terlebih dahulu.");
      return;
    }
    if (!customerName.trim() || normalizeWhatsapp(whatsapp).length < 9) {
      setSubmitError("Nama lengkap dan nomor WhatsApp valid wajib diisi.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pickupAt: new Date(pickupAt).toISOString(),
          returnAt: new Date(returnAt).toISOString(),
          periods,
          priceMultiplier,
          customerName: customerName.trim(),
          customerWhatsapp: whatsapp,
          guaranteeType,
          guaranteeNote: guaranteeNote.trim() || null,
          status: initialStatus,
          paymentStatus,
          dpAmount: parsedDp,
          discountAmount: parsedDiscount,
          notes: notes.trim() || null,
          items: Object.entries(itemCart).map(([itemId, qty]) => ({
            itemId,
            qty,
          })),
          bundles: Object.entries(bundleCart).map(([bundleId, qty]) => ({
            bundleId,
            qty,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.error || "Gagal menyimpan transaksi.");
        return;
      }
      router.push(`/transaksi/${data.transaction.id}`);
    } catch {
      setSubmitError("Terjadi kesalahan jaringan saat menyimpan transaksi.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell
      title="Kasir / Transaksi Baru"
      subtitle="Hitungan per 36 jam (1,5 hari) • +50% periode berikutnya"
      hideFab
    >
      <form onSubmit={handleSubmitTransaction} className="space-y-5 pb-16">
        {/* STEP 1: TANGGAL & HITUNGAN 36 JAM */}
        <section className="bg-white rounded-2xl border border-charcoal-200 p-4 shadow-sm space-y-3.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h2 className="font-bold text-charcoal-900 flex items-center gap-2 text-base">
              <Calendar className="w-5 h-5 text-sunset-600" />
              <span>1. Jadwal Ambil &amp; Kembali</span>
            </h2>
            <span className="px-3 py-1 rounded-full bg-sunset-100 text-sunset-800 text-xs font-extrabold">
              {durationHours} Jam • {Math.round(priceMultiplier * 100)}% Tarif
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-charcoal-600 mb-1">
                Tanggal &amp; Jam Ambil
              </label>
              <input
                type="datetime-local"
                required
                value={pickupAt}
                onChange={(e) => setPickupAt(e.target.value)}
                className="w-full min-h-[48px] px-3 rounded-xl border border-charcoal-300 bg-charcoal-50/50 focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-charcoal-600 mb-1">
                Tanggal &amp; Jam Kembali
              </label>
              <input
                type="datetime-local"
                required
                value={returnAt}
                onChange={(e) => setReturnAt(e.target.value)}
                className="w-full min-h-[48px] px-3 rounded-xl border border-charcoal-300 bg-charcoal-50/50 focus:bg-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-charcoal-500 font-medium">
              Paket Durasi:
            </span>
            {[
              { hours: 36, label: "36 Jam (100%)" },
              { hours: 72, label: "72 Jam (150%)" },
              { hours: 108, label: "108 Jam (200%)" },
              { hours: 144, label: "144 Jam (250%)" },
            ].map((p) => (
              <button
                key={p.hours}
                type="button"
                onClick={() => applyPresetHours(p.hours)}
                className="min-h-[38px] px-3 rounded-xl bg-charcoal-100 hover:bg-sunset-100 hover:text-sunset-800 text-xs font-semibold text-charcoal-700"
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Kontrol Fleksibel Toleransi Periode */}
          <div className="rounded-xl bg-charcoal-50 border border-charcoal-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="text-xs text-charcoal-600">
              <p className="font-bold text-charcoal-800">
                Pengali Tarif (Fleksibel / Toleransi): {periods} Periode ={" "}
                {Math.round(priceMultiplier * 100)}%
              </p>
              <p className="text-[11px] text-charcoal-500">
                1 periode (36 jam) bayar 100%, tiap 36 jam berikutnya +50%. Bisa
                disesuaikan jika ada toleransi jam.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => adjustPeriods(-1)}
                disabled={periods <= 1}
                className="min-h-[40px] min-w-[40px] rounded-xl bg-white border border-charcoal-300 disabled:opacity-40 flex items-center justify-center"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="min-w-[60px] text-center font-extrabold text-sm text-sunset-700">
                {Math.round(priceMultiplier * 100)}%
              </span>
              <button
                type="button"
                onClick={() => adjustPeriods(1)}
                className="min-h-[40px] min-w-[40px] rounded-xl bg-white border border-charcoal-300 flex items-center justify-center"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {stockError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
              {stockError}
            </div>
          )}
        </section>

        {/* STEP 2: PILIH ALAT & PAKET BUNDLING TERSEDIA */}
        <section className="bg-white rounded-2xl border border-charcoal-200 p-4 shadow-sm space-y-3.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h2 className="font-bold text-charcoal-900 flex items-center gap-2 text-base">
              <ShoppingBag className="w-5 h-5 text-sunset-600" />
              <span>2. Pilih Alat &amp; Paket Tersedia</span>
            </h2>
            <label className="flex items-center gap-2 text-xs text-charcoal-600 cursor-pointer">
              <input
                type="checkbox"
                checked={showUnavailable}
                onChange={(e) => setShowUnavailable(e.target.checked)}
                className="w-4 h-4 accent-sunset-500"
              />
              <span>Tampilkan stok habis</span>
            </label>
          </div>

          <div className="grid grid-cols-2 bg-charcoal-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setCatalogTab("items")}
              className={`min-h-[44px] rounded-lg text-sm font-semibold flex items-center justify-center gap-1.5 ${
                catalogTab === "items"
                  ? "bg-white text-charcoal-900 shadow-sm"
                  : "text-charcoal-600"
              }`}
            >
              <Tent className="w-4 h-4" />
              <span>Alat Satuan ({filteredItems.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setCatalogTab("bundles")}
              className={`min-h-[44px] rounded-lg text-sm font-semibold flex items-center justify-center gap-1.5 ${
                catalogTab === "bundles"
                  ? "bg-white text-charcoal-900 shadow-sm"
                  : "text-charcoal-600"
              }`}
            >
              <Layers className="w-4 h-4" />
              <span>Paket Hemat ({filteredBundles.length})</span>
            </button>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-charcoal-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari alat, merk (Tendaki/Eiger), atau jenis..."
              className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-charcoal-200 bg-charcoal-50/50"
            />
          </div>

          {catalogTab === "items" && (
            <div className="space-y-2">
              <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                <button
                  type="button"
                  onClick={() => {
                    setCatFilter("ALL");
                    setSubCatFilter("ALL");
                  }}
                  className={`min-h-[36px] px-3 rounded-full text-xs font-semibold whitespace-nowrap border ${
                    catFilter === "ALL"
                      ? "bg-charcoal-900 text-white border-charcoal-900"
                      : "bg-white text-charcoal-600 border-charcoal-200"
                  }`}
                >
                  Semua
                </button>
                {categoryOptions.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setCatFilter(c.id);
                      setSubCatFilter("ALL");
                    }}
                    className={`min-h-[36px] px-3 rounded-full text-xs font-semibold whitespace-nowrap border ${
                      catFilter === c.id
                        ? "bg-charcoal-900 text-white border-charcoal-900"
                        : "bg-white text-charcoal-600 border-charcoal-200"
                    }`}
                  >
                    {c.name}
                  </button>
                ))}
              </div>

              {catFilter !== "ALL" && subCategoryOptions.length > 0 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                  <span className="text-[11px] font-bold text-charcoal-400 uppercase">
                    Jenis:
                  </span>
                  <button
                    type="button"
                    onClick={() => setSubCatFilter("ALL")}
                    className={`min-h-[32px] px-2.5 rounded-full text-xs font-semibold whitespace-nowrap border ${
                      subCatFilter === "ALL"
                        ? "bg-sunset-500 text-white border-sunset-500"
                        : "bg-sunset-50 text-sunset-800 border-sunset-200"
                    }`}
                  >
                    Semua
                  </button>
                  {subCategoryOptions.map((sub) => (
                    <button
                      key={sub}
                      type="button"
                      onClick={() => setSubCatFilter(sub)}
                      className={`min-h-[32px] px-2.5 rounded-full text-xs font-semibold whitespace-nowrap border ${
                        subCatFilter === sub
                          ? "bg-sunset-500 text-white border-sunset-500"
                          : "bg-sunset-50 text-sunset-800 border-sunset-200"
                      }`}
                    >
                      {sub}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {checkingStock ? (
            <div className="py-8 flex items-center justify-center gap-2 text-sm text-charcoal-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Mengecek jadwal ketersediaan stok...</span>
            </div>
          ) : catalogTab === "items" ? (
            <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
              {filteredItems.length === 0 ? (
                <p className="text-center text-sm text-charcoal-400 py-6">
                  Tidak ada alat tersedia untuk rentang tanggal ini.
                </p>
              ) : (
                filteredItems.map((item) => {
                  const qty = itemCart[item.id] ?? 0;
                  const rem = getRemainingItemStock(item);
                  return (
                    <div
                      key={item.id}
                      className={`rounded-xl border p-3 flex items-center justify-between gap-3 ${
                        qty > 0
                          ? "border-sunset-500 bg-sunset-50/40"
                          : "border-charcoal-200 bg-white"
                      }`}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {item.subCategory && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-sunset-50 text-sunset-700 border border-sunset-200">
                              {item.subCategory}
                            </span>
                          )}
                          {item.brand && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 flex items-center gap-0.5">
                              <Tag className="w-2.5 h-2.5" />
                              {item.brand}
                            </span>
                          )}
                          {item.pricingType === "RENTAL_FLAT" && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200">
                              Sewa Flat
                            </span>
                          )}
                          {item.pricingType === "SALE" && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                              Barang Jual
                            </span>
                          )}
                        </div>
                        <p className="font-bold text-sm text-charcoal-900 truncate">
                          {item.name}
                        </p>
                        <div className="flex items-center gap-2 text-xs flex-wrap">
                          <span className="font-bold text-sunset-600">
                            {formatRupiah(item.dailyPrice)}
                            {item.pricingType === "SALE"
                              ? "/pcs"
                              : item.pricingType === "RENTAL_FLAT"
                              ? "/flat"
                              : "/36j"}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full font-semibold ${
                              rem > 0
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-red-100 text-red-700"
                            }`}
                          >
                            {item.pricingType === "SALE"
                              ? `Stok: ${rem}`
                              : `Sisa tgl ini: ${rem}`}
                          </span>
                          {item.dirtyBlocked && (
                            <span className="text-[11px] font-medium text-amber-700">
                              (Blm cuci: {item.dirtyStock})
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => updateItemQty(item, -1)}
                          disabled={qty <= 0}
                          className="min-h-[44px] min-w-[44px] rounded-xl bg-charcoal-100 hover:bg-charcoal-200 disabled:opacity-35 flex items-center justify-center"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <span className="w-7 text-center font-extrabold text-base">
                          {qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateItemQty(item, 1)}
                          disabled={rem <= 0}
                          className="min-h-[44px] min-w-[44px] rounded-xl bg-charcoal-900 hover:bg-charcoal-800 text-white disabled:opacity-35 flex items-center justify-center"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
              {filteredBundles.length === 0 ? (
                <p className="text-center text-sm text-charcoal-400 py-6">
                  Tidak ada paket tersedia untuk rentang tanggal ini.
                </p>
              ) : (
                filteredBundles.map((bundle) => {
                  const qty = bundleCart[bundle.id] ?? 0;
                  const rem = getRemainingBundleQty(bundle);
                  return (
                    <div
                      key={bundle.id}
                      className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 ${
                        qty > 0
                          ? "border-sunset-500 bg-sunset-50/40"
                          : "border-charcoal-200 bg-white"
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <p className="font-bold text-sm text-charcoal-900">
                          {bundle.name}
                        </p>
                        <p className="text-xs text-charcoal-500">
                          {bundle.components
                            .map((c) => `${c.qtyPerBundle}x ${c.itemName}`)
                            .join(" + ")}
                        </p>
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-bold text-sunset-600">
                            {formatRupiah(bundle.dailyPrice)}/36j
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full font-semibold ${
                              rem > 0
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-red-100 text-red-700"
                            }`}
                          >
                            Kuota paket: {rem}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => updateBundleQty(bundle, -1)}
                          disabled={qty <= 0}
                          className="min-h-[44px] min-w-[44px] rounded-xl bg-charcoal-100 hover:bg-charcoal-200 disabled:opacity-35 flex items-center justify-center"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <span className="w-7 text-center font-extrabold text-base">
                          {qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateBundleQty(bundle, 1)}
                          disabled={rem <= 0}
                          className="min-h-[44px] min-w-[44px] rounded-xl bg-charcoal-900 hover:bg-charcoal-800 text-white disabled:opacity-35 flex items-center justify-center"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </section>

        {/* STEP 3: DATA PENYEWA, JAMINAN & PEMBAYARAN */}
        <section className="bg-white rounded-2xl border border-charcoal-200 p-4 shadow-sm space-y-4">
          <h2 className="font-bold text-charcoal-900 flex items-center gap-2 text-base">
            <UserCheck className="w-5 h-5 text-sunset-600" />
            <span>3. Data Penyewa &amp; Jaminan</span>
          </h2>

          {matchedCustomer && matchedCustomer.flag === "BLACKLIST" && (
            <div className="p-3.5 rounded-2xl bg-red-600 text-white flex items-start gap-3 shadow-md">
              <AlertOctagon className="w-6 h-6 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-extrabold text-sm">
                  PERINGATAN BLACKLIST — {matchedCustomer.name}
                </p>
                <p className="text-xs opacity-95">
                  {matchedCustomer.notes ||
                    "Pelanggan ini ditandai Blacklist di database CRM!"}
                </p>
              </div>
            </div>
          )}

          {matchedCustomer && matchedCustomer.flag === "SERING_TELAT" && (
            <div className="p-3.5 rounded-2xl bg-amber-100 border-2 border-amber-400 text-amber-950 flex items-start gap-3">
              <AlertTriangle className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-bold text-sm">
                  Catatan Khusus: Sering Telat (
                  {matchedCustomer._count?.transactions ?? 0}x sewa)
                </p>
                <p className="text-xs">
                  {matchedCustomer.notes ||
                    "Pastikan jaminan jelas & ingatkan jam pengembalian."}
                </p>
              </div>
            </div>
          )}

          {matchedCustomer && matchedCustomer.flag === "AMAN_LANGGANAN" && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-2.5 text-xs font-semibold">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>
                Pelanggan Langganan ({matchedCustomer._count?.transactions ?? 0}x
                transaksi sebelumnya) — Aman.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-charcoal-600 mb-1">
                Nomor WhatsApp (Format 628xxx / 08xxx) *
              </label>
              <div className="relative">
                <input
                  type="tel"
                  required
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  onBlur={() => lookupCustomerByWa(whatsapp, true)}
                  placeholder="081234567890"
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-charcoal-300"
                />
                {lookingUpCustomer && (
                  <Loader2 className="w-4 h-4 animate-spin text-charcoal-400 absolute right-3 top-1/2 -translate-y-1/2" />
                )}
              </div>
              {matchedCustomer && (
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span
                    className={`font-bold px-2 py-0.5 rounded-full border ${
                      matchedCustomer.flag === "BLACKLIST"
                        ? "bg-red-100 text-red-700 border-red-300"
                        : matchedCustomer.flag === "SERING_TELAT"
                        ? "bg-amber-100 text-amber-800 border-amber-300"
                        : matchedCustomer.flag === "AMAN_LANGGANAN"
                        ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                        : "bg-slate-100 text-slate-700 border-slate-200"
                    }`}
                  >
                    {matchedCustomer.flag === "BLACKLIST"
                      ? "BLACKLIST"
                      : matchedCustomer.flag === "SERING_TELAT"
                      ? "SERING TELAT"
                      : matchedCustomer.flag === "AMAN_LANGGANAN"
                      ? "LANGGANAN"
                      : "TERDAFTAR"}{" "}
                    • {matchedCustomer._count?.transactions ?? 0}x sewa
                  </span>
                  <span className="text-charcoal-500">
                    Profil WA: <strong>{matchedCustomer.name}</strong>
                  </span>
                  {matchedCustomer.notes && matchedCustomer.flag === "NORMAL" && (
                    <span className="text-charcoal-600 italic">
                      ({matchedCustomer.notes})
                    </span>
                  )}
                </div>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold text-charcoal-600 mb-1">
                Nama Penyewa (Untuk Nota Ini) *
              </label>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Nama sesuai kartu identitas"
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-charcoal-300"
              />
              {matchedCustomer &&
                customerName.trim() &&
                customerName.trim().toLowerCase() !==
                  matchedCustomer.name.trim().toLowerCase() && (
                  <p className="mt-1.5 text-[11px] text-amber-700 font-medium">
                    Akan tercatat sebagai sub-nama pesanan (profil WA tetap:{" "}
                    <strong>{matchedCustomer.name}</strong>).
                  </p>
                )}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-charcoal-600">
              Jenis Jaminan yang Ditinggal *
            </label>
            <div className="flex flex-wrap gap-2">
              {GUARANTEE_OPTIONS.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGuaranteeType(g)}
                  className={`min-h-[44px] px-4 rounded-xl text-xs font-bold border transition ${
                    guaranteeType === g
                      ? "bg-charcoal-900 text-white border-charcoal-900"
                      : "bg-charcoal-50 text-charcoal-700 border-charcoal-200"
                  }`}
                >
                  {GUARANTEE_LABELS[g]}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={guaranteeNote}
              onChange={(e) => setGuaranteeNote(e.target.value)}
              placeholder="Catatan jaminan (misal: KTP a.n. Budi / Deposit Rp 100rb)"
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-charcoal-200 text-sm mt-2"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-charcoal-100">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-charcoal-600">
                Status Barang
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setInitialStatus("BOOKING")}
                  className={`min-h-[46px] px-3 rounded-xl text-xs font-bold border ${
                    initialStatus === "BOOKING"
                      ? "bg-sunset-500 text-white border-sunset-500"
                      : "bg-charcoal-50 text-charcoal-700 border-charcoal-200"
                  }`}
                >
                  Booking Dulu
                </button>
                <button
                  type="button"
                  onClick={() => setInitialStatus("SEDANG_DISEWA")}
                  className={`min-h-[46px] px-3 rounded-xl text-xs font-bold border ${
                    initialStatus === "SEDANG_DISEWA"
                      ? "bg-blue-600 text-white border-blue-600"
                      : "bg-charcoal-50 text-charcoal-700 border-charcoal-200"
                  }`}
                >
                  Barang Keluar
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-charcoal-600">
                Status Pembayaran
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentStatus("DP")}
                  className={`min-h-[46px] px-3 rounded-xl text-xs font-bold border ${
                    paymentStatus === "DP"
                      ? "bg-charcoal-900 text-white border-charcoal-900"
                      : "bg-charcoal-50 text-charcoal-700 border-charcoal-200"
                  }`}
                >
                  DP (Uang Muka)
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentStatus("LUNAS")}
                  className={`min-h-[46px] px-3 rounded-xl text-xs font-bold border ${
                    paymentStatus === "LUNAS"
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "bg-charcoal-50 text-charcoal-700 border-charcoal-200"
                  }`}
                >
                  Lunas
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {paymentStatus === "DP" && (
              <div>
                <label className="block text-xs font-semibold text-charcoal-600 mb-1">
                  Nominal DP Dibayar (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  max={grandTotal}
                  value={dpAmount}
                  onChange={(e) => setDpAmount(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-charcoal-300 font-bold"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-charcoal-600 mb-1">
                Diskon (Opsional, Rp)
              </label>
              <input
                type="number"
                min={0}
                value={discountAmount}
                onChange={(e) => setDiscountAmount(e.target.value)}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-charcoal-300"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-charcoal-600 mb-1">
              Catatan Transaksi / Toleransi Jam (Opsional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Misal: Toleransi kembali maks jam 21.00, tambah gas hicook"
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-charcoal-200"
            />
          </div>
        </section>

        {/* Ringkasan & Tombol Simpan */}
        <section className="bg-charcoal-900 text-white rounded-2xl p-4 sm:p-5 space-y-3 shadow-md">
          <div className="flex items-center justify-between text-sm">
            <span className="text-charcoal-300">
              Subtotal ({totalCartUnits} item × {Math.round(priceMultiplier * 100)}
              % tarif)
            </span>
            <span className="font-bold">{formatRupiah(rentalSubtotal)}</span>
          </div>
          {parsedDiscount > 0 && (
            <div className="flex items-center justify-between text-sm text-emerald-300">
              <span>Diskon</span>
              <span>-{formatRupiah(parsedDiscount)}</span>
            </div>
          )}
          <div className="flex items-center justify-between text-lg font-extrabold border-t border-charcoal-700 pt-2.5">
            <span>Total Tagihan</span>
            <span className="text-sunset-400">{formatRupiah(grandTotal)}</span>
          </div>
          <div className="flex items-center justify-between text-sm text-charcoal-300">
            <span>Dibayar Sekarang ({paymentStatus})</span>
            <span className="font-bold text-white">
              {formatRupiah(parsedDp)}
            </span>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="text-charcoal-300">Sisa Tagihan</span>
            <span
              className={`font-extrabold ${
                remainingPayment === 0 ? "text-emerald-300" : "text-sunset-300"
              }`}
            >
              {remainingPayment === 0 ? "LUNAS" : formatRupiah(remainingPayment)}
            </span>
          </div>

          {submitError && (
            <div className="p-3 rounded-xl bg-red-500/20 border border-red-400 text-red-100 text-xs font-semibold">
              {submitError}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || totalCartUnits === 0}
            className="w-full min-h-[52px] rounded-xl bg-sunset-500 hover:bg-sunset-600 text-white font-extrabold text-base flex items-center justify-center gap-2 shadow-md transition disabled:opacity-50"
          >
            {submitting ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Menyimpan Transaksi...</span>
              </>
            ) : (
              <span>Simpan Transaksi &amp; Buat Nota</span>
            )}
          </button>
        </section>
      </form>
    </AppShell>
  );
}
