import {
  formatDateTimeID,
  formatDateTimeWIB,
  formatDurationBadge,
  formatRupiah,
  formatStoreWhatsappDisplay,
  GUARANTEE_LABELS,
  STORE_INFO,
} from "./format";
import type { GuaranteeType, ItemPricingType } from "@prisma/client";

export interface ReceiptImageInput {
  invoiceCode: string;
  renterName?: string | null;
  createdAt: string | Date;
  pickupAt: string | Date;
  returnAt: string | Date;
  durationHours: number;
  priceMultiplier: number;
  guaranteeType: GuaranteeType;
  guaranteeNote?: string | null;
  rentalSubtotal: number;
  paidAmount: number;
  lateFee: number;
  damageFee: number;
  cleaningFee: number;
  discountAmount: number;
  totalAmount: number;
  notes?: string | null;
  customer: {
    name: string;
    whatsapp: string;
  };
  bundles: Array<{
    bundleNameSnapshot: string;
    dailyPriceSnapshot: number;
    qty: number;
    subtotal: number;
  }>;
  items: Array<{
    itemNameSnapshot: string;
    subCategorySnapshot?: string | null;
    brandSnapshot?: string | null;
    pricingTypeSnapshot?: ItemPricingType | null;
    dailyPriceSnapshot: number;
    qty: number;
    subtotal: number;
    transactionBundleId?: string | null;
  }>;
}

let cachedLogoPromise: Promise<HTMLImageElement | null> | null = null;

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export function preloadReceiptLogo(): Promise<HTMLImageElement | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (!cachedLogoPromise) {
    cachedLogoPromise = loadImage("/logo.png");
  }
  return cachedLogoPromise;
}

