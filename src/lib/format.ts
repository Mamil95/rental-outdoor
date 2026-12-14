import type {
  CustomerFlag,
  GuaranteeType,
  ItemPricingType,
  PaymentStatus,
  ReturnCondition,
  TransactionStatus,
} from "@prisma/client";

export const STORE_INFO = {
  name: process.env.NEXT_PUBLIC_STORE_NAME || "TKTDW ADVENTURE",
  tagline: process.env.NEXT_PUBLIC_STORE_TAGLINE || "Rental Outdoor • Go & Fun",
  address:
    process.env.NEXT_PUBLIC_STORE_ADDRESS ||
    "Semawung, Sedayu, Muntilan, Magelang, Jawa Tengah",
  phone: process.env.NEXT_PUBLIC_STORE_PHONE || "0858-7082-7329",
  instagram: process.env.NEXT_PUBLIC_STORE_INSTAGRAM || "@tktdw.adventure",
};

export function formatStoreWhatsappDisplay(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "0858-7082-7329";
  if (trimmed.includes("-")) return trimmed;
  const digits = trimmed.replace(/\D/g, "");
  const local = digits.startsWith("62") ? `0${digits.slice(2)}` : digits;
  if (local.length >= 10 && local.length <= 13) {
    return `${local.slice(0, 4)}-${local.slice(4, 8)}-${local.slice(8)}`;
  }
  return trimmed;
}

export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatDateTimeID(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function formatDateTimeWIB(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  const formatted = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
  return `${formatted} WIB`;
}

export function formatDateTimeCsvWIB(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const get = (type: string) =>
    parts.find((p) => p.type === type)?.value ?? "00";
  const hr = get("hour") === "24" ? "00" : get("hour");
  return `${get("year")}-${get("month")}-${get("day")} ${hr}:${get("minute")}`;
}

export type DerivedPaymentStatus = "LUNAS" | "DP" | "BELUM_BAYAR";

export function derivePaymentInfo(
  paidAmount: number,
  totalAmount: number
): { status: DerivedPaymentStatus; label: string; shortLabel: string } {
  if (paidAmount >= totalAmount) {
    return { status: "LUNAS", label: "Lunas", shortLabel: "Lunas" };
  }
  if (paidAmount > 0 && paidAmount < totalAmount) {
    return { status: "DP", label: "DP (Uang Muka)", shortLabel: "DP" };
  }
  return {
    status: "BELUM_BAYAR",
    label: "Belum Bayar",
    shortLabel: "Belum Bayar",
  };
}

export function formatDateShortID(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function toLocalDatetimeInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * Normalisasi nomor WhatsApp Indonesia ke format 628xxx
 */
export function normalizeWhatsapp(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("62")) return digits;
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  if (digits.startsWith("8")) return `62${digits}`;
  return digits;
}

/**
 * Sistem Perhitungan TKTDW ADVENTURE:
 * - 1 Periode dasar = 36 jam (1,5 hari) -> bayar 100% (1.0x)
 * - Setiap kelipatan 36 jam berikutnya -> tambah 50% (+0.5x)
 *   Contoh: 36 jam = 1.0x (100%), 72 jam = 1.5x (150%), 108 jam = 2.0x (200%)
 */
export function calculateRentalPeriods(
  pickupAt: Date,
  returnAt: Date
): {
  durationHours: number;
  periods: number;
  priceMultiplier: number;
} {
  const diffMs = returnAt.getTime() - pickupAt.getTime();
  if (diffMs <= 0) {
    return { durationHours: 36, periods: 1, priceMultiplier: 1 };
  }
  const exactHours = diffMs / (1000 * 60 * 60);
  const durationHours = Math.max(1, Math.round(exactHours));
  const periods = Math.max(1, Math.ceil(exactHours / 36));
  const priceMultiplier = 1 + (periods - 1) * 0.5;
  return { durationHours, periods, priceMultiplier };
}

export function formatDurationBadge(
  durationHours: number,
  priceMultiplier: number
): string {
  const pct = Math.round(priceMultiplier * 100);
  return `${durationHours} Jam (${pct}% tarif)`;
}

export const GUARANTEE_LABELS: Record<GuaranteeType, string> = {
  KTP: "KTP",
  SIM: "SIM",
  KARTU_PELAJAR: "Kartu Pelajar",
  KTM: "KTM",
  DEPOSIT_UANG: "Deposit Uang",
};

export const STATUS_LABELS: Record<TransactionStatus, string> = {
  BOOKING: "Booking",
  SEDANG_DISEWA: "Sedang Disewa",
  SELESAI: "Selesai",
  DIBATALKAN: "Dibatalkan",
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  DP: "DP (Uang Muka)",
  LUNAS: "Lunas",
};

export const CUSTOMER_FLAG_LABELS: Record<CustomerFlag, string> = {
  NORMAL: "Normal",
  AMAN_LANGGANAN: "Aman / Langganan",
  SERING_TELAT: "Sering Telat",
  BLACKLIST: "Blacklist",
};

export const CONDITION_LABELS: Record<ReturnCondition, string> = {
  BAIK: "Baik / Lengkap",
  KOTOR: "Kotor Berlebih",
  RUSAK: "Rusak",
  HILANG: "Hilang",
};

export const ITEM_PRICING_LABELS: Record<ItemPricingType, string> = {
  RENTAL_DURATION: "Sewa per 36 Jam",
  RENTAL_FLAT: "Sewa Tarif Flat",
  SALE: "Barang Jual / Refill",
};
