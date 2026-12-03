# Status pembangunan Kelab JPA

Dikemas kini: 28 Oktober 2026. Senarai ini membezakan kod yang tersedia daripada operasi pada persekitaran sebenar; ia bukan laporan deployment atau kapasiti.

## Kod tersedia

- [x] Identiti White & Denim pada halaman awam, pentadbiran, kad dan tayangan dewan.
- [x] Supabase Auth, allowlist admin, semakan server, RLS dan satu sesi aktif maksimum.
- [x] Prapendaftaran per sesi dengan KP teks 12 digit, nama sama bagi KP berbeza dan e-mel pilihan.
- [x] Import CSV 1–1,000 peserta, pratonton bertopeng, validasi dan transaksi seluruh kelompok.
- [x] Pengesahan kendiri/admin untuk peserta dipradaftar; cubaan berulang menggunakan token/nombor/masa asal.
- [x] Rekod lama, token, No. Peserta dan sejarah pemenang dikekalkan tanpa mereka KP atau persetujuan.
- [x] Kad Kehadiran tanpa KP/e-mel, QR token `/kad/`, laluan `/pasport/` serasi, PNG/PDF serta PDF QR boleh klik.
- [x] Kiraan hadir berasingan daripada dipradaftar, laporan CSV tanpa KP dan paginasi rekod admin.
- [x] Butang VIP mencetuskan nombor/nama bergilir selama 2 saat, memaparkan pilihan server yang sudah disimpan, snapshot calon, cubaan semula ID sama dan sejarah pemenang.
- [x] Paparan utama cabutan: Slot 1 sebanyak 78 nombor, Slot 2 sebanyak 77 nombor, 10 hadiah utama, sela masa dan barisan keputusan baharu; tanpa nama atau kuota pencabut.
- [x] Pengecualian No. Peserta 1–5 serta pemenang terdahulu.
- [x] Edit maklumat sesi secara sengaja; sesi baharu menggunakan Kelab JPA dan tema lalai White & Denim.
- [x] Agenda pilihan masa, pengumpulan blok masa, edit/padam admin dan penunjuk jadual automatik.
- [x] Ujian unit/PGlite, skrip integrasi pilihan dan panduan operasi/migrasi tersedia.

## Sebelum rollout sebenar

- [ ] Ambil sandaran yang boleh dipulihkan dan rekod snapshot jumlah/token/nombor/pemenang lama.
- [ ] Jalankan semua migrasi belum digunakan mengikut turutan pada staging; uji ulang migrasi baharu dan semakan SQL.
- [ ] Semak RLS/allowlist, RPC awam tanpa KP/e-mel, pengguna biasa dan akses halaman admin.
- [ ] Pradaftar data sah untuk sesi sasaran; tentukan pengendalian rekod kehadiran lama tanpa KP bersama pemilik data.
- [ ] Jalankan semakan beberapa sambungan terhadap check-in serentak, tutup-versus-check-in dan cabutan serentak/cubaan semula.
- [ ] Uji kamera, PNG/PDF/perkongsian serta paparan mudah alih dan fullscreen pada peranti sasaran.
- [ ] Ukur tahap 100/200/300/400 pada staging mengikut panduan beban; kapasiti belum diukur.
- [ ] Konfigurasi dan uji kawalan kadar permintaan yang meliputi semua instans deployment.
- [ ] Bina/semak kontena dan konfigurasi awam pada hos sasaran; laksanakan aplikasi dan SQL sebagai keluaran sepadan.
- [ ] Semak pemulihan, log/telemetri tanpa KP dan prosedur pembetulan identiti selepas hadir.

## Di luar skop keluaran ini

- [ ] Apple Wallet dan Google Wallet.
- [ ] OTP atau pengesahan lokasi fizikal.
- [ ] Penghantaran e-mel dan peranan akaun berasingan bagi pendaftar/urus setia.

Rujuk [panduan operasi](docs/operasi-kelab-jpa.md) dan [panduan database](docs/database-upgrade.md). Keputusan semakan tempatan hendaklah dilaporkan bersama perintah/hasil sebenar; jangan menandakan setup produksi selesai melalui kelulusan kod sahaja.
