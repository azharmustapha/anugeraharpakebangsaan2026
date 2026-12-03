import type { Metadata } from "next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import "./globals.css";
import { getSupabaseConfig } from '@/lib/supabase/config';
import { Suspense } from 'react';
import { SiteNavbar } from '@/components/site-navbar';
import { SiteFooter } from '@/components/site-footer';


export const metadata: Metadata = {
  title: "Anugerah ARPA Kebangsaan 2026 | Urus Setia Anugerah ARPA",
  description: "Sahkan kehadiran dan dapatkan kad digital bagi Anugerah ARPA Kebangsaan 2026.",
  referrer: 'no-referrer',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ms">
      <body className="site-background antialiased selection:bg-[#ddd3b9] selection:text-[#18263b]">
        <Suspense fallback={<div className="h-20 bg-white" />}><SiteNavbar /></Suspense>
        <div className="site-content mx-auto max-w-7xl">
        {getSupabaseConfig() ? children : (
          <main className="min-h-screen flex flex-col items-center justify-center p-6 text-center gap-4">
            <h1 className="text-2xl font-bold">Konfigurasi Supabase diperlukan</h1>
            <p className="max-w-xl">Tetapkan NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (atau NEXT_PUBLIC_SUPABASE_ANON_KEY) dalam .env.local, kemudian mulakan semula aplikasi. Pada Vercel, tetapkan nilai dalam Environment Variables untuk Production dan deploy semula.</p>
          </main>
        )}
        </div>
        <SiteFooter />
        <SpeedInsights />
      </body>
    </html>
  );
}
