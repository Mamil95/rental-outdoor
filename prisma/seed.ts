import {
  PrismaClient,
  UserRole,
  CustomerFlag,
  GuaranteeType,
  TransactionStatus,
  PaymentStatus,
} from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("Memulai seed database TKTDW ADVENTURE POS...");

  // 1. Seed Admin & Kasir
  const adminPasswordHash = await bcrypt.hash("admin123", 10);
  const kasirPasswordHash = await bcrypt.hash("kasir123", 10);

  const admin = await prisma.user.upsert({
    where: { username: "admin" },
    update: {},
    create: {
      username: "admin",
      email: "admin@tktdw.local",
      name: "Owner TKTDW Adventure",
      passwordHash: adminPasswordHash,
      role: UserRole.OWNER,
    },
  });

  await prisma.user.upsert({
    where: { username: "kasir" },
    update: {},
    create: {
      username: "kasir",
      email: "kasir@tktdw.local",
      name: "Staf Kasir 1",
      passwordHash: kasirPasswordHash,
      role: UserRole.KASIR,
    },
  });

  // 2. Seed Kategori Dinamis
  const categoryNames = [
    "Tenda",
    "Tas / Carrier",
    "Alat Tidur",
    "Alat Masak",
    "Penerangan",
    "Sepatu / Apparel",
    "Lainnya",
  ];

  const catMap: Record<string, string> = {};
  for (let idx = 0; idx < categoryNames.length; idx++) {
    const name = categoryNames[idx];
    const cat = await prisma.category.upsert({
      where: { name },
      update: { sortOrder: idx },
      create: { name, sortOrder: idx },
    });
    catMap[name] = cat.id;
  }

  // 3. Seed Alat Outdoor (dengan Sub-Kategori & Merk opsional, tarif dasar per 36 jam)
  const itemsSeed = [
    {
      sku: "TND-201",
      name: "Tenda Dome Kap. 2 Orang",
      categoryId: catMap["Tenda"],
      subCategory: "Kap. 2 Orang",
      brand: "Tendaki",
      dailyPrice: 35000,
      totalStock: 6,
      maintenanceStock: 1,
      description: "Double layer, frame alloy, pasak & guyline lengkap.",
    },
    {
      sku: "TND-202",
      name: "Tenda Ultralight Kap. 2 Orang",
      categoryId: catMap["Tenda"],
      subCategory: "Kap. 2 Orang",
      brand: "Naturehike",
      dailyPrice: 50000,
      totalStock: 4,
      maintenanceStock: 0,
      description: "Cloud Up 2 ultralight waterproof PU4000mm.",
    },
    {
      sku: "TND-401",
      name: "Tenda Dome Kap. 4 Orang",
      categoryId: catMap["Tenda"],
      subCategory: "Kap. 4 Orang",
      brand: "Tendaki",
      dailyPrice: 55000,
      totalStock: 6,
      maintenanceStock: 0,
      description: "Kapasitas 4 orang dewasa, teras luas untuk taruh carrier.",
    },
    {
      sku: "TND-402",
      name: "Tenda Dome Kap. 4 Orang",
      categoryId: catMap["Tenda"],
      subCategory: "Kap. 4 Orang",
      brand: "Eiger",
      dailyPrice: 65000,
      totalStock: 3,
      maintenanceStock: 0,
      description: "Eiger Guardian 4P double layer.",
    },
    {
      sku: "TND-601",
      name: "Tenda Dome Kap. 6 Orang",
      categoryId: catMap["Tenda"],
      subCategory: "Kap. 6 Orang",
      brand: "Consina",
      dailyPrice: 85000,
      totalStock: 3,
      maintenanceStock: 0,
      description: "Tenda keluarga / rombongan besar kapasitas 6 orang.",
    },
    {
      sku: "CRR-001",
      name: "Carrier 60L + Raincover",
      categoryId: catMap["Tas / Carrier"],
      subCategory: "60L",
      brand: "Eiger",
      dailyPrice: 30000,
      totalStock: 8,
      maintenanceStock: 1,
      description: "Backsystem nyaman, include raincover waterproof.",
    },
    {
      sku: "CRR-002",
      name: "Daypack / Tas Summit 25L",
      categoryId: catMap["Tas / Carrier"],
      subCategory: "25L - 30L",
      brand: "Arei",
      dailyPrice: 18000,
      totalStock: 6,
      maintenanceStock: 0,
      description: "Ringan dan ringkas untuk summit attack.",
    },
    {
      sku: "TDR-001",
      name: "Matras Spons Gulung",
      categoryId: catMap["Alat Tidur"],
      subCategory: null,
      brand: null,
      dailyPrice: 5000,
      totalStock: 25,
      maintenanceStock: 0,
      description: "Matras busa standar anti embun.",
    },
    {
      sku: "TDR-002",
      name: "Sleeping Bag Polar Bulu",
      categoryId: catMap["Alat Tidur"],
      subCategory: "Sleeping Bag",
      brand: "Consina",
      dailyPrice: 15000,
      totalStock: 15,
      maintenanceStock: 2,
      description: "Hangat hingga suhu 5-10 derajat Celcius.",
    },
    {
      sku: "MSK-001",
      name: "Kompor Portable Kotak (Windproof)",
      categoryId: catMap["Alat Masak"],
      subCategory: "Kompor",
      brand: "Kovar",
      dailyPrice: 15000,
      totalStock: 12,
      maintenanceStock: 0,
      description: "Kompor lipat anti angin, menggunakan gas hicook.",
    },
    {
      sku: "MSK-002",
      name: "Nesting / Cooking Set DS-300 (Isi 4)",
      categoryId: catMap["Alat Masak"],
      subCategory: "Nesting",
      brand: null,
      dailyPrice: 15000,
      totalStock: 10,
      maintenanceStock: 0,
      description: "Panci besar, panci sedang, teflon, teko, plus spon cuci.",
    },
    {
      sku: "PNR-001",
      name: "Headlamp LED Charge + Baterai",
      categoryId: catMap["Penerangan"],
      subCategory: null,
      brand: "Sunrei",
      dailyPrice: 10000,
      totalStock: 18,
      maintenanceStock: 1,
      description: "Cahaya terang jarak jauh, tahan hujan ringan.",
    },
    {
      sku: "PNR-002",
      name: "Lampu Tenda Gantung LED",
      categoryId: catMap["Penerangan"],
      subCategory: null,
      brand: null,
      dailyPrice: 8000,
      totalStock: 14,
      maintenanceStock: 0,
      description: "Lampu gantung rechargeable untuk penerangan dalam tenda.",
    },
    {
      sku: "SPT-001",
      name: "Sepatu Gunung Waterproof (Size 39-44)",
      categoryId: catMap["Sepatu / Apparel"],
      subCategory: "Sepatu",
      brand: "Eiger",
      dailyPrice: 25000,
      totalStock: 12,
      maintenanceStock: 1,
      description: "Sol anti slip, tinggi semata kaki.",
    },
    {
      sku: "LNY-001",
      name: "Trekking Pole Aluminium (Satuan)",
      categoryId: catMap["Lainnya"],
      subCategory: null,
      brand: null,
      dailyPrice: 10000,
      totalStock: 16,
      maintenanceStock: 0,
      description: "Adjustable 65-135cm, sistem kunci flip lock.",
    },
  ];

  const createdItems: Record<string, { id: string; name: string; dailyPrice: number }> = {};

  for (const item of itemsSeed) {
    const saved = await prisma.item.upsert({
      where: { sku: item.sku },
      update: {
        name: item.name,
        categoryId: item.categoryId,
        subCategory: item.subCategory,
        brand: item.brand,
        dailyPrice: item.dailyPrice,
        totalStock: item.totalStock,
        maintenanceStock: item.maintenanceStock,
        description: item.description,
      },
      create: item,
    });
    createdItems[item.sku] = {
      id: saved.id,
      name: saved.name,
      dailyPrice: saved.dailyPrice,
    };
  }

  // 4. Seed Paket Bundling
  const existingBundles = await prisma.bundle.findMany();
  if (existingBundles.length === 0) {
    await prisma.bundle.create({
      data: {
        name: "Paket Camping 2 Orang (Hemat)",
        description:
          "1 Tenda Kap. 2 (Tendaki) + 2 Matras + 1 Kompor Portable + 1 Nesting + 1 Lampu Tenda",
        dailyPrice: 65000,
        bundleItems: {
          create: [
            { itemId: createdItems["TND-201"].id, qty: 1 },
            { itemId: createdItems["TDR-001"].id, qty: 2 },
            { itemId: createdItems["MSK-001"].id, qty: 1 },
            { itemId: createdItems["MSK-002"].id, qty: 1 },
            { itemId: createdItems["PNR-002"].id, qty: 1 },
          ],
        },
      },
    });

    await prisma.bundle.create({
      data: {
        name: "Paket Camping 4 Orang (Rombongan)",
        description:
          "1 Tenda Kap. 4 (Tendaki) + 4 Matras + 4 Sleeping Bag + 1 Kompor + 1 Nesting",
        dailyPrice: 120000,
        bundleItems: {
          create: [
            { itemId: createdItems["TND-401"].id, qty: 1 },
            { itemId: createdItems["TDR-001"].id, qty: 4 },
            { itemId: createdItems["TDR-002"].id, qty: 4 },
            { itemId: createdItems["MSK-001"].id, qty: 1 },
            { itemId: createdItems["MSK-002"].id, qty: 1 },
          ],
        },
      },
    });

    await prisma.bundle.create({
      data: {
        name: "Paket Solo Hiker",
        description: "1 Carrier 60L + 1 Sleeping Bag + 1 Matras + 1 Headlamp",
        dailyPrice: 52000,
        bundleItems: {
          create: [
            { itemId: createdItems["CRR-001"].id, qty: 1 },
            { itemId: createdItems["TDR-002"].id, qty: 1 },
            { itemId: createdItems["TDR-001"].id, qty: 1 },
            { itemId: createdItems["PNR-001"].id, qty: 1 },
          ],
        },
      },
    });
  }

  // 5. Seed Pelanggan (CRM) & Contoh Transaksi Operasional
  const cust1 = await prisma.customer.upsert({
    where: { whatsapp: "6281234567001" },
    update: {},
    create: {
      name: "Budi Santoso",
      whatsapp: "6281234567001",
      flag: CustomerFlag.AMAN_LANGGANAN,
      notes: "Sering sewa rombongan Merbabu/Prau, alat selalu kembali bersih.",
    },
  });

  const cust2 = await prisma.customer.upsert({
    where: { whatsapp: "6285678901002" },
    update: {},
    create: {
      name: "Raka Pratama",
      whatsapp: "6285678901002",
      flag: CustomerFlag.SERING_TELAT,
      notes: "Pernah telat mengembalikan tenda tanpa konfirmasi.",
    },
  });

  const cust3 = await prisma.customer.upsert({
    where: { whatsapp: "6287890123003" },
    update: {},
    create: {
      name: "Dina Kartika",
      whatsapp: "6287890123003",
      flag: CustomerFlag.NORMAL,
    },
  });

  await prisma.customer.upsert({
    where: { whatsapp: "6289999888004" },
    update: {},
    create: {
      name: "Fajar Wijaya",
      whatsapp: "6289999888004",
      flag: CustomerFlag.BLACKLIST,
      notes: "Pernah merusak frame tenda & tidak mau ganti rugi.",
    },
  });

  const txCount = await prisma.transaction.count();
  if (txCount === 0) {
    const now = new Date();
    const todayPickup = new Date(now);
    todayPickup.setHours(16, 0, 0, 0);
    const pickupPlus36h = new Date(todayPickup.getTime() + 36 * 60 * 60 * 1000);

    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    yesterday.setHours(10, 0, 0, 0);
    const yesterdayReturnDue = new Date(now);
    yesterdayReturnDue.setHours(Math.max(1, now.getHours() - 2), 0, 0, 0);

    const twoDaysAgo = new Date(now);
    twoDaysAgo.setDate(twoDaysAgo.getDate() - 2);
    const todayReturnEvening = new Date(now);
    todayReturnEvening.setHours(20, 0, 0, 0);

    // Transaksi 1: Jadwal Ambil Hari Ini (1 Periode = 36 Jam = 100%)
    await prisma.transaction.create({
      data: {
        invoiceCode: "INV-TKTDW-001",
        customerId: cust1.id,
        createdById: admin.id,
        pickupAt: todayPickup,
        returnAt: pickupPlus36h,
        durationHours: 36,
        durationDays: 1,
        priceMultiplier: 1,
        guaranteeType: GuaranteeType.KTP,
        status: TransactionStatus.BOOKING,
        paymentStatus: PaymentStatus.DP,
        rentalSubtotal: 65000,
        dpAmount: 30000,
        paidAmount: 30000,
        totalAmount: 65000,
        notes: "Ambil sore jam 4",
        items: {
          create: [
            {
              itemId: createdItems["TND-201"].id,
              itemNameSnapshot: createdItems["TND-201"].name,
              subCategorySnapshot: "Kap. 2 Orang",
              brandSnapshot: "Tendaki",
              dailyPriceSnapshot: 35000,
              qty: 1,
              subtotal: 35000,
            },
            {
              itemId: createdItems["CRR-001"].id,
              itemNameSnapshot: createdItems["CRR-001"].name,
              subCategorySnapshot: "60L",
              brandSnapshot: "Eiger",
              dailyPriceSnapshot: 30000,
              qty: 1,
              subtotal: 30000,
            },
          ],
        },
      },
    });

    // Transaksi 2: Overdue
    await prisma.transaction.create({
      data: {
        invoiceCode: "INV-TKTDW-002",
        customerId: cust2.id,
        createdById: admin.id,
        pickupAt: yesterday,
        returnAt: yesterdayReturnDue,
        durationHours: 36,
        durationDays: 1,
        priceMultiplier: 1,
        guaranteeType: GuaranteeType.SIM,
        status: TransactionStatus.SEDANG_DISEWA,
        paymentStatus: PaymentStatus.DP,
        rentalSubtotal: 45000,
        dpAmount: 20000,
        paidAmount: 20000,
        totalAmount: 45000,
        items: {
          create: [
            {
              itemId: createdItems["CRR-001"].id,
              itemNameSnapshot: createdItems["CRR-001"].name,
              subCategorySnapshot: "60L",
              brandSnapshot: "Eiger",
              dailyPriceSnapshot: 30000,
              qty: 1,
              subtotal: 30000,
            },
            {
              itemId: createdItems["MSK-001"].id,
              itemNameSnapshot: createdItems["MSK-001"].name,
              subCategorySnapshot: "Kompor",
              brandSnapshot: "Kovar",
              dailyPriceSnapshot: 15000,
              qty: 1,
              subtotal: 15000,
            },
          ],
        },
      },
    });

    // Transaksi 3: Jadwal Kembali Hari Ini (72 jam = 2 periode = 1.5x tarif)
    await prisma.transaction.create({
      data: {
        invoiceCode: "INV-TKTDW-003",
        customerId: cust3.id,
        createdById: admin.id,
        pickupAt: twoDaysAgo,
        returnAt: todayReturnEvening,
        durationHours: 72,
        durationDays: 2,
        priceMultiplier: 1.5,
        guaranteeType: GuaranteeType.KTM,
        status: TransactionStatus.SEDANG_DISEWA,
        paymentStatus: PaymentStatus.LUNAS,
        rentalSubtotal: 82500,
        dpAmount: 82500,
        paidAmount: 82500,
        totalAmount: 82500,
        items: {
          create: [
            {
              itemId: createdItems["TND-401"].id,
              itemNameSnapshot: createdItems["TND-401"].name,
              subCategorySnapshot: "Kap. 4 Orang",
              brandSnapshot: "Tendaki",
              dailyPriceSnapshot: 55000,
              qty: 1,
              subtotal: 82500,
            },
          ],
        },
      },
    });
  }

  console.log("Seed selesai! Akun default: admin / admin123 dan kasir / kasir123");
}

main()
  .catch((e) => {
    console.error("Gagal seed database:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
