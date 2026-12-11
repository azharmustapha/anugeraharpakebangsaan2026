# Status pembangunan Majlis Pengiktirafan Agenda Reformasi Perkhidmatan Awam (ARPA) Tahun 2026

Dikemas kini: 8 Disember 2026. Senarai ini membezakan kod yang tersedia, perkara yang sudah dibuat pada produksi dan perkara yang masih perlu disahkan sebelum majlis.

## Kod tersedia

- [x] Identiti rasmi ARPA (navy, emas, latar batik, Jata Negara) pada halaman awam, pentadbiran, tiket dan tayangan dewan. Kod pakaian: Batik Malaysia.
- [x] Supabase Auth dengan allowlist `admin_users`, semakan admin di server pada setiap halaman `/admin`, RLS eksplisit dan maksimum satu sesi aktif.
- [x] Sesi log masuk admin dalam cookie HttpOnly, log keluar di server dan gateway data `/api/data` dengan allowlist jadual/RPC.
- [x] Had kadar permintaan dikongsi dalam database (meliputi semua instans Vercel).
- [x] Prapendaftaran individu dan import Excel 1–1,000 peserta: nama dan KP wajib; jawatan, kementerian/agensi, telefon bimbit, e-mel dan no. meja pilihan. Header lama `BAHAGIAN` masih diterima.
- [x] Pengesahan kehadiran sendiri (QR dewan → `/daftar`) dan di kaunter (`/admin/imbas`); cubaan berulang memulangkan tiket asal.
- [x] Tiket digital `/kad/[token]` tanpa KP/e-mel, dengan QR, No. Peserta dan meja (jika ditetapkan); eksport PNG/PDF.
- [x] Susunan meja manual: urus setia mengisi `NO. MEJA` dalam Excel prapendaftaran; meja disalin ke tiket semasa hadir dan edit admin selepas hadir mengemas kini tiket. Tiada agihan rawak atau had kapasiti; amaran (bukan sekatan) dipaparkan jika meja melebihi had peserta semeja yang ditetapkan urus setia (kod 8 Disember 2026, belum dikomit).
- [x] Nama majlis ditukar kepada **Majlis Pengiktirafan Agenda Reformasi Perkhidmatan Awam (ARPA) Tahun 2026** (ringkas: Majlis Pengiktirafan ARPA 2026; penganjur: Urus Setia Majlis Pengiktirafan ARPA) pada semua paparan, tiket, PNG/PDF, tayangan, cabutan dan nilai lalai database (kod 8 Disember 2026, belum dikomit). Sesi sedia ada di database tidak dikemas kini secara pukal; edit tajuk/tema sesi sebenar melalui pentadbiran.
- [x] Pelan dewan: butang **Lihat lokasi meja** pada tiket dan semakan `/admin/pelan` (susun atur dan penomboran sementara dalam `lib/hall-layout.ts`; kod 8 Disember 2026, belum dikomit).
- [x] Cabutan bertuah: admin tetapkan jumlah pemenang (1–10,000), seorang pemenang setiap klik, paparan projektor, sejarah pemenang dan pemulihan selepas refresh.
- [x] Satu pilihan **Cabutan bertuah** untuk mengecualikan peserta tertentu; pemenang terdahulu tidak dipilih semula.
- [x] Atur cara, tayangan dewan, laporan Excel tanpa KP dan jejak audit pentadbir.
- [x] 294 ujian unit/database lulus, lint tanpa ralat, semakan TypeScript bersih dan `npm run build` berjaya (8 Disember 2026, termasuk meja manual, nama majlis baharu dan pelan dewan).

## Sudah dibuat pada produksi (8 Disember 2026)

- [x] Kod keselamatan dikomit dan di-push ke `main` (komit `5b3abc7`) serta dideploy ke Vercel (`anugeraharpakebangsaan2026.vercel.app`).
- [x] Disahkan Vercel produksi menggunakan projek Supabase ARPA yang sama dengan `.env.local`.
- [x] Sandaran data (JSON semua jadual, fungsi dan polisi) sebelum migrasi: `D:\Development\arpa-backups\20261208-094959\`.
- [x] Migrasi yang tertinggal diterapkan: `20261203081200_unified_lucky_draw_exclusion.sql` dan `20261204021421_shared_rate_limits.sql`. Migrasi Disember lain sudah sedia ada.
- [x] `APP_SECURITY_SECRET` ditetapkan di Vercel (Production dan Preview) dan digestnya didaftarkan dalam `security_private.server_keys`.
- [x] Kunci akhir `supabase/enable-rate-limit-gateway.sql` diaktifkan. Panggilan REST terus dengan kunci awam kini ditolak (401). Batal jika perlu: `ALTER ROLE authenticator RESET pgrst.db_pre_request; NOTIFY pgrst,'reload config';`

## Sebelum majlis

- [ ] Terapkan migrasi `20261208100000_manual_table_seating.sql` pada database hosted (selepas sandaran), kemudian deploy aplikasi sepadan. **Belum diterapkan.**
- [ ] Cipta sesi majlis sebenar: tajuk, tarikh, masa, lokasi dan kod sesi.
- [ ] Sahkan penomboran meja cadangan (VVIP, blok atas 1–59, kiri bawah 60–83, kanan 84–108) dan bilangan 108 meja, kemas kini `lib/hall-layout.ts`, kemudian semak `/admin/pelan` tiada no. meja tidak sepadan.
- [ ] Sediakan susunan meja dalam Excel (`NO. MEJA`), pradaftar senarai jemputan sebenar dan semak jumlah serta meja dalam pratonton.
- [ ] Tetapkan jumlah pemenang cabutan dan tandakan pengecualian (contohnya VIP/urus setia) sebelum majlis.
- [ ] Uji kamera pengimbas, PNG/PDF, paparan telefon dan skrin penuh projektor pada peranti sebenar di dewan.
- [ ] Uji Wi-Fi/liputan data dewan dengan beberapa telefon serentak.
- [ ] Ukur kapasiti 100/200/300/400 pengguna mengikut [panduan ujian beban](docs/load-testing-100-400.md). Kapasiti belum diukur.
- [ ] Pastikan `supabase db dump` berfungsi (atau gunakan sandaran Supabase dashboard) dan ambil sandaran sejurus sebelum majlis.
- [ ] Tetapkan prosedur pembetulan identiti selepas hadir dan siapa yang memegang akaun admin pada hari majlis.

## Di luar skop keluaran ini

- [ ] Apple Wallet dan Google Wallet.
- [ ] OTP atau pengesahan lokasi fizikal.
- [ ] Penghantaran e-mel dan peranan akaun berasingan bagi pendaftar/urus setia.

Rujuk [panduan operasi majlis](docs/operasi-majlis-arpa.md) dan [panduan database](docs/database-upgrade.md).
