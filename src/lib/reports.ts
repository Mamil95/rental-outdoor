export const EXPENSE_CATEGORIES = [
  "Cuci / Laundry",
  "Perbaikan / Sparepart",
  "Gas / Consumable",
  "Kulakan / Tambah Alat",
  "Listrik / Tempat / Internet",
  "Operasional / Gaji",
  "Lainnya",
] as const;

export const EXPENSE_PAYMENT_METHODS = [
  "Tunai (Kasir)",
  "Transfer / QRIS",
] as const;

export const MONTH_NAMES_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
] as const;

export function getCurrentWibMonthYear(): { month: number; year: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());

  const year = Number(parts.find((p) => p.type === "year")?.value ?? new Date().getFullYear());
  const month = Number(parts.find((p) => p.type === "month")?.value ?? new Date().getMonth() + 1);
  return { month, year };
}

export function getTodayWibDateInput(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function toWibDateInputValue(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

export function parseWibDateInput(dateStr: string): Date | null {
  const trimmed = dateStr.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  const d = new Date(`${trimmed}T12:00:00.000+07:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function getWibMonthRange(
  rawMonth?: string | number | null,
  rawYear?: string | number | null
): {
  month: number;
  year: number;
  startUtc: Date;
  endExclusiveUtc: Date;
} {
  const current = getCurrentWibMonthYear();
  const parsedMonth = Number(rawMonth);
  const parsedYear = Number(rawYear);

  const month =
    Number.isInteger(parsedMonth) && parsedMonth >= 1 && parsedMonth <= 12
      ? parsedMonth
      : current.month;
  const year =
    Number.isInteger(parsedYear) && parsedYear >= 2020 && parsedYear <= 2100
      ? parsedYear
      : current.year;

  const pad = (n: number) => String(n).padStart(2, "0");
  const startUtc = new Date(`${year}-${pad(month)}-01T00:00:00.000+07:00`);

  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  const endExclusiveUtc = new Date(
    `${nextYear}-${pad(nextMonth)}-01T00:00:00.000+07:00`
  );

  return { month, year, startUtc, endExclusiveUtc };
}
