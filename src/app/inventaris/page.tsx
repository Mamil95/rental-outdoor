"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import AppShell from "@/components/AppShell";
import { formatRupiah } from "@/lib/format";
import type { ItemPricingType } from "@prisma/client";
import {
  Plus,
  Search,
  Wrench,
  Edit3,
  Trash2,
  Layers,
  Tent,
  X,
  Minus,
  AlertCircle,
  Tag,
  FolderPlus,
} from "lucide-react";

interface CategoryRecord {
  id: string;
  name: string;
  sortOrder: number;
  _count?: { items: number };
}

interface InventoryItem {
  id: string;
  name: string;
  sku: string | null;
  categoryId: string;
  categoryName: string;
  subCategory: string | null;
  brand: string | null;
  pricingType: ItemPricingType;
  dailyPrice: number;
  totalStock: number;
  dirtyStock: number;
  damagedStock: number;
  rentedStock: number;
  readyStock: number;
  description: string | null;
}

interface BundleRecord {
  id: string;
  name: string;
  description: string | null;
  dailyPrice: number;
  bundleItems: Array<{
    id: string;
    itemId: string;
    qty: number;
    item: {
      id: string;
      name: string;
      brand?: string | null;
      subCategory?: string | null;
      dailyPrice: number;
      totalStock: number;
      dirtyStock: number;
      damagedStock: number;
    };
  }>;
}

