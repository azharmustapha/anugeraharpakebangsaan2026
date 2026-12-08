import type { Metadata } from "next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import "./globals.css";
import { Suspense } from 'react';
import { SiteNavbar } from '@/components/site-navbar';
import { SiteFooter } from '@/components/site-footer';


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
    <html lang="ms">
      <body className="site-background antialiased selection:bg-[#ddd3b9] selection:text-[#18263b]">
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
