import {
  formatDateTimeID,
  formatDurationBadge,
  formatRupiah,
  GUARANTEE_LABELS,
  STORE_INFO,
} from "./format";
import type { GuaranteeType } from "@prisma/client";

export interface ReceiptImageInput {
  invoiceCode: string;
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
    dailyPriceSnapshot: number;
    qty: number;
    subtotal: number;
    transactionBundleId?: string | null;
  }>;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let truncated = text;
  while (truncated.length > 1 && ctx.measureText(`${truncated}...`).width > maxWidth) {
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

export async function generateReceiptPngFile(
  tx: ReceiptImageInput
): Promise<{ file: File; blob: Blob }> {
  const width = 900;
  const padX = 56;
  const contentWidth = width - padX * 2;
  const standaloneItems = tx.items.filter((i) => !i.transactionBundleId);
  const lineCount = tx.bundles.length + standaloneItems.length;
  const extraFeesCount =
    (tx.lateFee > 0 ? 1 : 0) +
    (tx.damageFee > 0 ? 1 : 0) +
    (tx.cleaningFee > 0 ? 1 : 0) +
    (tx.discountAmount > 0 ? 1 : 0);

  // Hitung tinggi kanvas dengan buffer cukup besar agar tidak terpotong sebelum crop akhir
  const notesExtra = tx.notes ? Math.ceil(tx.notes.length / 45) * 28 + 56 : 0;
  const estimatedHeight =
    1250 +
    lineCount * 80 +
    extraFeesCount * 44 +
    notesExtra;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = estimatedHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas tidak didukung di browser ini.");

  // Background putih bersih
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, estimatedHeight);

  // Tepi perforasi halus atas & bawah (gaya struk rapi)
  ctx.fillStyle = "#e2e8f0";
  const toothW = 24;
  for (let x = 0; x < width; x += toothW) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + toothW / 2, 10);
    ctx.lineTo(x + toothW, 0);
    ctx.closePath();
    ctx.fill();
  }

  let y = 44;

  // Logo transparan di tengah
  const logoImg = await loadImage("/logo.png");
  if (logoImg) {
    const targetH = 148;
    const targetW = Math.round((logoImg.width / logoImg.height) * targetH);
    ctx.drawImage(logoImg, (width - targetW) / 2, y, targetW, targetH);
    y += targetH + 16;
  } else {
    y += 16;
  }

  const fontSans =
    '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

  // Header Nama Toko & Alamat
  ctx.fillStyle = "#0f172a";
  ctx.font = `700 32px ${fontSans}`;
  ctx.textAlign = "center";
  ctx.fillText(STORE_INFO.name, width / 2, y);
  y += 32;

  ctx.fillStyle = "#64748b";
  ctx.font = `500 20px ${fontSans}`;
  ctx.fillText(STORE_INFO.tagline, width / 2, y);
  y += 30;

  ctx.fillStyle = "#64748b";
  ctx.font = `400 18px ${fontSans}`;
  y = drawWrappedText(
    ctx,
    STORE_INFO.address,
    width / 2,
    y,
    contentWidth - 60,
    25,
    "center"
  );
  y += 14;

  const drawDivider = (dashed = false) => {
    ctx.save();
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1.5;
    if (dashed) ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(padX, y);
    ctx.lineTo(width - padX, y);
    ctx.stroke();
    ctx.restore();
    y += 28;
  };

  const drawKV = (label: string, val: string, bold = false) => {
    ctx.font = `400 20px ${fontSans}`;
    ctx.fillStyle = "#64748b";
    ctx.textAlign = "left";
    ctx.fillText(label, padX, y);

    ctx.font = `${bold ? "700" : "500"} 20px ${fontSans}`;
    ctx.fillStyle = "#0f172a";
    ctx.textAlign = "right";
    ctx.fillText(fitText(ctx, val, contentWidth - 190), width - padX, y);
    y += 32;
  };

  drawDivider(false);

  drawKV("No. Nota", tx.invoiceCode, true);
  drawKV("Penyewa", `${tx.customer.name} (${tx.customer.whatsapp})`, true);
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
  ctx.font = `700 18px ${fontSans}`;
  ctx.fillStyle = "#64748b";
  ctx.textAlign = "left";
  ctx.fillText("ITEM / PAKET", padX, y);
  ctx.textAlign = "right";
  ctx.fillText("QTY   TARIF", width - padX - 185, y);
  ctx.fillText("SUBTOTAL", width - padX, y);
  y += 28;

  // Rincian Paket
  for (const b of tx.bundles) {
    ctx.textAlign = "left";
    ctx.font = `600 21px ${fontSans}`;
    ctx.fillStyle = "#0f172a";
    ctx.fillText(fitText(ctx, b.bundleNameSnapshot, 410), padX, y);

    ctx.textAlign = "right";
    ctx.font = `400 19px ${fontSans}`;
    ctx.fillStyle = "#475569";
    ctx.fillText(
      `${b.qty} × ${formatRupiah(b.dailyPriceSnapshot)}`,
      width - padX - 185,
      y
    );

    ctx.font = `700 21px ${fontSans}`;
    ctx.fillStyle = "#0f172a";
    ctx.fillText(formatRupiah(b.subtotal), width - padX, y);
    y += 26;

    ctx.textAlign = "left";
    ctx.font = `400 17px ${fontSans}`;
    ctx.fillStyle = "#94a3b8";
    ctx.fillText(
      `Paket Bundling • ×${tx.priceMultiplier || 1} periode`,
      padX,
      y
    );
    y += 38;
  }

  // Rincian Item Satuan
  for (const item of standaloneItems) {
    const extra = [item.subCategorySnapshot, item.brandSnapshot]
      .filter(Boolean)
      .join(" • ");

    ctx.textAlign = "left";
    ctx.font = `600 21px ${fontSans}`;
    ctx.fillStyle = "#0f172a";
    ctx.fillText(fitText(ctx, item.itemNameSnapshot, 410), padX, y);

    ctx.textAlign = "right";
    ctx.font = `400 19px ${fontSans}`;
    ctx.fillStyle = "#475569";
    ctx.fillText(
      `${item.qty} × ${formatRupiah(item.dailyPriceSnapshot)}`,
      width - padX - 185,
      y
    );

    ctx.font = `700 21px ${fontSans}`;
    ctx.fillStyle = "#0f172a";
    ctx.fillText(formatRupiah(item.subtotal), width - padX, y);
    y += 26;

    ctx.textAlign = "left";
    ctx.font = `400 17px ${fontSans}`;
    ctx.fillStyle = "#94a3b8";
    ctx.fillText(
      `${extra ? `${extra} • ` : ""}×${tx.priceMultiplier || 1} tarif`,
      padX,
      y
    );
    y += 38;
  }

  drawDivider(true);

  drawKV("Subtotal Sewa", formatRupiah(tx.rentalSubtotal));
  if (tx.lateFee > 0) drawKV("Denda Keterlambatan", `+${formatRupiah(tx.lateFee)}`);
  if (tx.damageFee > 0) drawKV("Denda Kerusakan", `+${formatRupiah(tx.damageFee)}`);
  if (tx.cleaningFee > 0) drawKV("Biaya Cuci Kotor", `+${formatRupiah(tx.cleaningFee)}`);
  if (tx.discountAmount > 0) drawKV("Diskon", `-${formatRupiah(tx.discountAmount)}`);

  y += 6;
  ctx.font = `700 26px ${fontSans}`;
  ctx.fillStyle = "#0f172a";
  ctx.textAlign = "left";
  ctx.fillText("Total Tagihan", padX, y);
  ctx.textAlign = "right";
  ctx.fillText(formatRupiah(tx.totalAmount), width - padX, y);
  y += 36;

  drawKV("Sudah Dibayar", formatRupiah(tx.paidAmount));
  const remaining = Math.max(0, tx.totalAmount - tx.paidAmount);
  if (remaining > 0) {
    ctx.font = `700 22px ${fontSans}`;
    ctx.fillStyle = "#dc2626";
    ctx.textAlign = "left";
    ctx.fillText("Sisa Pembayaran", padX, y);
    ctx.textAlign = "right";
    ctx.fillText(formatRupiah(remaining), width - padX, y);
    y += 36;
  }

  y += 8;
  drawDivider(false);

  // Stamp Status Pembayaran yang bersih di tengah (tanpa badge operasional kasir)
  ctx.textAlign = "center";
  ctx.font = `800 30px ${fontSans}`;
  ctx.fillStyle = remaining === 0 ? "#15803d" : "#b45309";
  ctx.fillText(
    remaining === 0 ? "LUNAS" : `BELUM LUNAS • SISA ${formatRupiah(remaining)}`,
    width / 2,
    y
  );
  y += 38;

  if (tx.notes) {
    ctx.fillStyle = "#475569";
    ctx.font = `400 18px ${fontSans}`;
    y = drawWrappedText(
      ctx,
      `Catatan: ${tx.notes}`,
      width / 2,
      y,
      contentWidth,
      24,
      "center"
    );
    y += 12;
  }

  ctx.fillStyle = "#94a3b8";
  ctx.font = `400 17px ${fontSans}`;
  y = drawWrappedText(
    ctx,
    "Terima kasih telah menyewa di TKTDW ADVENTURE. Mohon cek kelengkapan alat & konfirmasi admin jika memperpanjang waktu sewa.",
    width / 2,
    y + 4,
    contentWidth,
    24,
    "center"
  );

  const finalHeight = y + 34;
  const finalCanvas = document.createElement("canvas");
  finalCanvas.width = width;
  finalCanvas.height = finalHeight;
  const fCtx = finalCanvas.getContext("2d")!;
  fCtx.drawImage(canvas, 0, 0, width, finalHeight, 0, 0, width, finalHeight);

  // Tepi perforasi bawah
  fCtx.fillStyle = "#e2e8f0";
  for (let x = 0; x < width; x += toothW) {
    fCtx.beginPath();
    fCtx.moveTo(x, finalHeight);
    fCtx.lineTo(x + toothW / 2, finalHeight - 10);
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

  const file = new File([blob], `Nota-${tx.invoiceCode}.png`, {
    type: "image/png",
  });

  return { file, blob };
}
