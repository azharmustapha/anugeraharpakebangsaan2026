# Pelan ujian beban: 100–400 pengguna serentak

Dikemas kini: 8 Disember 2026 untuk Majlis Pengiktirafan ARPA 2026. Panggilan database kini melalui gateway `/api/data` dan had kadar dikongsi; jalankan ujian beban terhadap URL aplikasi, bukan terus ke Supabase REST. **Kapasiti belum diukur.** Angka di bawah ialah sasaran ujian, bukan keputusan atau jaminan hosting.

## Model trafik

Peserta telah dipradaftar sebelum ujian trafik hari majlis. Prapendaftaran admin bukan kehadiran. Trafik awam menghantar `check_in_participant` dengan kod sesi dan KP sintetik, menerima token, kemudian membaca `get_passport` dan halaman `/kad/TOKEN`. Borang e-mel/akur janji terbuka lama tidak digunakan.

100/200/300/400 bermaksud pengguna maya aktif termasuk masa membaca/menaip, bukan permintaan sesaat atau sambungan PostgreSQL. Rekod kadar sebenar setiap operasi. Gunakan staging berasingan yang mewakili hosting, rantau, tier Supabase, indeks, versi aplikasi/migrasi dan saiz data sejarah sasaran. Localhost hanya baseline pembangunan.

| Operasi | Model ujian |
| --- | --- |
| Prapendaftaran | Admin menyediakan fixture dahulu dalam kelompok maksimum 1000; ujian import 1/100/1000 berasingan daripada trafik hari majlis |
| Baca sesi/count | Baca sesi aktif kemudian `get_attendance_count`; polling selepas respons selesai dengan sela 10 saat |
| Pengesahan baharu | Satu KP sintetik unik bagi setiap peserta; `check_in_participant` memberi satu token/No. Peserta/waktu |
| Retry kehadiran | Ulang KP/sesi sama; sahkan token/nombor/waktu tidak berubah dan count tidak bertambah |
| Kad/atur cara | RPC kad satu token, GET halaman kad/agenda dan sampel pelayar sebenar |
| Admin | Dashboard dan paginasi hadir/prapendaftaran termasuk lebih 500 rekod, laporan CSV serta kaunter KP |
| Cabutan | `draw_cabutan_winner` admin dengan ID permintaan unik; retry ID sama dan dua admin serentak menggunakan ujian terkawal berasingan |

Jika semua pengguna berada pada skrin polling, anggaran purata ialah `pengguna × 2 / 10` panggilan Supabase/saat: kira-kira 20, 40, 60 dan 80 pada 100, 200, 300 dan 400 pengguna. Anggaran tidak termasuk muatan awal/check-in/kad/admin. Sela sebenar termasuk masa respons, dan gelombang serentak mungkin melebihi purata. Halaman kad tidak menjalankan polling count itu.

## Fixture dan privasi

Cipta sesi sintetik khusus dengan admin; jangan gunakan acara sebenar. Simpan kod dan UUID sesi bagi setiap run. Sediakan KP sintetik 12 digit sebagai **string** dengan sifar di hadapan bagi sebahagian sampel. Nama/unit sintetik dan e-mel `example.invalid` atau kosong sahaja. Sertakan dua nama sama dengan KP berbeza.

Gunakan `preregister_participants(event_id,participants)` sekali untuk menyediakan kohort sebelum beban. Maksimum 1–1000 objek bagi satu RPC; untuk fixture lebih besar, bahagikan secara sengaja kepada kelompok dan rekod jumlah setiap kelompok. Satu kelompok tidak sah mesti gagal seluruhnya. Jangan mengimport semula fixture tanpa menyemak hasil simpanan terdahulu.

Admin JWT sementara hanya untuk setup/operasi admin ujian. Trafik peserta menggunakan kunci awam. Jangan log payload KP, menambah KP pada query URL, label metrik atau fail hasil. KP sebenar tidak diperlukan. Token kad juga jangan dijadikan label; gunakan nama operasi tetap dan simpan bukti rekonsiliasi dalam saluran ujian terkawal.

[Langkah k6 pada Windows](load-testing-step-by-step.md) menyediakan contoh baseline yang mempradaftar fixture melalui `setup()` admin sekali, diikuti POST check-in awam. Contoh itu bukan suite lengkap untuk semua profil di bawah.

## Profil pelaksanaan

