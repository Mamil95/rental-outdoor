"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, User, AlertCircle, Loader2 } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Login gagal. Periksa kembali akun Anda.");
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setError("Gagal terhubung ke server. Coba beberapa saat lagi.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen relative overflow-hidden bg-gradient-to-b from-charcoal-900 via-charcoal-950 to-black flex flex-col items-center justify-center p-4">
      {/* Ornamen siluet gunung & cahaya sunrise halus sesuai tema TKTDW */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-sunset-500/20 via-gold-500/10 to-transparent" />
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 320"
        className="pointer-events-none absolute bottom-0 inset-x-0 w-full text-charcoal-800/40"
        preserveAspectRatio="none"
      >
        <path
          fill="currentColor"
          d="M0,256L180,140L360,235L580,88L790,224L980,120L1210,230L1440,145L1440,320L0,320Z"
        />
      </svg>

      <div className="relative z-10 w-full max-w-md bg-white rounded-3xl shadow-2xl border border-charcoal-100 p-6 sm:p-8 space-y-6">
        <div className="flex flex-col items-center text-center space-y-2.5">
          <div className="w-24 h-24 rounded-2xl bg-white border border-charcoal-100 p-1 shadow-md overflow-hidden">
            <img
              src="/logo.jpg"
              alt="Logo TKTDW Adventure"
              className="w-full h-full object-contain"
            />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-charcoal-900">
              TKTDW ADVENTURE
            </h1>
            <p className="text-xs font-bold uppercase tracking-widest text-sunset-600 mt-0.5">
              Rental Outdoor • Go &amp; Fun
            </p>
          </div>
          <p className="text-xs text-charcoal-500">
            Sistem Internal Manajemen Stok &amp; Kasir (POS)
          </p>
        </div>

        {error && (
          <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="identifier"
              className="block text-sm font-semibold text-charcoal-700"
            >
              Username atau Email
            </label>
            <div className="relative">
              <User className="w-5 h-5 text-charcoal-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="identifier"
                type="text"
                autoComplete="username"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="Contoh: admin"
                className="w-full min-h-[48px] pl-11 pr-4 rounded-xl border border-charcoal-200 bg-charcoal-50/50 focus:bg-white focus:border-sunset-500 focus:ring-2 focus:ring-sunset-500/20 outline-none transition"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="password"
              className="block text-sm font-semibold text-charcoal-700"
            >
              Password
            </label>
            <div className="relative">
              <Lock className="w-5 h-5 text-charcoal-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan password"
                className="w-full min-h-[48px] pl-11 pr-4 rounded-xl border border-charcoal-200 bg-charcoal-50/50 focus:bg-white focus:border-sunset-500 focus:ring-2 focus:ring-sunset-500/20 outline-none transition"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[50px] rounded-xl bg-charcoal-900 hover:bg-charcoal-800 active:scale-[0.99] text-white font-bold text-base flex items-center justify-center gap-2 shadow-md transition disabled:opacity-60 border-b-4 border-sunset-500"
          >
            {loading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin text-sunset-400" />
                <span>Memverifikasi...</span>
              </>
            ) : (
              <span>Masuk ke Kasir TKTDW</span>
            )}
          </button>
        </form>

        <div className="pt-2 border-t border-charcoal-100 text-center text-[11px] text-charcoal-400">
          Semawung, Sedayu, Muntilan, Magelang 56412
        </div>
      </div>
    </div>
  );
}