export default function InventarisPage() {
  const [tab, setTab] = useState<"items" | "bundles">("items");
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [bundles, setBundles] = useState<BundleRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState<string>("ALL");
  const [subCatFilter, setSubCatFilter] = useState<string>("ALL");
  const [stockFilter, setStockFilter] = useState<"ALL" | "DIRTY" | "DAMAGED">(
    "ALL"
  );

  // Modal Tambah / Kelola Kategori
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [catError, setCatError] = useState("");

  // Modal Item State
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [itemForm, setItemForm] = useState({
    name: "",
    sku: "",
    categoryId: "",
    subCategory: "",
    brand: "",
    pricingType: "RENTAL_DURATION" as ItemPricingType,
    dailyPrice: "35000",
    totalStock: "5",
    dirtyStock: "0",
    damagedStock: "0",
    description: "",
  });

  // Modal Bundle State
  const [bundleModalOpen, setBundleModalOpen] = useState(false);
  const [editingBundle, setEditingBundle] = useState<BundleRecord | null>(null);
  const [bundleForm, setBundleForm] = useState<{
    name: string;
    description: string;
    dailyPrice: string;
    items: Array<{ itemId: string; qty: number }>;
  }>({
    name: "",
    description: "",
    dailyPrice: "65000",
    items: [],
  });

  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [catRes, itemsRes, bundlesRes] = await Promise.all([
        fetch("/api/categories", { cache: "no-store" }),
        fetch("/api/items", { cache: "no-store" }),
        fetch("/api/bundles", { cache: "no-store" }),
      ]);
      if (catRes.ok) {
        const d = await catRes.json();
        setCategories(d.categories ?? []);
      }
      if (itemsRes.ok) {
        const d = await itemsRes.json();
        setItems(d.items ?? []);
      }
      if (bundlesRes.ok) {
        const d = await bundlesRes.json();
        setBundles(d.bundles ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    if (typeof window !== "undefined") {
      const f = new URLSearchParams(window.location.search).get("filter");
      if (f === "dirty") setStockFilter("DIRTY");
      else if (f === "damaged") setStockFilter("DAMAGED");
    }
  }, [loadData]);

  // Sub-kategori unik yang tersedia pada kategori aktif
  const availableSubCategories = useMemo(() => {
    const subs = new Set<string>();
    for (const item of items) {
      if (catFilter !== "ALL" && item.categoryId !== catFilter) continue;
      if (item.subCategory) subs.add(item.subCategory);
    }
    return Array.from(subs).sort();
  }, [items, catFilter]);

  // Daftar saran sub-kategori untuk autocomplete di form tambah/edit alat
  const subCatSuggestions = useMemo(() => {
    const subs = new Set<string>();
    for (const item of items) {
      if (itemForm.categoryId && item.categoryId !== itemForm.categoryId) continue;
      if (item.subCategory) subs.add(item.subCategory);
    }
    return Array.from(subs).sort();
  }, [items, itemForm.categoryId]);

  const brandSuggestions = useMemo(() => {
    const brands = new Set<string>();
    for (const item of items) {
      if (item.brand) brands.add(item.brand);
    }
    return Array.from(brands).sort();
  }, [items]);

  async function handleAddCategory(e: React.FormEvent) {
    e.preventDefault();
    setCatError("");
    if (!newCatName.trim()) return;
    const res = await fetch("/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newCatName.trim() }),
    });
    const data = await res.json();
    if (!res.ok) {
      setCatError(data.error || "Gagal menambah kategori.");
      return;
    }
    setNewCatName("");
    await loadData();
    if (itemModalOpen && data.category?.id) {
      setItemForm((prev) => ({ ...prev, categoryId: data.category.id }));
    }
  }

  async function handleDeleteCategory(cat: CategoryRecord) {
    if (!confirm(`Hapus kategori "${cat.name}"?`)) return;
    setCatError("");
    const res = await fetch(`/api/categories/${cat.id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      setCatError(data.error || "Gagal menghapus kategori.");
      return;
    }
    if (catFilter === cat.id) setCatFilter("ALL");
    await loadData();
  }

  function openNewItemModal() {
    setEditingItem(null);
    setFormError("");
    setItemForm({
      name: "",
      sku: "",
      categoryId:
        catFilter !== "ALL" ? catFilter : categories[0]?.id ?? "",
      subCategory: subCatFilter !== "ALL" ? subCatFilter : "",
      brand: "",
      pricingType: "RENTAL_DURATION",
      dailyPrice: "35000",
      totalStock: "5",
      dirtyStock: "0",
      damagedStock: "0",
      description: "",
    });
    setItemModalOpen(true);
  }

  function openEditItemModal(item: InventoryItem) {
    setEditingItem(item);
    setFormError("");
    setItemForm({
      name: item.name,
      sku: item.sku ?? "",
      categoryId: item.categoryId,
      subCategory: item.subCategory ?? "",
      brand: item.brand ?? "",
      pricingType: item.pricingType ?? "RENTAL_DURATION",
      dailyPrice: String(item.dailyPrice),
      totalStock: String(item.totalStock),
      dirtyStock: String(item.dirtyStock),
      damagedStock: String(item.damagedStock),
      description: item.description ?? "",
    });
    setItemModalOpen(true);
  }

  async function saveItem(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    setSaving(true);
    try {
      const payload = {
        name: itemForm.name,
        sku: itemForm.sku || null,
        categoryId: itemForm.categoryId,
        subCategory: itemForm.subCategory.trim() || null,
        brand: itemForm.brand.trim() || null,
        pricingType: itemForm.pricingType,
        dailyPrice: Number(itemForm.dailyPrice),
        totalStock: Number(itemForm.totalStock),
        dirtyStock: Number(itemForm.dirtyStock),
        damagedStock: Number(itemForm.damagedStock),
        description: itemForm.description || null,
      };
      const res = await fetch(
        editingItem ? `/api/items/${editingItem.id}` : "/api/items",
        {
          method: editingItem ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || "Gagal menyimpan alat.");
        return;
      }
      setItemModalOpen(false);
      await loadData();
    } finally {
      setSaving(false);
    }
  }

  async function updateStockCondition(
    item: InventoryItem,
    patch: { dirtyStock?: number; damagedStock?: number }
  ) {
    const nextDirty = Math.max(
      0,
      Math.min(
        item.totalStock - (patch.damagedStock ?? item.damagedStock),
        patch.dirtyStock ?? item.dirtyStock
      )
    );
    const nextDamaged = Math.max(
      0,
      Math.min(
        item.totalStock - nextDirty,
        patch.damagedStock ?? item.damagedStock
      )
    );
    if (nextDirty === item.dirtyStock && nextDamaged === item.damagedStock) {
      return;
    }
    const res = await fetch(`/api/items/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        dirtyStock: nextDirty,
        damagedStock: nextDamaged,
      }),
    });
    if (res.ok) {
      await loadData();
    }
  }

  async function deleteItem(item: InventoryItem) {
    if (!confirm(`Hapus / arsipkan alat "${item.name}"?`)) return;
    const res = await fetch(`/api/items/${item.id}`, { method: "DELETE" });
    if (res.ok) {
      await loadData();
    }
  }

  function openNewBundleModal() {
    setEditingBundle(null);
    setFormError("");
    setBundleForm({
      name: "",
      description: "",
      dailyPrice: "65000",
      items: items[0] ? [{ itemId: items[0].id, qty: 1 }] : [],
    });
    setBundleModalOpen(true);
  }

  function openEditBundleModal(bundle: BundleRecord) {
    setEditingBundle(bundle);
    setFormError("");
    setBundleForm({
      name: bundle.name,
      description: bundle.description ?? "",
      dailyPrice: String(bundle.dailyPrice),
      items: bundle.bundleItems.map((bi) => ({
        itemId: bi.itemId,
        qty: bi.qty,
      })),
    });
    setBundleModalOpen(true);
  }

  async function saveBundle(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    setSaving(true);
    try {
      const payload = {
        name: bundleForm.name,
        description: bundleForm.description || null,
        dailyPrice: Number(bundleForm.dailyPrice),
        items: bundleForm.items,
      };
      const res = await fetch(
        editingBundle ? `/api/bundles/${editingBundle.id}` : "/api/bundles",
        {
          method: editingBundle ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || "Gagal menyimpan paket bundling.");
        return;
      }
      setBundleModalOpen(false);
      await loadData();
    } finally {
      setSaving(false);
    }
  }

  async function deleteBundle(bundle: BundleRecord) {
    if (!confirm(`Hapus / arsipkan paket "${bundle.name}"?`)) return;
    const res = await fetch(`/api/bundles/${bundle.id}`, { method: "DELETE" });
    if (res.ok) {
      await loadData();
    }
  }

  const dirtyItemsCount = items.filter((i) => i.dirtyStock > 0).length;
  const damagedItemsCount = items.filter((i) => i.damagedStock > 0).length;

  const filteredItems = items.filter((item) => {
    const matchCat = catFilter === "ALL" || item.categoryId === catFilter;
    const matchSub =
      subCatFilter === "ALL" || item.subCategory === subCatFilter;
    const matchStock =
      stockFilter === "ALL" ||
      (stockFilter === "DIRTY" && item.dirtyStock > 0) ||
      (stockFilter === "DAMAGED" && item.damagedStock > 0);
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      item.name.toLowerCase().includes(q) ||
      (item.brand && item.brand.toLowerCase().includes(q)) ||
      (item.subCategory && item.subCategory.toLowerCase().includes(q)) ||
      (item.sku && item.sku.toLowerCase().includes(q));
    return matchCat && matchSub && matchStock && matchSearch;
  });

  const normalPriceOfDraftBundle = bundleForm.items.reduce((sum, entry) => {
    const found = items.find((i) => i.id === entry.itemId);
    return sum + (found ? found.dailyPrice * entry.qty : 0);
  }, 0);

  return (
    <AppShell
      title="Inventaris & Paket"
      subtitle="Kategori dinamis, sub-jenis & merk opsional, tarif per 36 jam"
    >
      <div className="space-y-4">
        {/* Tabs & Action Buttons */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="grid grid-cols-2 bg-charcoal-100 p-1 rounded-2xl w-full sm:w-80">
            <button
              onClick={() => setTab("items")}
              className={`min-h-[44px] rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition ${
                tab === "items"
                  ? "bg-white text-charcoal-900 shadow-sm"
                  : "text-charcoal-600"
              }`}
            >
              <Tent className="w-4 h-4" />
              <span>Alat ({items.length})</span>
            </button>
            <button
              onClick={() => setTab("bundles")}
              className={`min-h-[44px] rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition ${
                tab === "bundles"
                  ? "bg-white text-charcoal-900 shadow-sm"
                  : "text-charcoal-600"
              }`}
            >
              <Layers className="w-4 h-4" />
              <span>Paket ({bundles.length})</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {tab === "items" && (
              <button
                onClick={() => {
                  setCatError("");
                  setCatModalOpen(true);
                }}
                className="min-h-[46px] px-3.5 rounded-xl bg-white border border-charcoal-200 hover:bg-charcoal-50 text-charcoal-800 font-semibold text-xs sm:text-sm flex items-center gap-1.5"
              >
                <FolderPlus className="w-4 h-4 text-sunset-600" />
                <span>Kelola Kategori</span>
              </button>
            )}
            <button
              onClick={tab === "items" ? openNewItemModal : openNewBundleModal}
              className="flex-1 sm:flex-none min-h-[46px] px-4 rounded-xl bg-sunset-500 hover:bg-sunset-600 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm"
            >
              <Plus className="w-5 h-5" />
              <span>
                {tab === "items" ? "Tambah Alat" : "Buat Paket Bundling"}
              </span>
            </button>
          </div>
        </div>

        {tab === "items" ? (
          <>
            {/* Search & Level 1 Category Filter */}
            <div className="space-y-2.5">
              <div className="relative">
                <Search className="w-5 h-5 text-charcoal-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama alat, merk (Eiger/Tendaki), jenis, atau SKU..."
                  className="w-full min-h-[46px] pl-11 pr-4 rounded-xl bg-white border border-charcoal-200 focus:border-sunset-500 outline-none"
                />
              </div>

              {/* Kategori Utama */}
              <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                <button
                  onClick={() => {
                    setCatFilter("ALL");
                    setSubCatFilter("ALL");
                  }}
                  className={`min-h-[40px] px-3.5 rounded-full text-xs font-bold whitespace-nowrap border ${
                    catFilter === "ALL"
                      ? "bg-charcoal-900 text-white border-charcoal-900"
                      : "bg-white text-charcoal-600 border-charcoal-200"
                  }`}
                >
                  Semua Kategori
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    onClick={() => {
                      setCatFilter(cat.id);
                      setSubCatFilter("ALL");
                    }}
                    className={`min-h-[40px] px-3.5 rounded-full text-xs font-bold whitespace-nowrap border ${
                      catFilter === cat.id
                        ? "bg-charcoal-900 text-white border-charcoal-900"
                        : "bg-white text-charcoal-600 border-charcoal-200"
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>

              {/* Sub-Kategori (Hanya tampil jika memilih kategori tertentu yang punya sub-jenis) */}
              {catFilter !== "ALL" && availableSubCategories.length > 0 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                  <span className="text-[11px] font-bold text-charcoal-400 uppercase whitespace-nowrap">
                    Jenis:
                  </span>
                  <button
                    onClick={() => setSubCatFilter("ALL")}
                    className={`min-h-[36px] px-3 rounded-full text-xs font-semibold whitespace-nowrap border ${
                      subCatFilter === "ALL"
                        ? "bg-sunset-500 text-white border-sunset-500"
                        : "bg-sunset-50 text-sunset-800 border-sunset-200"
                    }`}
                  >
                    Semua
                  </button>
                  {availableSubCategories.map((sub) => (
                    <button
                      key={sub}
                      onClick={() => setSubCatFilter(sub)}
                      className={`min-h-[36px] px-3 rounded-full text-xs font-semibold whitespace-nowrap border ${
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

              {/* Filter Cepat Kondisi Stok (Belum Dicuci / Rusak) */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                <button
                  onClick={() => setStockFilter("ALL")}
                  className={`min-h-[34px] px-3 rounded-full text-xs font-bold whitespace-nowrap border ${
                    stockFilter === "ALL"
                      ? "bg-charcoal-900 text-white border-charcoal-900"
                      : "bg-white text-charcoal-600 border-charcoal-200"
                  }`}
                >
                  Semua Kondisi
                </button>
                <button
                  onClick={() => setStockFilter("DIRTY")}
                  className={`min-h-[34px] px-3 rounded-full text-xs font-bold whitespace-nowrap border ${
                    stockFilter === "DIRTY"
                      ? "bg-amber-500 text-white border-amber-500"
                      : "bg-amber-50 text-amber-800 border-amber-200"
                  }`}
                >
                  Belum Dicuci ({dirtyItemsCount})
                </button>
                <button
                  onClick={() => setStockFilter("DAMAGED")}
                  className={`min-h-[34px] px-3 rounded-full text-xs font-bold whitespace-nowrap border ${
                    stockFilter === "DAMAGED"
                      ? "bg-red-600 text-white border-red-600"
                      : "bg-red-50 text-red-700 border-red-200"
                  }`}
                >
                  Rusak ({damagedItemsCount})
                </button>
              </div>
            </div>

            {/* Item Cards */}
            {loading ? (
              <div className="py-12 text-center text-sm text-charcoal-400">
                Memuat data inventaris...
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="py-12 text-center text-sm text-charcoal-400 bg-white rounded-2xl border border-charcoal-200">
                Belum ada alat yang sesuai filter.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredItems.map((item) => (
                  <div
                    key={item.id}
                    className="bg-white rounded-2xl border border-charcoal-200 p-4 shadow-sm space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-charcoal-900 text-white">
                            {item.categoryName}
                          </span>
                          {item.subCategory && (
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-sunset-50 text-sunset-700 border border-sunset-200">
                              {item.subCategory}
                            </span>
                          )}
                          {item.brand && (
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 flex items-center gap-1">
                              <Tag className="w-3 h-3" />
                              {item.brand}
                            </span>
                          )}
                          {item.pricingType === "RENTAL_FLAT" && (
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-sky-50 text-sky-700 border border-sky-200">
                              Sewa Flat
                            </span>
                          )}
                          {item.pricingType === "SALE" && (
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                              Barang Jual
                            </span>
                          )}
                          {item.sku && (
                            <span className="text-[11px] font-mono text-charcoal-400">
                              {item.sku}
                            </span>
                          )}
                        </div>
                        <h3 className="font-bold text-charcoal-900 text-base leading-snug">
                          {item.name}
                        </h3>
                        <p className="text-sm font-extrabold text-sunset-600">
                          {formatRupiah(item.dailyPrice)}
                          <span className="text-xs font-medium text-charcoal-500">
                            {item.pricingType === "SALE"
                              ? " / pcs (beli)"
                              : item.pricingType === "RENTAL_FLAT"
                              ? " / transaksi (flat)"
                              : " / 36 jam (1,5 hari)"}
                          </span>
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => openEditItemModal(item)}
                          title="Edit Alat"
                          className="min-h-[44px] min-w-[44px] rounded-xl border border-charcoal-200 text-charcoal-600 hover:bg-charcoal-50 flex items-center justify-center"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => deleteItem(item)}
                          title="Hapus Alat"
                          className="min-h-[44px] min-w-[44px] rounded-xl border border-charcoal-200 text-charcoal-500 hover:text-red-600 hover:bg-red-50 flex items-center justify-center"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Status Stok Grid */}
                    {item.pricingType === "SALE" ? (
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="rounded-xl bg-charcoal-50 border border-charcoal-200 py-2">
                          <p className="text-sm font-extrabold text-charcoal-900">
                            {item.totalStock}
                          </p>
                          <p className="text-[11px] text-charcoal-500">Total</p>
                        </div>
                        <div className="rounded-xl bg-emerald-50 border border-emerald-200 py-2">
                          <p className="text-sm font-extrabold text-emerald-700">
                            {item.readyStock}
                          </p>
                          <p className="text-[11px] text-emerald-700">
                            Siap Jual
                          </p>
                        </div>
                        <div className="rounded-xl bg-red-50 border border-red-200 py-2">
                          <p className="text-sm font-extrabold text-red-700">
                            {item.damagedStock}
                          </p>
                          <p className="text-[11px] text-red-700">Rusak</p>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-5 gap-1.5 text-center">
                        <div className="rounded-xl bg-charcoal-50 border border-charcoal-200 py-2">
                          <p className="text-sm font-extrabold text-charcoal-900">
                            {item.totalStock}
                          </p>
                          <p className="text-[10px] text-charcoal-500">Total</p>
                        </div>
                        <div className="rounded-xl bg-emerald-50 border border-emerald-200 py-2">
                          <p className="text-sm font-extrabold text-emerald-700">
                            {item.readyStock}
                          </p>
                          <p className="text-[10px] text-emerald-700">Ready</p>
                        </div>
                        <div className="rounded-xl bg-blue-50 border border-blue-200 py-2">
                          <p className="text-sm font-extrabold text-blue-700">
                            {item.rentedStock}
                          </p>
                          <p className="text-[10px] text-blue-700">Disewa</p>
                        </div>
                        <div className="rounded-xl bg-amber-50 border border-amber-200 py-2">
                          <p className="text-sm font-extrabold text-amber-700">
                            {item.dirtyStock}
                          </p>
                          <p className="text-[10px] text-amber-700">Blm Cuci</p>
                        </div>
                        <div className="rounded-xl bg-red-50 border border-red-200 py-2">
                          <p className="text-sm font-extrabold text-red-700">
                            {item.damagedStock}
                          </p>
                          <p className="text-[10px] text-red-700">Rusak</p>
                        </div>
                      </div>
                    )}

                    {/* Quick Adjust Belum Dicuci & Rusak */}
                    <div className="pt-2 border-t border-charcoal-100 space-y-2">
                      {item.pricingType !== "SALE" && (
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-xs text-amber-800 font-semibold">
                            <span>Belum Dicuci:</span>
                            {item.dirtyStock > 0 && (
                              <button
                                onClick={() =>
                                  updateStockCondition(item, { dirtyStock: 0 })
                                }
                                className="px-2 py-0.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold"
                              >
                                ✓ Beres Cuci
                              </button>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() =>
                                updateStockCondition(item, {
                                  dirtyStock: item.dirtyStock - 1,
                                })
                              }
                              disabled={item.dirtyStock <= 0}
                              className="min-h-[40px] min-w-[40px] rounded-xl bg-charcoal-100 hover:bg-charcoal-200 disabled:opacity-40 flex items-center justify-center"
                            >
                              <Minus className="w-4 h-4" />
                            </button>
                            <span className="w-6 text-center font-bold text-sm">
                              {item.dirtyStock}
                            </span>
                            <button
                              onClick={() =>
                                updateStockCondition(item, {
                                  dirtyStock: item.dirtyStock + 1,
                                })
                              }
                              disabled={
                                item.dirtyStock + item.damagedStock >=
                                item.totalStock
                              }
                              className="min-h-[40px] min-w-[40px] rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 disabled:opacity-40 flex items-center justify-center"
                            >
                              <Plus className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs text-red-700 font-semibold">
                          <Wrench className="w-3.5 h-3.5" />
                          <span>Rusak / Perbaikan:</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() =>
                              updateStockCondition(item, {
                                damagedStock: item.damagedStock - 1,
                              })
                            }
                            disabled={item.damagedStock <= 0}
                            className="min-h-[40px] min-w-[40px] rounded-xl bg-charcoal-100 hover:bg-charcoal-200 disabled:opacity-40 flex items-center justify-center"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <span className="w-6 text-center font-bold text-sm">
                            {item.damagedStock}
                          </span>
                          <button
                            onClick={() =>
                              updateStockCondition(item, {
                                damagedStock: item.damagedStock + 1,
                              })
                            }
                            disabled={
                              item.dirtyStock + item.damagedStock >=
                              item.totalStock
                            }
                            className="min-h-[40px] min-w-[40px] rounded-xl bg-red-100 hover:bg-red-200 text-red-900 disabled:opacity-40 flex items-center justify-center"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        ) : (
          /* Paket Bundling List */
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {bundles.length === 0 ? (
              <div className="col-span-full py-12 text-center text-sm text-charcoal-400 bg-white rounded-2xl border border-charcoal-200">
                Belum ada paket bundling.
              </div>
            ) : (
              bundles.map((b) => {
                const normalSum = b.bundleItems.reduce(
                  (acc, bi) => acc + bi.item.dailyPrice * bi.qty,
                  0
                );
                return (
                  <div
                    key={b.id}
                    className="bg-white rounded-2xl border border-charcoal-200 p-4 shadow-sm space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-bold text-charcoal-900 text-base">
                          {b.name}
                        </h3>
                        {b.description && (
                          <p className="text-xs text-charcoal-500 mt-0.5">
                            {b.description}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => openEditBundleModal(b)}
                          className="min-h-[44px] min-w-[44px] rounded-xl border border-charcoal-200 text-charcoal-600 flex items-center justify-center"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => deleteBundle(b)}
                          className="min-h-[44px] min-w-[44px] rounded-xl border border-charcoal-200 text-charcoal-500 hover:text-red-600 flex items-center justify-center"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-baseline gap-2">
                      <span className="text-lg font-extrabold text-sunset-600">
                        {formatRupiah(b.dailyPrice)}
                      </span>
                      <span className="text-xs text-charcoal-500">/ 36 jam</span>
                      {normalSum > b.dailyPrice && (
                        <span className="text-xs line-through text-charcoal-400">
                          Normal {formatRupiah(normalSum)}
                        </span>
                      )}
                    </div>

                    <div className="rounded-xl bg-charcoal-50 border border-charcoal-200 p-3 space-y-1">
                      <p className="text-xs font-semibold text-charcoal-600 mb-1">
                        Isi Paket:
                      </p>
                      {b.bundleItems.map((bi) => (
                        <div
                          key={bi.id}
                          className="text-xs text-charcoal-700 flex justify-between"
                        >
                          <span>
                            • {bi.qty}x {bi.item.name}
                            {bi.item.brand ? ` (${bi.item.brand})` : ""}
                          </span>
                          <span className="text-charcoal-400">
                            Ready max{" "}
                            {Math.max(
                              0,
                              bi.item.totalStock -
                                bi.item.dirtyStock -
                                bi.item.damagedStock
                            )}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Modal Kelola Kategori */}
      {catModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 max-h-[85vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-charcoal-900">
                Kelola Kategori Alat
              </h2>
              <button
                onClick={() => setCatModalOpen(false)}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-charcoal-100 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {catError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{catError}</span>
              </div>
            )}

            <form onSubmit={handleAddCategory} className="flex gap-2">
              <input
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="Nama kategori baru (mis: Hammock)"
                className="flex-1 min-h-[46px] px-3.5 rounded-xl border border-charcoal-300"
              />
              <button
                type="submit"
                className="min-h-[46px] px-4 rounded-xl bg-sunset-500 hover:bg-sunset-600 text-white font-bold text-sm"
              >
                Tambah
              </button>
            </form>

            <div className="space-y-2">
              {categories.map((cat) => (
                <div
                  key={cat.id}
                  className="flex items-center justify-between p-3 rounded-xl border border-charcoal-200 bg-charcoal-50/50"
                >
                  <div>
                    <p className="font-bold text-sm text-charcoal-900">
                      {cat.name}
                    </p>
                    <p className="text-xs text-charcoal-500">
                      {cat._count?.items ?? 0} alat
                    </p>
                  </div>
                  <button
                    onClick={() => handleDeleteCategory(cat)}
                    className="min-h-[40px] min-w-[40px] rounded-xl text-charcoal-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Modal Tambah / Edit Alat */}
      {itemModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-charcoal-900">
                {editingItem ? "Edit Data Alat" : "Tambah Alat Baru"}
              </h2>
              <button
                onClick={() => setItemModalOpen(false)}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-charcoal-100 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={saveItem} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-charcoal-600 mb-1">
                  Nama Alat *
                </label>
                <input
                  required
                  value={itemForm.name}
                  onChange={(e) =>
                    setItemForm({ ...itemForm, name: e.target.value })
                  }
                  placeholder="Contoh: Tenda Dome Kap. 2 Orang"
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-charcoal-300"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-charcoal-600">
                      Kategori *
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setCatError("");
                        setCatModalOpen(true);
                      }}
                      className="text-[11px] font-bold text-sunset-600"
                    >
                      + Kategori Baru
                    </button>
                  </div>
                  <select
                    required
                    value={itemForm.categoryId}
                    onChange={(e) =>
                      setItemForm({
                        ...itemForm,
                        categoryId: e.target.value,
                      })
                    }
                    className="w-full min-h-[46px] px-3 rounded-xl border border-charcoal-300 bg-white"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-charcoal-600 mb-1">
                    Sub-Kategori / Jenis (Opsional)
                  </label>
                  <input
                    list="subcat-suggestions"
                    value={itemForm.subCategory}
                    onChange={(e) =>
                      setItemForm({ ...itemForm, subCategory: e.target.value })
                    }
                    placeholder="Mis: Kap. 2 Orang / 60L"
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-charcoal-300"
                  />
                  <datalist id="subcat-suggestions">
                    {subCatSuggestions.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-charcoal-600 mb-1">
                    Merk / Brand (Opsional)
                  </label>
                  <input
                    list="brand-suggestions"
                    value={itemForm.brand}
                    onChange={(e) =>
                      setItemForm({ ...itemForm, brand: e.target.value })
                    }
                    placeholder="Mis: Tendaki / Eiger"
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-charcoal-300"
                  />
                  <datalist id="brand-suggestions">
                    {brandSuggestions.map((b) => (
                      <option key={b} value={b} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-charcoal-600 mb-1">
                    Kode / SKU (Opsional)
                  </label>
                  <input
                    value={itemForm.sku}
                    onChange={(e) =>
                      setItemForm({ ...itemForm, sku: e.target.value })
                    }
                    placeholder="TND-201"
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-charcoal-300"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-charcoal-600 mb-1.5">
                  Tipe Tarif &amp; Stok *
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { key: "RENTAL_DURATION", label: "Sewa 36 Jam" },
                      { key: "RENTAL_FLAT", label: "Sewa Flat" },
                      { key: "SALE", label: "Barang Jual" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() =>
                        setItemForm({ ...itemForm, pricingType: opt.key })
                      }
                      className={`min-h-[42px] px-2 rounded-xl text-xs font-bold border transition ${
                        itemForm.pricingType === opt.key
                          ? "bg-charcoal-900 text-white border-charcoal-900"
                          : "bg-charcoal-50 text-charcoal-700 border-charcoal-200"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-charcoal-500 mt-1">
                  {itemForm.pricingType === "RENTAL_DURATION"
                    ? "Tarif naik +50% tiap kelipatan 36 jam. Alat kembali saat check-in."
                    : itemForm.pricingType === "RENTAL_FLAT"
                    ? "Tarif tetap 1x walau sewa > 36 jam (misal Sewa Gas). Barang tetap kembali."
                    : "Beli putus / refill tukar kaleng (Emergency Blanket, Mantol, Baterai, Refill Gas). Stok langsung berkurang permanen & tidak kembali."}
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-charcoal-600 mb-1">
                  {itemForm.pricingType === "SALE"
                    ? "Harga Jual Satuan (Rp) *"
                    : itemForm.pricingType === "RENTAL_FLAT"
                    ? "Harga Sewa Flat per Transaksi (Rp) *"
                    : "Harga Sewa Dasar per 36 Jam / 1,5 Hari (Rp) *"}
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={itemForm.dailyPrice}
                  onChange={(e) =>
                    setItemForm({ ...itemForm, dailyPrice: e.target.value })
                  }
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-charcoal-300 font-bold"
                />
                {itemForm.pricingType === "RENTAL_DURATION" && (
                  <p className="text-[11px] text-charcoal-400 mt-1">
                    Otomatis +50% per kelipatan 36 jam berikutnya di kasir.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-charcoal-600 mb-1">
                    Total Stok *
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={itemForm.totalStock}
                    onChange={(e) =>
                      setItemForm({ ...itemForm, totalStock: e.target.value })
                    }
                    className="w-full min-h-[46px] px-3 rounded-xl border border-charcoal-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-amber-800 mb-1">
                    Belum Cuci
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={itemForm.dirtyStock}
                    onChange={(e) =>
                      setItemForm({ ...itemForm, dirtyStock: e.target.value })
                    }
                    className="w-full min-h-[46px] px-3 rounded-xl border border-amber-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-red-700 mb-1">
                    Rusak
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={itemForm.damagedStock}
                    onChange={(e) =>
                      setItemForm({
                        ...itemForm,
                        damagedStock: e.target.value,
                      })
                    }
                    className="w-full min-h-[46px] px-3 rounded-xl border border-red-300"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-charcoal-600 mb-1">
                  Catatan / Spesifikasi
                </label>
                <textarea
                  rows={2}
                  value={itemForm.description}
                  onChange={(e) =>
                    setItemForm({ ...itemForm, description: e.target.value })
                  }
                  placeholder="Kelengkapan pasak, ukuran, dll."
                  className="w-full p-3 rounded-xl border border-charcoal-300"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full min-h-[48px] rounded-xl bg-charcoal-900 hover:bg-charcoal-800 text-white font-bold"
              >
                {saving ? "Menyimpan..." : "Simpan Alat"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal Tambah / Edit Paket Bundling */}
      {bundleModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-charcoal-900">
                {editingBundle ? "Edit Paket Bundling" : "Buat Paket Bundling"}
              </h2>
              <button
                onClick={() => setBundleModalOpen(false)}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-charcoal-100 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={saveBundle} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-charcoal-600 mb-1">
                  Nama Paket *
                </label>
                <input
                  required
                  value={bundleForm.name}
                  onChange={(e) =>
                    setBundleForm({ ...bundleForm, name: e.target.value })
                  }
                  placeholder="Contoh: Paket Camping 2 Orang"
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-charcoal-300"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-charcoal-600 mb-1">
                  Harga Paket per 36 Jam / 1,5 Hari (Rp) *
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={bundleForm.dailyPrice}
                  onChange={(e) =>
                    setBundleForm({ ...bundleForm, dailyPrice: e.target.value })
                  }
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-charcoal-300"
                />
                <p className="text-xs text-charcoal-500 mt-1">
                  Total harga normal komponen:{" "}
                  <span className="font-semibold">
                    {formatRupiah(normalPriceOfDraftBundle)}
                  </span>
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-charcoal-600 mb-1">
                  Deskripsi Singkat
                </label>
                <input
                  value={bundleForm.description}
                  onChange={(e) =>
                    setBundleForm({
                      ...bundleForm,
                      description: e.target.value,
                    })
                  }
                  placeholder="Cocok untuk pendakian 2 orang"
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-charcoal-300"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-charcoal-600">
                    Daftar Alat di Dalam Paket *
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setBundleForm({
                        ...bundleForm,
                        items: [
                          ...bundleForm.items,
                          { itemId: items[0]?.id ?? "", qty: 1 },
                        ],
                      })
                    }
                    className="text-xs font-bold text-sunset-600 px-2 py-1"
                  >
                    + Tambah Baris
                  </button>
                </div>

                {bundleForm.items.map((row, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <select
                      value={row.itemId}
                      onChange={(e) => {
                        const next = [...bundleForm.items];
                        next[idx] = { ...next[idx], itemId: e.target.value };
                        setBundleForm({ ...bundleForm, items: next });
                      }}
                      className="flex-1 min-h-[46px] px-3 rounded-xl border border-charcoal-300 bg-white text-sm"
                    >
                      {items.map((it) => (
                        <option key={it.id} value={it.id}>
                          {it.name}
                          {it.brand ? ` (${it.brand})` : ""} -{" "}
                          {formatRupiah(it.dailyPrice)}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      value={row.qty}
                      onChange={(e) => {
                        const next = [...bundleForm.items];
                        next[idx] = {
                          ...next[idx],
                          qty: Math.max(1, Number(e.target.value)),
                        };
                        setBundleForm({ ...bundleForm, items: next });
                      }}
                      className="w-16 min-h-[46px] px-2 text-center rounded-xl border border-charcoal-300"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const next = bundleForm.items.filter(
                          (_, i) => i !== idx
                        );
                        setBundleForm({ ...bundleForm, items: next });
                      }}
                      className="min-h-[46px] min-w-[44px] rounded-xl bg-red-50 text-red-600 flex items-center justify-center"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full min-h-[48px] rounded-xl bg-charcoal-900 hover:bg-charcoal-800 text-white font-bold"
              >
                {saving ? "Menyimpan..." : "Simpan Paket"}
              </button>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