1. Smoke 5 pengguna: pastikan migrasi, akses admin, fixture, token dan kad betul.
2. Setiap tahap 100/200/300/400: naik secara beransur, tahan tahap selama 10 minit dan perhatikan pemulihan 5 minit. Cipta kohort yang cukup untuk membezakan check-in baharu daripada retry; bilangan VU sahaja tidak menyatakan bilangan peserta unik.
3. Lonjakan: cohort check-in serentak pada sesi sama, termasuk masa muatan awal/count. Catat row-lock wait pada sesi.
4. Campuran: pengguna membaca/mengesahkan/membuka kad, beberapa skrin dewan polling dan 3–5 admin. Nyatakan nisbah operasi, masa berfikir dan kadar permintaan sebenar dalam laporan.
5. Ketahanan: tahap tertinggi yang lulus selama 30–60 minit dengan fixture mencukupi; perhatikan sambungan/memori dan pertumbuhan sejarah.
6. Integriti berasingan: dua permintaan KP sama, dua cabutan serentak, timeout/retry ID sama, dan penutupan sesi berlumba dengan check-in. Gunakan sambungan berasingan serta nyatakan keputusan sah yang dibenarkan oleh turutan transaksi.

Jalankan penjana beban pada mesin berasingan daripada server, rekod lokasinya dan pantau CPU penjana. Penjana tepu atau iterasi tergugur tidak membuktikan aplikasi sudah mencapai had. Ulang tahap rasmi dengan konfigurasi sama sebelum menetapkan kapasiti yang disahkan.

## Ambang projek untuk dinilai

| Ukuran | Sasaran |
| --- | --- |
| Baca sesi/count/kad/agenda | p95 ≤ 750 ms, p99 ≤ 2000 ms setiap operasi |
| Check-in sah | p95 ≤ 1500 ms, p99 ≤ 4000 ms |
| GET halaman | p95 ≤ 1500 ms; berasingan daripada render/hidrasi pelayar |
| Klik sahkan hingga kad/QR boleh digunakan | ≤ 3 saat pada sekurang-kurangnya 95% sampel pelayar; nyatakan saiz sampel |
| Ralat tidak dijangka trafik sah | < 1%; kejayaan check-in sah ≥ 99% |
| Ketepatan | Satu rekod hadir/token/nombor bagi setiap prapendaftaran disahkan; retry tidak menambah rekod |
| Count/laporan setelah beban reda | Sejajar dengan hadir; dipradaftar belum hadir kekal tanpa nombor/waktu |
| Pemulihan selepas lonjakan | Kembali memenuhi ambang dalam 2 minit selepas beban turun |

p95/p99 diukur dari penjana; status HTTP sahaja tidak cukup. Semak token `PAS-<UUID>`, kad dengan sesi/nombor betul dan tiada KP/e-mel dalam respons kad. CSV biasa mesti tiada KP. Semak keunikan seluruh sesi melalui database admin, bukan satu VU sahaja.

Kes negatif dilaporkan berasingan: KP tidak sah (`22023`), belum dipradaftar (`P0002`), sesi tertutup (`P0001`), pendua import (`23505`), pengguna bukan admin (`42501`), token tidak wujud, URL QR hos/path salah dan tiada calon cabutan. Penolakan yang dijangka ialah lulus bagi kes negatif. Jangan campurkannya dengan ralat trafik sah. 429/timeout/5xx pada permintaan sah tetap kegagalan.

Timeout mungkin berlaku selepas transaksi committed. Check-in mengulangi KP/sesi yang sama; cabutan mengulangi `draw_id` yang sama. Jangan menjana ID cabutan baharu semata-mata kerana respons hilang. Prapendaftaran kelompok tidak mempunyai ID permintaan retry; semak senarai sebelum menghantar kelompok semula.

## Pemerhatian, berhenti dan laporan

Catat p50/p95/p99 setiap endpoint, VU, permintaan/s, iterasi/rekod unik, timeout/429/5xx, masa sambungan/TLS dan jumlah akhir hadir/dipradaftar/pemenang. Pantau CPU/RAM/restart web, latency PostgREST, database CPU/I/O, sambungan, lock wait, deadlock dan query perlahan mengikut telemetri yang tersedia. Nyatakan metrik yang tidak tersedia.

Hentikan jika integriti data rosak, trafik sah gagal melebihi 5% selama 60 saat atau p95 check-in melebihi 5 saat selama 60 saat. Perhatikan pemulihan sekurang-kurangnya 5 minit. Siasat bottleneck yang dibuktikan; perubahan kemudian mesti diuji semula dengan profil sama.

Laporan setiap run perlu memuatkan commit, versi/migrasi, mesin/rantau/tier, profil sebenar, ambang, hasil per operasi, telemetri dan rekonsiliasi data tanpa KP/token terbuka. Nyatakan status setiap tahap sebagai lulus, gagal atau belum diuji/bukti tidak mencukupi. Jangan menginterpolasi tahap yang tidak diuji atau menganggap skrip tiga sambungan membuktikan 400 pengguna.

Semak pelayar dan telefon sebenar semasa beban: borang KP, retry, kad QR, PNG/PDF/perkongsian, kamera, reduced motion dan fullscreen. Ujian HTTP tidak membuktikan render pelayar, kamera atau kapasiti Wi-Fi dewan. Selepas rekonsiliasi, cleanup hanya sesi/fixture sintetik yang dikenal pasti; jangan memadam acara sebenar atau seluruh jadual.
