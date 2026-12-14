"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import AppShell from "@/components/AppShell";
import {
  CUSTOMER_FLAG_LABELS,
  formatDateShortID,
  formatRupiah,
  STATUS_LABELS,
} from "@/lib/format";
import type { CustomerFlag } from "@prisma/client";
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Phone,
  Search,
  User,
  X,
} from "lucide-react";

interface CustomerRow {
  id: string;
  name: string;
  whatsapp: string;
  flag: CustomerFlag;
  notes: string | null;
  subNames?: string[];
  transactionCount: number;
  totalSpent: number;
  lastTransactionAt: string | null;
}

interface CustomerDetail {
  id: string;
  name: string;
  whatsapp: string;
  flag: CustomerFlag;
  notes: string | null;
  transactions: Array<{
    id: string;
    invoiceCode: string;
    renterName: string | null;
    pickupAt: string;
    returnAt: string;
    status: keyof typeof STATUS_LABELS;
    totalAmount: number;
  }>;
}

const FLAG_OPTIONS: CustomerFlag[] = [
  "NORMAL",
  "AMAN_LANGGANAN",
  "SERING_TELAT",
  "BLACKLIST",
];

function flagBadgeClass(flag: CustomerFlag) {
  switch (flag) {
    case "AMAN_LANGGANAN":
      return "bg-emerald-100 text-emerald-800 border-emerald-200";
    case "SERING_TELAT":
      return "bg-sunset-100 text-sunset-800 border-sunset-300";
    case "BLACKLIST":
      return "bg-red-600 text-white border-red-700";
    default:
      return "bg-charcoal-100 text-charcoal-700 border-charcoal-200";
  }
}

