import type { Metadata, Viewport } from "next";
import "./globals.css";

const storeName = process.env.NEXT_PUBLIC_STORE_NAME || "TKTDW ADVENTURE";

export const metadata: Metadata = {
  title: `${storeName} — Internal POS & Manajemen Rental Outdoor`,
  description:
    "Aplikasi Internal Kasir (POS), Manajemen Stok Anti Double-Booking, dan Pengembalian Rental Alat Outdoor TKTDW ADVENTURE.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "TKTDW",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/icon-180.png", sizes: "180x180", type: "image/png" }],
  },
  formatDetection: {
    telephone: false,
  },
  other: {
    "apple-mobile-web-app-capable": "yes",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#ffffff",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="min-h-screen antialiased bg-[#f5f6f8] text-slate-900 selection:bg-amber-200 selection:text-slate-900">
        {children}
      </body>
    </html>
  );
}