function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let truncated = text;
  while (
    truncated.length > 1 &&
    ctx.measureText(`${truncated}...`).width > maxWidth
  ) {
    truncated = truncated.slice(0, -1);
  }
  return `${truncated}...`;
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  align: CanvasTextAlign = "center"
): number {
  ctx.textAlign = align;
  const words = text.split(" ");
  let line = "";
  let curY = y;

  for (let i = 0; i < words.length; i++) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, x, curY);
      line = words[i];
      curY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, curY);
    curY += lineHeight;
  }
  return curY;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export async function generateReceiptPngBlob(
  tx: ReceiptImageInput
): Promise<Blob> {
  const width = 800;
  const padX = 48;
  const contentWidth = width - padX * 2;
  const standaloneItems = tx.items.filter((i) => !i.transactionBundleId);
  const lineCount = tx.bundles.length + standaloneItems.length;
  const totalUnits =
    tx.bundles.reduce((s, b) => s + b.qty, 0) +
    standaloneItems.reduce((s, i) => s + i.qty, 0);
  const extraFeesCount =
    (tx.lateFee > 0 ? 1 : 0) +
    (tx.damageFee > 0 ? 1 : 0) +
    (tx.cleaningFee > 0 ? 1 : 0) +
    (tx.discountAmount > 0 ? 1 : 0);

  const notesExtra = tx.notes ? Math.ceil(tx.notes.length / 45) * 26 + 56 : 0;
  const estimatedHeight =
    1340 + lineCount * 76 + extraFeesCount * 42 + notesExtra;

  // Gunakan pixelRatio: 3 (dengan batas aman 15jt piksel agar tidak pernah melebihi batas canvas iOS Safari)
  const pixelRatio = Math.min(
    3,
    Math.max(1.5, Math.floor(Math.sqrt(15_000_000 / (width * estimatedHeight)) * 10) / 10)
  );

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * pixelRatio);
  canvas.height = Math.round(estimatedHeight * pixelRatio);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas tidak didukung di browser ini.");

  ctx.scale(pixelRatio, pixelRatio);

  // Background putih bersih
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, estimatedHeight);

  // Tepi perforasi halus atas
  ctx.fillStyle = "#cbd5e1";
  const toothW = 22;
  for (let x = 0; x < width; x += toothW) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + toothW / 2, 9);
    ctx.lineTo(x + toothW, 0);
    ctx.closePath();
    ctx.fill();
  }

  let y = 42;

  // Logo transparan di tengah dengan jarak aman di bawahnya
  const logoImg = await preloadReceiptLogo();
  if (logoImg) {
    const targetH = 136;
    const targetW = Math.round((logoImg.width / logoImg.height) * targetH);
    ctx.drawImage(logoImg, (width - targetW) / 2, y, targetW, targetH);
    y += targetH + 36;
  } else {
    y += 18;
  }

  const fontSans =
    '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

  // Header Nama Toko, Tagline, Alamat & WA Toko
  ctx.fillStyle = "#0f172a";
  ctx.font = `800 30px ${fontSans}`;
  ctx.textAlign = "center";
  ctx.fillText(STORE_INFO.name, width / 2, y);
  y += 28;

  ctx.fillStyle = "#4B5563";
  ctx.font = `600 18px ${fontSans}`;
  ctx.fillText(STORE_INFO.tagline, width / 2, y);
  y += 26;

  ctx.fillStyle = "#4B5563";
  ctx.font = `500 17px ${fontSans}`;
  y = drawWrappedText(
    ctx,
    STORE_INFO.address,
    width / 2,
    y,
    contentWidth - 40,
    23,
    "center"
  );

  ctx.fillStyle = "#111827";
  ctx.font = `700 17px ${fontSans}`;
  ctx.textAlign = "center";
  ctx.fillText(
    `WA: ${formatStoreWhatsappDisplay(STORE_INFO.phone)}`,
    width / 2,
    y + 2
  );
  y += 26;

  const drawDivider = (dashed = false) => {
    ctx.save();
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 1.5;
    if (dashed) ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.moveTo(padX, y);
    ctx.lineTo(width - padX, y);
    ctx.stroke();
    ctx.restore();
    y += 26;
  };

  const drawKV = (label: string, val: string, bold = false) => {
    ctx.font = `500 18px ${fontSans}`;
    ctx.fillStyle = "#4B5563";
    ctx.textAlign = "left";
    ctx.fillText(label, padX, y);

    ctx.font = `${bold ? "700" : "600"} 18px ${fontSans}`;
    ctx.fillStyle = "#111827";
    ctx.textAlign = "right";
    ctx.fillText(fitText(ctx, val, contentWidth - 175), width - padX, y);
    y += 30;
  };

  drawDivider(false);

  const displayName = tx.renterName?.trim() || tx.customer.name;
  drawKV("No. Nota", tx.invoiceCode, true);
  drawKV("Tgl Cetak", formatDateTimeWIB(tx.createdAt));
  drawKV("Penyewa", `${displayName} (${tx.customer.whatsapp})`, true);
  drawKV(
    "Jaminan",
    `${GUARANTEE_LABELS[tx.guaranteeType]}${
      tx.guaranteeNote ? ` • ${tx.guaranteeNote}` : ""
    }`
  );
  drawKV("Ambil Alat", formatDateTimeID(tx.pickupAt));
  drawKV("Jadwal Kembali", formatDateTimeID(tx.returnAt));
  drawKV(
    "Durasi",
    formatDurationBadge(tx.durationHours || 36, tx.priceMultiplier || 1),
    true
  );

  y += 4;
  drawDivider(true);

  // Header kolom item
  ctx.font = `700 16px ${fontSans}`;
  ctx.fillStyle = "#4B5563";
  ctx.textAlign = "left";
  ctx.fillText("ITEM / PAKET", padX, y);
  ctx.textAlign = "right";
  ctx.fillText("QTY   TARIF", width - padX - 165, y);
  ctx.fillText("SUBTOTAL", width - padX, y);
  y += 26;

  // Rincian Paket
  for (const b of tx.bundles) {
    ctx.textAlign = "left";
    ctx.font = `700 19px ${fontSans}`;
    ctx.fillStyle = "#111827";
    ctx.fillText(fitText(ctx, b.bundleNameSnapshot, 360), padX, y);

    ctx.textAlign = "right";
    ctx.font = `500 17px ${fontSans}`;
    ctx.fillStyle = "#374151";
    ctx.fillText(
      `${b.qty} × ${formatRupiah(b.dailyPriceSnapshot)}`,
      width - padX - 165,
      y
    );

    ctx.font = `700 19px ${fontSans}`;
    ctx.fillStyle = "#111827";
    ctx.fillText(formatRupiah(b.subtotal), width - padX, y);
    y += 24;

    ctx.textAlign = "left";
    ctx.font = `500 16px ${fontSans}`;
    ctx.fillStyle = "#4B5563";
    ctx.fillText(
      `Paket Bundling • ×${tx.priceMultiplier || 1} periode`,
      padX,
      y
    );
    y += 34;
  }

  // Rincian Item Satuan
  for (const item of standaloneItems) {
    const extra = [item.subCategorySnapshot, item.brandSnapshot]
      .filter(Boolean)
      .join(" • ");

    ctx.textAlign = "left";
    ctx.font = `700 19px ${fontSans}`;
    ctx.fillStyle = "#111827";
    ctx.fillText(fitText(ctx, item.itemNameSnapshot, 360), padX, y);

    ctx.textAlign = "right";
    ctx.font = `500 17px ${fontSans}`;
    ctx.fillStyle = "#374151";
    ctx.fillText(
      `${item.qty} × ${formatRupiah(item.dailyPriceSnapshot)}`,
      width - padX - 165,
      y
    );

    ctx.font = `700 19px ${fontSans}`;
    ctx.fillStyle = "#111827";
    ctx.fillText(formatRupiah(item.subtotal), width - padX, y);
    y += 24;

    ctx.textAlign = "left";
    ctx.font = `500 16px ${fontSans}`;
    ctx.fillStyle = "#4B5563";
    const rateLabel =
      item.pricingTypeSnapshot === "SALE"
        ? "Barang Jual (×1)"
        : item.pricingTypeSnapshot === "RENTAL_FLAT"
        ? "Sewa Tarif Flat (×1)"
        : `×${tx.priceMultiplier || 1} tarif`;
    ctx.fillText(
      `${extra ? `${extra} • ` : ""}${rateLabel}`,
      padX,
      y
    );
    y += 34;
  }

  drawDivider(true);

  drawKV("Total Alat", `${lineCount} item (${totalUnits} unit)`, true);
  drawKV("Subtotal Sewa", formatRupiah(tx.rentalSubtotal));
  if (tx.lateFee > 0) drawKV("Denda Keterlambatan", `+${formatRupiah(tx.lateFee)}`);
  if (tx.damageFee > 0) drawKV("Denda Kerusakan", `+${formatRupiah(tx.damageFee)}`);
  if (tx.cleaningFee > 0) drawKV("Biaya Cuci Kotor", `+${formatRupiah(tx.cleaningFee)}`);
  if (tx.discountAmount > 0) drawKV("Diskon", `-${formatRupiah(tx.discountAmount)}`);

  y += 6;
  ctx.font = `800 24px ${fontSans}`;
  ctx.fillStyle = "#0f172a";
  ctx.textAlign = "left";
  ctx.fillText("Total Tagihan", padX, y);
  ctx.textAlign = "right";
  ctx.fillText(formatRupiah(tx.totalAmount), width - padX, y);
  y += 34;

  drawKV("Sudah Dibayar", formatRupiah(tx.paidAmount));
  const remaining = Math.max(0, tx.totalAmount - tx.paidAmount);
  if (remaining > 0) {
    ctx.font = `700 20px ${fontSans}`;
    ctx.fillStyle = "#b91c1c";
    ctx.textAlign = "left";
    ctx.fillText("Sisa Pembayaran", padX, y);
    ctx.textAlign = "right";
    ctx.fillText(formatRupiah(remaining), width - padX, y);
    y += 32;
  }

  y += 8;
  drawDivider(false);

  // Stamp Status Pembayaran tegas dengan border agar tetap jelas saat cetak hitam-putih
  const stampText =
    remaining === 0
      ? "LUNAS"
      : `BELUM LUNAS • SISA ${formatRupiah(remaining)}`;
  ctx.font = `800 23px ${fontSans}`;
  const textWidth = ctx.measureText(stampText).width;
  const boxW = Math.min(contentWidth, textWidth + 56);
  const boxH = 52;
  const boxX = (width - boxW) / 2;
  const boxY = y - 6;

  ctx.save();
  drawRoundedRectPath(ctx, boxX, boxY, boxW, boxH, 10);
  ctx.fillStyle = remaining === 0 ? "#f0fdf4" : "#fffbeb";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = remaining === 0 ? "#15803d" : "#b45309";
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = remaining === 0 ? "#15803d" : "#b45309";
  ctx.fillText(stampText, width / 2, boxY + boxH / 2 + 1);
  ctx.restore();

  y = boxY + boxH + 26;

  if (tx.notes) {
    ctx.fillStyle = "#374151";
    ctx.font = `500 17px ${fontSans}`;
    y = drawWrappedText(
      ctx,
      `Catatan: ${tx.notes}`,
      width / 2,
      y,
      contentWidth,
      23,
      "center"
    );
    y += 10;
  }

  ctx.fillStyle = "#4B5563";
  ctx.font = `500 16px ${fontSans}`;
  y = drawWrappedText(
    ctx,
    "Terima kasih telah menyewa di TKTDW ADVENTURE. Mohon cek kelengkapan alat & konfirmasi admin jika memperpanjang waktu sewa.",
    width / 2,
    y + 2,
    contentWidth,
    22,
    "center"
  );

  const finalHeight = y + 32;
  const finalCanvas = document.createElement("canvas");
  finalCanvas.width = Math.round(width * pixelRatio);
  finalCanvas.height = Math.round(finalHeight * pixelRatio);
  const fCtx = finalCanvas.getContext("2d")!;
  fCtx.drawImage(
    canvas,
    0,
    0,
    finalCanvas.width,
    finalCanvas.height,
    0,
    0,
    finalCanvas.width,
    finalCanvas.height
  );

  // Tepi perforasi bawah
  fCtx.scale(pixelRatio, pixelRatio);
  fCtx.fillStyle = "#cbd5e1";
  for (let x = 0; x < width; x += toothW) {
    fCtx.beginPath();
    fCtx.moveTo(x, finalHeight);
    fCtx.lineTo(x + toothW / 2, finalHeight - 9);
    fCtx.lineTo(x + toothW, finalHeight);
    fCtx.closePath();
    fCtx.fill();
  }

  const blob: Blob = await new Promise((resolve, reject) => {
    finalCanvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error("Gagal membuat gambar nota."));
    }, "image/png");
  });

  return blob;
}

export async function generateReceiptPngFile(
  tx: ReceiptImageInput
): Promise<{ file: File; blob: Blob }> {
  const blob = await generateReceiptPngBlob(tx);
  const file = new File([blob], `Nota-${tx.invoiceCode}.png`, {
    type: "image/png",
  });
  return { file, blob };
}