export default function PelangganPage() {
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [flagFilter, setFlagFilter] = useState("ALL");

  const [selected, setSelected] = useState<CustomerDetail | null>(null);
  const [editFlag, setEditFlag] = useState<CustomerFlag>("NORMAL");
  const [editNotes, setEditNotes] = useState("");
  const [editName, setEditName] = useState("");
  const [editWhatsapp, setEditWhatsapp] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (flagFilter !== "ALL") params.set("flag", flagFilter);
      if (search.trim()) params.set("q", search.trim());
      const res = await fetch(`/api/customers?${params.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setCustomers(data.customers ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [flagFilter, search]);

  useEffect(() => {
    const t = setTimeout(loadCustomers, 200);
    return () => clearTimeout(t);
  }, [loadCustomers]);

  async function openDetail(id: string) {
    setSaveError("");
    const res = await fetch(`/api/customers/${id}`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setSelected(data.customer);
      setEditName(data.customer.name);
      setEditWhatsapp(data.customer.whatsapp);
      setEditFlag(data.customer.flag);
      setEditNotes(data.customer.notes ?? "");
    }
  }

  async function saveCustomerUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    setSaveError("");
    try {
      const res = await fetch(`/api/customers/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName,
          whatsapp: editWhatsapp,
          flag: editFlag,
          notes: editNotes,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSaveError(data.error || "Gagal memperbarui profil pelanggan.");
        return;
      }
      setSelected(null);
      await loadCustomers();
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell
      title="Pelanggan & CRM"
      subtitle="Riwayat penyewa otomatis & catatan khusus TKTDW ADVENTURE"
    >
      <div className="space-y-4">
        <div className="relative">
          <Search className="w-5 h-5 text-charcoal-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama atau nomor WhatsApp..."
            className="w-full min-h-[48px] pl-11 pr-4 rounded-xl bg-white border border-charcoal-200 focus:border-sunset-500 outline-none"
          />
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
          <button
            onClick={() => setFlagFilter("ALL")}
            className={`min-h-[42px] px-4 rounded-full text-xs font-bold whitespace-nowrap border ${
              flagFilter === "ALL"
                ? "bg-charcoal-900 text-white border-charcoal-900"
                : "bg-white text-charcoal-600 border-charcoal-200"
            }`}
          >
            Semua
          </button>
          {FLAG_OPTIONS.map((f) => (
            <button
              key={f}
              onClick={() => setFlagFilter(f)}
              className={`min-h-[42px] px-4 rounded-full text-xs font-bold whitespace-nowrap border ${
                flagFilter === f
                  ? "bg-charcoal-900 text-white border-charcoal-900"
                  : "bg-white text-charcoal-600 border-charcoal-200"
              }`}
            >
              {CUSTOMER_FLAG_LABELS[f]}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="py-12 text-center text-sm text-charcoal-400">
            Memuat daftar pelanggan...
          </div>
        ) : customers.length === 0 ? (
          <div className="py-12 text-center text-sm text-charcoal-400 bg-white rounded-2xl border border-charcoal-200">
            Belum ada pelanggan yang sesuai.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {customers.map((c) => (
              <div
                key={c.id}
                onClick={() => openDetail(c.id)}
                className="bg-white rounded-2xl border border-charcoal-200 p-4 shadow-sm hover:border-sunset-400 cursor-pointer space-y-2.5 active:scale-[0.99]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-charcoal-100 text-charcoal-600 flex items-center justify-center shrink-0">
                      <User className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-bold text-charcoal-900 text-sm truncate">
                        {c.name}
                      </h3>
                      <p className="text-xs text-charcoal-500">{c.whatsapp}</p>
                    </div>
                  </div>
                  <span
                    className={`text-[11px] font-bold px-2.5 py-1 rounded-full border shrink-0 flex items-center gap-1 ${flagBadgeClass(
                      c.flag
                    )}`}
                  >
                    {c.flag === "BLACKLIST" && (
                      <AlertOctagon className="w-3 h-3" />
                    )}
                    {c.flag === "SERING_TELAT" && (
                      <AlertTriangle className="w-3 h-3" />
                    )}
                    {c.flag === "AMAN_LANGGANAN" && (
                      <CheckCircle2 className="w-3 h-3" />
                    )}
                    <span>{CUSTOMER_FLAG_LABELS[c.flag]}</span>
                  </span>
                </div>

                {c.subNames && c.subNames.length > 0 && (
                  <p className="text-[11px] text-charcoal-500">
                    Sub-nama di pesanan:{" "}
                    <span className="font-semibold text-charcoal-700">
                      {c.subNames.join(", ")}
                    </span>
                  </p>
                )}

                {c.notes && (
                  <p className="text-xs text-charcoal-600 bg-charcoal-50 rounded-xl p-2.5 border border-charcoal-100">
                    {c.notes}
                  </p>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-charcoal-100 text-xs">
                  <span className="text-charcoal-500">
                    {c.transactionCount}x sewa
                  </span>
                  <span className="font-bold text-sunset-600">
                    Total {formatRupiah(c.totalSpent)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal Detail & Edit CRM Pelanggan */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-charcoal-900">
                  Profil &amp; Riwayat Penyewa
                </h2>
                <p className="text-xs text-charcoal-500">{selected.whatsapp}</p>
              </div>
              <button
                onClick={() => setSelected(null)}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-charcoal-100 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <a
              href={`https://wa.me/${selected.whatsapp}`}
              target="_blank"
              rel="noreferrer"
              className="w-full min-h-[44px] rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold text-sm flex items-center justify-center gap-2"
            >
              <Phone className="w-4 h-4" />
              <span>Hubungi via WhatsApp</span>
            </a>

            <form onSubmit={saveCustomerUpdate} className="space-y-3">
              {saveError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-start gap-2">
                  <AlertOctagon className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{saveError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-charcoal-600 mb-1">
                  Nomor WhatsApp (Kunci Utama Profil)
                </label>
                <input
                  type="tel"
                  required
                  value={editWhatsapp}
                  onChange={(e) => setEditWhatsapp(e.target.value)}
                  placeholder="0858..."
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-charcoal-300 font-mono text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-charcoal-600 mb-1">
                  Nama Utama Profil
                </label>
                <input
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-charcoal-300"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-charcoal-600 mb-1.5">
                  Flag / Status Kepercayaan
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {FLAG_OPTIONS.map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setEditFlag(f)}
                      className={`min-h-[44px] px-3 rounded-xl text-xs font-bold border ${
                        editFlag === f
                          ? f === "BLACKLIST"
                            ? "bg-red-600 text-white border-red-600"
                            : "bg-charcoal-900 text-white border-charcoal-900"
                          : "bg-charcoal-50 text-charcoal-700 border-charcoal-200"
                      }`}
                    >
                      {CUSTOMER_FLAG_LABELS[f]}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-charcoal-600 mb-1">
                  Catatan Khusus (Muncul saat kasir input WA)
                </label>
                <textarea
                  rows={2}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Contoh: Pernah merusak frame tenda / selalu rapi"
                  className="w-full p-3 rounded-xl border border-charcoal-300"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full min-h-[46px] rounded-xl bg-charcoal-900 hover:bg-charcoal-800 text-white font-bold text-sm"
              >
                {saving ? "Menyimpan..." : "Simpan Status Pelanggan"}
              </button>
            </form>

            <div className="pt-3 border-t border-charcoal-200 space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-charcoal-500">
                Riwayat Transaksi ({selected.transactions.length})
              </h3>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {selected.transactions.map((tx) => (
                  <Link
                    key={tx.id}
                    href={`/transaksi/${tx.id}`}
                    className="block rounded-xl border border-charcoal-200 p-3 hover:border-sunset-400 text-xs space-y-1"
                  >
                    <div className="flex justify-between font-bold text-charcoal-900 gap-2">
                      <span>
                        {tx.invoiceCode}
                        {tx.renterName &&
                          tx.renterName.trim().toLowerCase() !==
                            selected.name.trim().toLowerCase() && (
                            <span className="ml-1.5 text-[11px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                              a.n. {tx.renterName}
                            </span>
                          )}
                      </span>
                      <span>{formatRupiah(tx.totalAmount)}</span>
                    </div>
                    <div className="flex justify-between text-charcoal-500">
                      <span>{formatDateShortID(tx.pickupAt)}</span>
                      <span>{STATUS_LABELS[tx.status]}</span>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
