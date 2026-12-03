# anugeraharpakebangsaan2026

Aplikasi kehadiran dan urus setia **Anugerah ARPA Kebangsaan 2026**, majlis anugerah rasmi untuk jemputan, VIP dan VVIP.

## Fungsi

Prapendaftaran individu dan import Excel, pengesahan kehadiran melalui nombor KP, kad digital dengan QR dan eksport PNG/PDF, atur cara, paparan dewan, pengurusan sesi, pengimbas QR, cabutan bertuah, pengecualian peserta dan jejak audit pentadbir.

Aliran kerja, kontrak database dan peraturan cabutan projek sumber dikekalkan. Penyesuaian ini melibatkan identiti acara dan persembahan visual navy dan emas.

## Setup

Next.js 16.3.6, React 19, TypeScript, Tailwind CSS 4 dan Supabase PostgreSQL/Auth/RLS. Gunakan Node.js 24 untuk WebSocket natif Supabase.

```powershell
npm ci
Copy-Item .env.example .env.local
npm run dev
```

Tetapkan pasangan `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` sebelum binaan. `NEXT_PUBLIC_SUPABASE_ANON_KEY` disokong sebagai alternatif. Jangan gunakan service-role key dalam aplikasi awam.

**Sambungan diwarisi:** `lib/supabase/config.ts` masih mempunyai fallback kepada Supabase projek aspirasiJPA. Fail environment tempatan yang disalin juga mungkin menunjuk projek terdahulu. Bekalkan URL/kunci projek baharu sebelum penggunaan sebenar; penjenamaan semula tidak memindahkan atau mengubah data live.

Database baharu menggunakan `supabase/schema.sql`. Semak sesi demo dan tetapkan tajuk, tema, tarikh, masa serta lokasi sebenar melalui panel urus setia. Database sedia ada mengikuti [panduan naik taraf](docs/database-upgrade.md). Admin memerlukan akaun Supabase Auth yang disahkan dan UUID dalam `admin_users`.

## Halaman

| Laluan | Kegunaan |
| --- | --- |
| `/` dan `/daftar` | Maklumat majlis dan pengesahan kehadiran |
| `/kad/[token]` | Kad digital |
| `/pasport/[token]` | Keserasian pautan lama |
| `/atur-cara` | Atur cara |
| `/tayangan` | Paparan dewan |
| `/admin/login` | Log masuk urus setia |
| `/admin` | Dashboard dan pengurusan acara |

## Semakan dan produksi

```powershell
npm test
npm run lint
npx tsc --noEmit --incremental false
npm run build
npm start
```

Skrip `test:database`, `test:concurrency` dan `test:auth` memerlukan konfigurasi ujian berasingan. Gunakan database ujian pakai buang. Kamera, perkongsian telefon, rangkaian dewan dan kapasiti sebenar memerlukan pengesahan pada persekitaran sasaran.

Deploy pada Vercel atau hos Node.js. Tetapkan environment variables sebelum binaan; perubahan `NEXT_PUBLIC_` memerlukan binaan semula. Docker ialah kaedah deployment pilihan projek sumber, bukan kebergantungan aplikasi; konfigurasinya telah dibuang.

## Privasi dan keserasian

Fail environment sebenar diabaikan Git. KP tidak dipaparkan pada kad, QR atau eksport kad. Token kad ialah pautan akses peribadi. Nama teknikal database, token dan awalan storage lama dikekalkan. Dokumen sejarah dalam `docs/`, migrasi dan CHANGELOG menerangkan projek sumber, bukan butiran acara baharu.

Repositori: https://github.com/azharmustapha/anugeraharpakebangsaan2026
