# Semakan struktur dan keperluan projek

> **Dokumen sejarah.** Audit ini dibuat pada 28 Oktober 2026 untuk projek sumber Kelab JPA (White & Denim). Status semasa ARPA ada dalam [TODO](../TODO.md) dan [panduan operasi](operasi-majlis-arpa.md).

Tarikh: 28 Oktober 2026 (Asia/Kuala_Lumpur). Semakan ini meliputi repositori tempatan; status deployment dan database sebenar perlu disahkan berasingan.

## Struktur yang diperlukan

| Lokasi | Tanggungjawab dan sebab dikekalkan |
| --- | --- |
| `app/` | 15 halaman/endpoint, layout, ikon dan gaya; termasuk laluan keserasian `/pasport/[token]` |
| `components/` | Komponen borang, kad, pentadbiran, tayangan dan mesin nombor bergilir yang dirujuk aplikasi |
| `hooks/` | Muatan/polling sesi aktif untuk halaman awam |
| `lib/` | Logik sesi, KP/CSV, agenda, eksport PNG/PDF, autentikasi, Supabase dan cabutan |
| `types/` | Kontrak data yang digunakan aplikasi dan pembantu |
| `public/metamorfosis.png` | Tema imej bagi sesi/kad sejarah; masih dirujuk oleh resolver tema |
| `supabase/schema.sql` | Pemasangan baharu; mengandungi turutan pembentukan kontrak akhir |
| `supabase/migrations/` | Sembilan langkah naik taraf database lama; bukan fail pendua yang selamat dipadam |
| `supabase/seeds/` | Import agenda BRSA2026 sejarah, dirujuk dokumentasi dan ujian; bukan seed sesi Kelab JPA |
| `tests/`, `supabase/tests/`, `scripts/` | Ujian unit/PGlite, fixture lama dan semakan integrasi pilihan |
| `docs/`, `TODO.md`, `CHANGELOG.md` | Operasi, migrasi, keperluan diluluskan dan rekod perubahan; pelan/spec lama kekal sebagai sejarah |
| `proxy.ts`, konfigurasi Next.js/TypeScript/ESLint/PostCSS | Titik masuk dan konfigurasi yang diperlukan oleh framework |
| `Dockerfile`, `docker-compose.yml`, `.dockerignore` | Kaedah deployment Docker yang didokumenkan |
| `package.json`, `package-lock.json` | Skrip dan resolusi dependency yang boleh diulang dengan `npm ci` |
| `AGENTS.md`, `CLAUDE.md` | Arahan repositori; `CLAUDE.md` merujuk `AGENTS.md`, dan blok Next.js dijana semula oleh framework |

Semakan import merangkumi import statik, eksport semula, import dinamik, route framework dan proxy. Semua fail sumber dalaman mempunyai rujukan. Contohnya, `lib/passport-pdf.ts` dimuatkan melalui import dinamik dan `lib/supabase/proxy.ts` dipanggil oleh proxy akar.

## Keperluan semasa dan bukti kod

