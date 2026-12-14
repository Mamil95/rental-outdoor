import {
  formatDateTimeID,
  formatDurationBadge,
  formatRupiah,
  GUARANTEE_LABELS,
  normalizeWhatsapp,
  PAYMENT_STATUS_LABELS,
  STATUS_LABELS,
  STORE_INFO,
} from "./format";

export { normalizeWhatsapp };
import type {
  GuaranteeType,
  ItemPricingType,
  PaymentStatus,
  TransactionStatus,
} from "@prisma/client";

export interface ReceiptData {
  invoiceCode: string;
  customerName: string;
  customerWhatsapp: string;
  pickupAt: Date | string;
  returnAt: Date | string;
  durationHours: number;
  durationDays: number;
  priceMultiplier: number;
  guaranteeType: GuaranteeType;
  guaranteeNote?: string | null;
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
  notes?: string | null;
  bundles: Array<{
    bundleNameSnapshot: string;
    qty: number;
    dailyPriceSnapshot: number;
    subtotal: number;
  }>;
  items: Array<{
    itemNameSnapshot: string;
    subCategorySnapshot?: string | null;
    brandSnapshot?: string | null;
    pricingTypeSnapshot?: ItemPricingType | null;
    qty: number;
    dailyPriceSnapshot: number;
    subtotal: number;
    transactionBundleId?: string | null;
  }>;
}

export function buildWhatsAppReceiptUrl(tx: ReceiptData): string {
  const standaloneItems = tx.items.filter((i) => !i.transactionBundleId);
  const remaining = Math.max(0, tx.totalAmount - tx.paidAmount);

  const lines: string[] = [
    `*${STORE_INFO.name.toUpperCase()}*`,
    `${STORE_INFO.tagline}`,
    `${STORE_INFO.address}`,
    `━━━━━━━━━━━━━━━━━━━━━━`,
    `No. Nota : *${tx.invoiceCode}*`,
    `Penyewa  : *${tx.customerName}* (${tx.customerWhatsapp})`,
    `Status   : *${STATUS_LABELS[tx.status]}*`,
    ``,
    `*JADWAL SEWA*`,
    `• Durasi  : ${formatDurationBadge(tx.durationHours, tx.priceMultiplier)}`,
    `• Ambil   : ${formatDateTimeID(tx.pickupAt)}`,
    `• Kembali : ${formatDateTimeID(tx.returnAt)}`,
    `• Jaminan : ${GUARANTEE_LABELS[tx.guaranteeType]}${
      tx.guaranteeNote ? ` (${tx.guaranteeNote})` : ""
    }`,
    ``,
    `*RINCIAN ALAT / PAKET*`,
  ];

  for (const b of tx.bundles) {
    lines.push(
      `▪ ${b.qty}x ${b.bundleNameSnapshot}`,
      `   ${formatRupiah(b.dailyPriceSnapshot)}/36j × ${tx.priceMultiplier} = *${formatRupiah(b.subtotal)}*`
    );
  }
  for (const item of standaloneItems) {
    const labelExtra = [item.subCategorySnapshot, item.brandSnapshot]
      .filter(Boolean)
      .join(" • ");
    const rateInfo =
      item.pricingTypeSnapshot === "SALE"
        ? `${formatRupiah(item.dailyPriceSnapshot)}/pcs (beli)`
        : item.pricingTypeSnapshot === "RENTAL_FLAT"
        ? `${formatRupiah(item.dailyPriceSnapshot)}/flat`
        : `${formatRupiah(item.dailyPriceSnapshot)}/36j × ${tx.priceMultiplier}`;
    lines.push(
      `▪ ${item.qty}x ${item.itemNameSnapshot}${
        labelExtra ? ` (${labelExtra})` : ""
      }`,
      `   ${rateInfo} = *${formatRupiah(item.subtotal)}*`
    );
  }

  lines.push(`━━━━━━━━━━━━━━━━━━━━━━`);
  lines.push(`*RINGKASAN PEMBAYARAN*`);
  lines.push(`• Subtotal Sewa : ${formatRupiah(tx.rentalSubtotal)}`);
  if (tx.lateFee > 0) {
    lines.push(`• Denda Telat   : +${formatRupiah(tx.lateFee)}`);
  }
  if (tx.damageFee > 0) {
    lines.push(`• Denda Rusak   : +${formatRupiah(tx.damageFee)}`);
  }
  if (tx.cleaningFee > 0) {
    lines.push(`• Biaya Cuci    : +${formatRupiah(tx.cleaningFee)}`);
  }
  if (tx.discountAmount > 0) {
    lines.push(`• Diskon        : -${formatRupiah(tx.discountAmount)}`);
  }
  lines.push(`• Total Tagihan : *${formatRupiah(tx.totalAmount)}*`);
  lines.push(
    `• Sudah Bayar   : ${formatRupiah(tx.paidAmount)} (${
      PAYMENT_STATUS_LABELS[tx.paymentStatus]
    })`
  );
  lines.push(
    `• *Sisa Tagihan : ${
      remaining === 0 ? "LUNAS (Rp 0)" : formatRupiah(remaining)
    }*`
  );

  if (tx.notes) {
    lines.push(``, `Catatan: _${tx.notes}_`);
  }

  lines.push(
    `━━━━━━━━━━━━━━━━━━━━━━`,
    `Mohon jaga kelengkapan & kebersihan alat. Keterlambatan/perpanjangan harap konfirmasi admin terlebih dahulu.`,
    `Terima kasih telah menyewa di *${STORE_INFO.name}*! ⛰️`
  );

  const message = encodeURIComponent(lines.join("\n"));
  const targetPhone = normalizeWhatsapp(tx.customerWhatsapp);
  return `https://wa.me/${targetPhone}?text=${message}`;
}
