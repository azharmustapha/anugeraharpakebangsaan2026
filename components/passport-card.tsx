'use client';

import { useSyncExternalStore, type Ref } from 'react';
import Image from 'next/image';
import { BrandLogo } from '@/components/brand-logo';
import { MusicWave } from '@/components/concert-artwork';
import { QRCodeSVG } from 'qrcode.react';
import { CheckCircle2, Award } from 'lucide-react';
import { passportNumber, tableLabel } from '@/lib/attendance';
import { formatDate, formatTime } from '@/lib/date';
import type { PassportData } from '@/types/database';

const subscribeOrigin = () => () => {};

export function PassportCard({ data, cardRef }: { data: PassportData; cardRef?: Ref<HTMLDivElement> }) {
  const origin = useSyncExternalStore(subscribeOrigin, () => window.location.origin, () => '');
  const cardPath = `/kad/${encodeURIComponent(data.token_pasport)}`;
  const cardUrl = origin ? `${origin}${cardPath}` : '';
  const table = tableLabel(data.no_meja);

  return (
    <div ref={cardRef} className="attendance-card" aria-label="Tiket kehadiran digital">
      <div className="attendance-card-brand"><div data-passport-logo className="flex items-center gap-3"><BrandLogo /><strong>Majlis Pengiktirafan ARPA Tahun 2026</strong></div><span>Tiket digital<Award aria-hidden="true" /></span></div>
      <div className="attendance-card-top" data-passport-theme>
        <Image src="/arpa-kv-card.webp" alt="Majlis Pengiktirafan Agenda Reformasi Perkhidmatan Awam (ARPA) Tahun 2026" width={1600} height={593} unoptimized className="attendance-card-header-image" />
      </div>
      <div className="attendance-card-main">
        <p className="attendance-verified"><CheckCircle2 aria-hidden="true" className="size-4" />Kehadiran disahkan</p>
        <h1 className="attendance-card-name">{data.nama_pegawai}</h1>
        <p className="attendance-card-unit">{data.bahagian_unit}</p>
        <p className="session-code">{data.perhimpunan.kod_sesi}</p>
        <h2 className="attendance-card-event">{data.perhimpunan.tajuk}</h2>
        {table
          ? <div className="attendance-card-table"><span>Meja anda</span><strong>{table}</strong><p>Para tetamu dimohon duduk di meja yang telah ditetapkan.<br />Terima kasih.</p></div>
          : <div className="attendance-card-table attendance-card-table-none" data-no-table><span>Meja anda</span><strong>Tiada no. meja</strong><p>Sila ke kaunter pendaftaran untuk bantuan.</p></div>}
        <dl className="attendance-card-meta">
          <div><dt>Tarikh majlis</dt><dd>{formatDate(data.perhimpunan.tarikh)}</dd></div>
          <div><dt>Waktu hadir</dt><dd>{formatTime(data.waktu_hadir)}</dd></div>
          <div className="col-span-2"><dt>Lokasi</dt><dd>{data.perhimpunan.lokasi}</dd></div>
        </dl>
      </div>
      <div className="attendance-card-stub">
        <div className="attendance-card-number"><span>No. Peserta</span><strong>{passportNumber(data.no_pasport)}</strong><MusicWave /><p>Simpan tiket anda.<br />Tunjukkan QR untuk semakan urus setia.</p></div>
        <div className="attendance-card-qr">
          {cardUrl ? <a data-passport-qr-link href={cardUrl} aria-label="Buka tiket kehadiran anda" className="shrink-0 rounded-lg bg-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0c1d4b]">
            <QRCodeSVG value={cardUrl} size={100} level="H" marginSize={4} title="Kod QR tiket kehadiran" />
          </a> : <div className="size-[100px] shrink-0" aria-label="Menyediakan kod QR" />}
          <span>Tiket Kehadiran</span>
        </div>
      </div>
    </div>
  );
}
