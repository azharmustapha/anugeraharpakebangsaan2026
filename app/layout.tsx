import type { Metadata } from "next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";
import { Bodoni_Moda, Poppins } from "next/font/google";
import { Suspense } from 'react';
import { SiteNavbar } from '@/components/site-navbar';
import { SiteFooter } from '@/components/site-footer';


// Poster KV faces are Operetta 12 (titles) and Century Gothic Bold Italic (tagline), declared in globals.css.
// These Google fonts are the fallbacks for devices without them.
const displayFallback = Bodoni_Moda({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-display-fallback", display: "swap" });
const taglineFallback = Poppins({ subsets: ["latin"], weight: "700", style: "italic", variable: "--font-tagline-fallback", display: "swap" });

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
    <html lang="ms" className={`${displayFallback.variable} ${taglineFallback.variable}`}>
      <body className="site-background antialiased selection:bg-[#b1cde5] selection:text-[#0e2259]">
        <Suspense fallback={<div className="h-20 bg-white" />}><SiteNavbar /></Suspense>
        <div className="site-content mx-auto max-w-7xl">
        {children}
        </div>
        <SiteFooter />
        <SpeedInsights />
        <Analytics />
      </body>
    </html>
  );
}
