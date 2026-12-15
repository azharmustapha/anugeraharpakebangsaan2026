import type { Metadata } from "next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import "./globals.css";
import { Bodoni_Moda } from "next/font/google";
import { Suspense } from 'react';
import { SiteNavbar } from '@/components/site-navbar';
import { SiteFooter } from '@/components/site-footer';


// Poster KV display face: high-contrast didone for titles (chrome text on royal blue).
const displayFont = Bodoni_Moda({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-display", display: "swap" });

export const metadata: Metadata = {
  title: "Majlis Pengiktirafan ARPA 2026 | Agenda Reformasi Perkhidmatan Awam",
  description: "Sahkan kehadiran dan dapatkan kad digital bagi Majlis Pengiktirafan Agenda Reformasi Perkhidmatan Awam (ARPA) Tahun 2026.",
  referrer: 'no-referrer',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ms" className={displayFont.variable}>
      <body className="site-background antialiased selection:bg-[#b1cde5] selection:text-[#0e2259]">
        <Suspense fallback={<div className="h-20 bg-white" />}><SiteNavbar /></Suspense>
        <div className="site-content mx-auto max-w-7xl">
        {children}
        </div>
        <SiteFooter />
        <SpeedInsights />
      </body>
    </html>
  );
}