Spesifikasi White & Denim pada 27 Oktober kekal sebagai asas. Permintaan susulan dalam [pelan cabutan 28 Oktober](superpowers/plans/2026-10-28-cabutan-display.md#follow-up-request-replacing-the-wheel-with-rolling-numbers) menggantikan persembahan roda dengan nombor/nama bergilir.

| Keperluan | Lokasi utama |
| --- | --- |
| Bahasa Melayu, White & Denim, Kelab JPA, halaman lama dikekalkan | `app/`, komponen jenama, CSS global/modul |
| Prapendaftaran individu/CSV, KP teks 12 digit, e-mel pilihan, pengesahan seluruh kelompok | Halaman admin peserta, `lib/preregistration.ts`, RPC prapendaftaran dan ujian database |
| Check-in awam/kaunter, token/nombor/waktu stabil ketika retry | Borang pengesahan, halaman imbas, RPC check-in dan ujian prapendaftaran |
| Kad tanpa KP/e-mel, QR sama hos, PNG/PDF dan token lama | Komponen kad, `lib/attendance.ts`, pembantu eksport, kedua-dua laluan kad dan ujian berkaitan |
| Login/allowlist, semakan server/RLS, maksimum satu sesi aktif | Layout admin, `lib/auth/`, proxy, skema/migrasi dan ujian keselamatan/sesi |
| Agenda, masa Malaysia, tayangan QR dan kiraan hadir berasingan | Halaman atur cara/tayangan, `lib/date.ts`, `lib/agenda.ts`, hook sesi |
| Cabutan oleh server, pengecualian 1–5/pemenang lama, retry ID sama | RPC cabutan, `lib/cabutan.ts`, `lib/draw-state.ts` dan ujian database/unit |
| Rolling 2000 ms, papan 78/77/10, barisan keputusan, sela masa | Operator/projector, `lib/rolling-draw.ts`, `lib/cabutan-program.ts` dan ujian masing-masing |
| Pemasangan baharu dan naik taraf rekod lama | Skema, sembilan migrasi, fixture sejarah dan ujian PGlite |

Runtime Docker menggunakan Node.js 24. Setup memerlukan konfigurasi URL dan kunci awam Supabase sebelum binaan serta pengguna Auth dalam allowlist admin. Kebergantungan QR, kamera, PNG/PDF, autentikasi, analitik dan alat pembangunan mempunyai penggunaan sebenar.

## Pembersihan

- Padam 11 aset tanpa rujukan: `background.jpg`, `footer.png`, `footerbackground.png`, `jatanegara.png`, `jpa.JPG`, `metaairline.png`, `file.svg`, `globe.svg`, `next.svg`, `vercel.svg` dan `window.svg`. Jumlah: 15,799,351 bait.
- Padam 70 fail screenshot/snapshot/log/download dalam `.playwright-mcp/` yang tidak dirujuk kod atau dokumentasi. Jumlah: 2,346,841 bait. Direktori ini kekal diabaikan Git dan kini turut diabaikan Docker.
- Padam cache TypeScript akar `tsconfig.tsbuildinfo` yang boleh dijana semula; abaikan fail seumpamanya dalam konteks Docker.
- Buang dependency `clsx` dan `tailwind-merge`, termasuk entri lockfile, selepas semakan import dan carian penggunaan.
- Gantikan `lib/wheel.ts` dengan `lib/draw-state.ts`: kekalkan validasi snapshot dan ID tertunda; buang geometri/rotasi roda yang tidak lagi dipanggil. Ujian keselamatan/retry dipindahkan ke `tests/unit/draw-state.test.mjs`; lima ujian khusus geometri lama dibuang bersama kodnya.
- Buang pembantu `normalizeRegistration` dan empat ujian aliran pendaftaran terbuka/e-mel/akur janji lama. Tiada pemanggil aplikasi; aliran semasa menggunakan prapendaftaran dan check-in KP. Migrasi serta ujian database sejarah kekal.
- Buang 33 peraturan CSS halaman utama lama dan gaya cabutan yang tidak mempunyai pengguna. Halaman utama semasa menggunakan `app/home.module.css`.
- Selaraskan TODO dan panduan operasi/nombor peserta/ujian beban dengan cabutan nombor bergilir. Rekod sejarah tidak ditulis semula.

`node_modules/` diperlukan untuk pembangunan. `.next/` ialah output framework yang boleh dijana semula dan mungkin digunakan proses dev/build aktif; ia bukan fail sumber berlebihan. Fail `.env` tempatan dan salinan konfigurasi projek terdahulu ialah konfigurasi pengguna yang tidak dikomit, bukan aset aplikasi untuk dipadam berdasarkan semakan import.

## Pengesahan dan perkara belum dibuktikan

- `npm test`: 146 lulus, 0 gagal, 0 skip. Larian sandbox pertama gagal pada tiga ujian konfigurasi Next.js akibat SWC tidak dapat menyelesaikan laluan Windows (`Access is denied`); larian penuh di luar sandbox lulus.
- `npm run lint`: lulus.
- `npx tsc --noEmit --incremental false`: lulus.
- `npm run build`: lulus; semua laluan aplikasi termasuk kedua-dua laluan token kad dan proxy dikekalkan. Binaan menggunakan akses proses di luar sandbox Windows.
- Semakan import statik/dinamik/eksport semula: tiada rujukan dalaman rosak atau fail sumber dalaman terasing.
- Semakan dependency dan lockfile: tiada dependency runtime tanpa rujukan; manifest dan lockfile sepadan.
- Semakan CSS global dan aset: tiada kelas global tanpa rujukan; satu aset imej sejarah yang masih digunakan dikekalkan.
- `git diff --check`: lulus.
- Semakan bebas: tiada isu yang memerlukan tindakan ditemui dalam skop pembersihan.

Perubahan konfigurasi/deployment sedang dibuat serentak oleh kerja lain ketika audit berjalan. Fail tersebut dikekalkan; keputusan ujian di atas meliputi keadaan workspace bersama ketika diuji, bukan tuntutan bahawa audit ini menghasilkan perubahan konfigurasi tersebut.

Keperluan operasi yang masih belum dibuktikan oleh audit tempatan: migrasi/backup staging sebenar, integrasi Auth dan transaksi beberapa sambungan, kapasiti 100–400 pengguna, kawalan kadar merentas instans, kamera/telefon/Wi-Fi dewan dan deployment pada hos sasaran. Rujuk senarai rollout dalam [TODO](../TODO.md) dan [panduan database](database-upgrade.md). Apple/Google Wallet, OTP, geolokasi dan penghantaran e-mel kekal di luar skop.
