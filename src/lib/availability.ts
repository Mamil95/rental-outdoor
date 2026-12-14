import { ItemPricingType, Prisma, TransactionStatus } from "@prisma/client";
import { prisma } from "./prisma";

export interface ItemAvailability {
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
  dirtyBlocked: boolean;
  usableStock: number;
  bookedInRange: number;
  availableStock: number;
  description: string | null;
}

export interface BundleAvailability {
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

/**
 * Menghitung ketersediaan stok seluruh alat & paket bundling pada rentang tanggal [pickupAt, returnAt].
 * Mencegah double-booking sekaligus memperhitungkan alat yang masih berstatus SEDANG_DISEWA (termasuk jika overdue).
 */
export async function getAvailabilityForRange(
  pickupAt: Date,
  returnAt: Date,
  excludeTransactionId?: string
): Promise<{
  items: ItemAvailability[];
  bundles: BundleAvailability[];
}> {
  const now = new Date();

  const [items, bundles, activeTxItems] = await Promise.all([
    prisma.item.findMany({
      where: { isActive: true },
      include: { category: { select: { id: true, name: true, sortOrder: true } } },
      orderBy: [{ category: { sortOrder: "asc" } }, { subCategory: "asc" }, { name: "asc" }],
    }),
    prisma.bundle.findMany({
      where: { isActive: true },
      include: {
        bundleItems: {
          include: {
            item: {
              select: { id: true, name: true, isActive: true },
            },
          },
        },
      },
      orderBy: { name: "asc" },
    }),
    prisma.transactionItem.findMany({
      where: {
        pricingTypeSnapshot: { not: ItemPricingType.SALE },
        transaction: {
          id: excludeTransactionId ? { not: excludeTransactionId } : undefined,
          status: {
            in: [TransactionStatus.BOOKING, TransactionStatus.SEDANG_DISEWA],
          },
          pickupAt: { lt: returnAt },
        },
      },
      select: {
        itemId: true,
        qty: true,
        transaction: {
          select: {
            status: true,
            pickupAt: true,
            returnAt: true,
          },
        },
      },
    }),
  ]);

  const bookedByItem = new Map<string, number>();

  for (const row of activeTxItems) {
    const effectiveEnd =
      row.transaction.status === TransactionStatus.SEDANG_DISEWA &&
      row.transaction.returnAt.getTime() < now.getTime()
        ? now
        : row.transaction.returnAt;

    if (
      row.transaction.pickupAt.getTime() < returnAt.getTime() &&
      effectiveEnd.getTime() > pickupAt.getTime()
    ) {
      bookedByItem.set(
        row.itemId,
        (bookedByItem.get(row.itemId) ?? 0) + row.qty
      );
    }
  }

  const itemAvailabilityMap = new Map<string, number>();
  // Opsi B: Belum Dicuci menahan stok jika diambil < 48 jam dari sekarang; Rusak selalu menahan semua tanggal
  const isNearTerm = pickupAt.getTime() - now.getTime() < 48 * 60 * 60 * 1000;

  const itemResults: ItemAvailability[] = items.map((item) => {
    const isSale = item.pricingType === ItemPricingType.SALE;
    const blockedByCondition = isSale
      ? item.damagedStock
      : item.damagedStock + (isNearTerm ? item.dirtyStock : 0);
    const usableStock = Math.max(0, item.totalStock - blockedByCondition);
    const bookedInRange = isSale ? 0 : bookedByItem.get(item.id) ?? 0;
    const availableStock = Math.max(0, usableStock - bookedInRange);
    itemAvailabilityMap.set(item.id, availableStock);

    return {
      id: item.id,
      name: item.name,
      sku: item.sku,
      categoryId: item.categoryId,
      categoryName: item.category.name,
      subCategory: item.subCategory,
      brand: item.brand,
      pricingType: item.pricingType,
      dailyPrice: item.dailyPrice,
      totalStock: item.totalStock,
      dirtyStock: item.dirtyStock,
      damagedStock: item.damagedStock,
      dirtyBlocked: !isSale && isNearTerm && item.dirtyStock > 0,
      usableStock,
      bookedInRange,
      availableStock,
      description: item.description,
    };
  });

  const bundleResults: BundleAvailability[] = bundles.map((bundle) => {
    if (bundle.bundleItems.length === 0) {
      return {
        id: bundle.id,
        name: bundle.name,
        description: bundle.description,
        dailyPrice: bundle.dailyPrice,
        availableQty: 0,
        components: [],
      };
    }

    let minAvailable = Infinity;
    const components = bundle.bundleItems.map((bi) => {
      const itemAvail = bi.item.isActive
        ? itemAvailabilityMap.get(bi.itemId) ?? 0
        : 0;
      const possibleBundles =
        bi.qty > 0 ? Math.floor(itemAvail / bi.qty) : 0;
      if (possibleBundles < minAvailable) {
        minAvailable = possibleBundles;
      }
      return {
        itemId: bi.itemId,
        itemName: bi.item.name,
        qtyPerBundle: bi.qty,
        itemAvailableStock: itemAvail,
      };
    });

    return {
      id: bundle.id,
      name: bundle.name,
      description: bundle.description,
      dailyPrice: bundle.dailyPrice,
      availableQty: Number.isFinite(minAvailable) ? Math.max(0, minAvailable) : 0,
      components,
    };
  });

  return {
    items: itemResults,
    bundles: bundleResults,
  };
}

/**
 * Validasi stok secara atomik di dalam Prisma transaction sebelum menyimpan transaksi sewa baru.
 */
export async function validateAndLockStockInTx(
  tx: Prisma.TransactionClient,
  params: {
    pickupAt: Date;
    returnAt: Date;
    requiredByItemId: Map<string, number>;
    excludeTransactionId?: string;
  }
): Promise<void> {
  const { pickupAt, returnAt, requiredByItemId, excludeTransactionId } = params;
  const itemIds = Array.from(requiredByItemId.keys());
  if (itemIds.length === 0) {
    throw new Error("Minimal pilih 1 alat atau paket bundling.");
  }

  // Lock baris item di MySQL/TiDB untuk mencegah race condition double-booking
  await tx.$queryRaw`
    SELECT \`id\` FROM \`items\` WHERE \`id\` IN (${Prisma.join(itemIds)}) FOR UPDATE
  `;

  const items = await tx.item.findMany({
    where: { id: { in: itemIds } },
    select: {
      id: true,
      name: true,
      pricingType: true,
      totalStock: true,
      dirtyStock: true,
      damagedStock: true,
      isActive: true,
    },
  });

  const itemMap = new Map(items.map((i) => [i.id, i]));
  const now = new Date();

  const overlappingRows = await tx.transactionItem.findMany({
    where: {
      itemId: { in: itemIds },
      pricingTypeSnapshot: { not: ItemPricingType.SALE },
      transaction: {
        id: excludeTransactionId ? { not: excludeTransactionId } : undefined,
        status: {
          in: [TransactionStatus.BOOKING, TransactionStatus.SEDANG_DISEWA],
        },
        pickupAt: { lt: returnAt },
      },
    },
    select: {
      itemId: true,
      qty: true,
      transaction: {
        select: {
          status: true,
          pickupAt: true,
          returnAt: true,
        },
      },
    },
  });

  const bookedByItem = new Map<string, number>();
  for (const row of overlappingRows) {
    const effectiveEnd =
      row.transaction.status === TransactionStatus.SEDANG_DISEWA &&
      row.transaction.returnAt.getTime() < now.getTime()
        ? now
        : row.transaction.returnAt;

    if (
      row.transaction.pickupAt.getTime() < returnAt.getTime() &&
      effectiveEnd.getTime() > pickupAt.getTime()
    ) {
      bookedByItem.set(
        row.itemId,
        (bookedByItem.get(row.itemId) ?? 0) + row.qty
      );
    }
  }

  const isNearTerm = pickupAt.getTime() - now.getTime() < 48 * 60 * 60 * 1000;

  for (const [itemId, neededQty] of requiredByItemId.entries()) {
    const item = itemMap.get(itemId);
    if (!item || !item.isActive) {
      throw new Error("Salah satu alat yang dipilih tidak ditemukan atau nonaktif.");
    }
    const isSale = item.pricingType === ItemPricingType.SALE;
    const blockedByCondition = isSale
      ? item.damagedStock
      : item.damagedStock + (isNearTerm ? item.dirtyStock : 0);
    const usable = Math.max(0, item.totalStock - blockedByCondition);
    const booked = isSale ? 0 : bookedByItem.get(itemId) ?? 0;
    const available = Math.max(0, usable - booked);

    if (neededQty > available) {
      const notes: string[] = [];
      if (!isSale && isNearTerm && item.dirtyStock > 0) {
        notes.push(`belum dicuci ${item.dirtyStock}`);
      }
      if (item.damagedStock > 0) {
        notes.push(`rusak ${item.damagedStock}`);
      }
      const extraInfo = notes.length > 0 ? `, ${notes.join(", ")}` : "";
      throw new Error(
        `Stok "${item.name}" tidak mencukupi (dibutuhkan ${neededQty}, tersedia ${available}${extraInfo}).`
      );
    }

    // Barang jual / refill langsung memotong total stok fisik secara permanen
    if (isSale && neededQty > 0) {
      await tx.item.update({
        where: { id: itemId },
        data: { totalStock: { decrement: neededQty } },
      });
    }
  }
}
