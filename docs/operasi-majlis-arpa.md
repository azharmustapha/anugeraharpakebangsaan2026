# Operasi Majlis Pengiktirafan Agenda Reformasi Perkhidmatan Awam (ARPA) Tahun 2026

Panduan untuk pegawai pendaftar dan urus setia. Semua urus setia menggunakan akaun Supabase Auth yang disahkan e-mel dan berada dalam allowlist `admin_users`. Tiada peranan berasingan atau akaun awam untuk peserta.

## Sebelum majlis

1. Log masuk di `/admin/login`. Sesi log masuk disimpan dalam cookie selamat selama tujuh hari dan diperbaharui secara automatik.
2. Buka **Daftar sesi** (`/admin/sesi-baru`) dan isi tajuk, tema, tarikh, masa mula, lokasi dan kod sesi yang unik dan pendek. Penganjur ditetapkan sebagai Urus Setia Majlis Pengiktirafan ARPA dan tema lalai ialah Majlis Pengiktirafan Agenda Reformasi Perkhidmatan Awam (ARPA) Tahun 2026.
3. Tiada tetapan meja pada sesi. Susunan meja disediakan secara manual oleh urus setia dalam Excel prapendaftaran (lajur `NO. MEJA`); lihat **Susunan meja manual** di bawah.
4. Pemasangan baharu tidak mempunyai sesi demo. Semak semula tajuk, tarikh dan lokasi sebelum mengedarkan QR.
5. Buka `/admin/peserta`, pilih sesi dan pradaftar jemputan. Jumlah dipradaftar ialah senarai jemputan, bukan jumlah hadir.
6. Sediakan atur cara di `/admin/tentatif`.
7. Tetapkan jumlah pemenang cabutan dan pengecualian (lihat bahagian Cabutan bertuah) sebelum majlis bermula.

## Pradaftar individu dan Excel

Nama penuh dan nombor KP diperlukan. Jawatan, kementerian/agensi, telefon bimbit, e-mel dan no. meja adalah pilihan. KP disimpan sebagai teks 12 digit; ruang atau tanda sempang dibenarkan semasa input. Dua nama sama dibenarkan jika KP berbeza. KP sama dalam sesi yang sama ditolak.

Muat turun **templat Excel** pada skrin Peserta. Lajurnya ialah `NAMA PENUH`, `JAWATAN`, `KEMENTERIAN/AGENSI`, `NO. KAD PENGENALAN`, `NO. TELEFON BIMBIT` dan `NO. MEJA`; lajur KP, telefon dan meja sudah berformat teks supaya sifar di hadapan tidak hilang. **Padam baris contoh `PESERTA CONTOH` sebelum import.** Lajur `E-mel` boleh ditambah. Fail lama dengan header `BAHAGIAN` atau `BAHAGIAN / UNIT` masih diterima sebagai Kementerian/Agensi, dan fail tanpa `NO. MEJA` diimport tanpa meja. Lajur yang tidak dikenali atau berulang ditolak.

### Susunan meja manual

1. Urus setia menyusun meja dalam Excel dan mengisi `NO. MEJA` bagi setiap peserta. Nilai ialah teks 1–20 aksara, contohnya `12`, `VIP 1` atau `A3`. Biarkan kosong jika peserta tiada meja.
2. Import Excel semasa prapendaftaran. Pratonton memaparkan meja setiap peserta. Tetapkan **Had peserta semeja (untuk amaran)** pada panel import (lalai 10, diingati pada pelayar). Jika sesuatu meja melebihi had, termasuk peserta yang sudah dipradaftar dalam sesi, pratonton menyenaraikan amaran seperti `Meja 5: 12 peserta (had 10)`. Amaran yang sama dipaparkan semasa tambah/edit peserta. Ini amaran sahaja; import dan simpanan tidak disekat.
3. Semasa pengesahan kehadiran (kendiri atau kaunter), meja disalin daripada prapendaftaran ke tiket. Tiada agihan rawak dan tiada had kapasiti meja; aplikasi tidak menyemak bilangan peserta semeja, jadi pastikan susunan dalam Excel betul.
4. Untuk menukar meja, termasuk pada hari majlis, edit peserta di `/admin/peserta` dan kemas kini **No. meja**. Jika peserta sudah hadir, tiket dan semakan QR memaparkan meja baharu serta-merta. Kosongkan medan untuk membuang meja.
5. Tiket, PNG/PDF dan `/admin/imbas` memaparkan meja hanya jika ada nilai.

### Pelan dewan (lokasi meja)

Jika no. meja peserta sepadan dengan meja dalam pelan dewan, tiket `/kad/[token]` memaparkan butang **Lihat lokasi meja**. Butang ini membuka pelan dengan meja peserta bercahaya emas dan laluan dari pintu masuk. Pelan tidak dimasukkan ke dalam PNG/PDF. Jika tiada padanan, tiket hanya memaparkan no. meja seperti biasa.

1. Pelan semasa ialah **cadangan**, berdasarkan slaid "Cadangan Susun Atur Dewan" (dewan 61.8 m x 32.4 m): pentas utama dan LED di dinding kiri, LED di dinding atas, band di bawah kiri, Teknikal di bawah, karpet merah berbentuk L dari Pintu Masuk (bawah) ke Meja VVIP di sebelah pentas, dan 108 meja bulat.
2. Penomboran cadangan (menunggu pengesahan urus setia): **VVIP**; **blok atas 1–59** (4 barisan x 12 meja, barisan ke-5 11 meja); **blok kiri bawah 60–83** (4 x 6); **blok kanan 84–108** (5 x 5). Dalam setiap blok, barisan dari atas (dinding LED) ke bawah, setiap barisan dari kiri (sebelah pentas) ke kanan.
3. Isi `NO. MEJA` dalam Excel dengan label yang sama, contohnya `12` atau `VVIP`. Padanan tidak mengira huruf besar/kecil, ruang atau awalan "Meja" (`meja 12`, `vvip` juga sepadan).
4. Buka **Pelan dewan** (`/admin/pelan`) untuk melihat pelan penuh, bilangan peserta dipradaftar setiap meja dan senarai no. meja yang **tidak sepadan** dengan pelan (biasanya salah ejaan). Medan **Pratonton meja peserta** menunjukkan paparan yang dilihat peserta.
5. Untuk mengubah susun atur atau penomboran, edit senarai `tables` (label, x, y, jenis) serta ruang (`areas`), karpet merah dan pintu dalam `lib/hall-layout.ts`; panduan ada dalam komen fail tersebut. Jalankan `npm test` (ujian label unik, tiada pertindihan dan laluan tidak melintasi meja lain), semak `/admin/pelan`, kemudian deploy. Tiada perubahan database diperlukan.

Format yang diterima termasuk `.xlsx`, `.xls`, `.xlsm` dan `.xlsb`. CSV tidak diterima. Had satu fail ialah 2 MB dan 1–1,000 peserta. Fail berkata laluan perlu disimpan semula tanpa kata laluan. Formula mesti ditampal sebagai nilai; makro tidak dijalankan.

Semak pratonton bertopeng sebelum import. Satu baris tidak sah atau pendua menyebabkan seluruh kelompok ditolak. Jika sambungan terputus selepas import dihantar, muat semula senarai dan semak hasilnya sebelum mengimport semula, kerana import berulang akan ditolak sebagai pendua.

Jadual memaparkan KP bertopeng. Laporan **Excel status (tanpa KP)** dan **Laporan Excel kehadiran** tidak mengandungi KP, tetapi masih mengandungi nama, kementerian/agensi, e-mel dan no. meja. Simpan dan edar secara terkawal.

## Hari majlis: pengesahan sendiri

1. Buka `/tayangan` pada skrin dewan dan semak sesi yang betul. QR umum membuka `/daftar?sesi=KOD`. Gunakan skrin penuh.
2. Peserta mengimbas QR dan memasukkan KP yang dipradaftar. Tiada borang awam untuk mendaftar nama baharu.
3. Pengesahan berjaya membuka **tiket digital** dengan No. Peserta, waktu hadir dan meja yang ditetapkan urus setia dalam Excel (jika ada). Cubaan berulang membuka tiket yang sama.
4. Peserta boleh menyimpan tiket sebagai PNG/PDF atau berkongsi melalui telefon.
5. Jika rekod tidak ditemui, peserta ke kaunter. Jangan mengesahkan KP orang lain atau menyalin KP sebenar ke chat/log.

KP ialah mekanisme padanan rekod, bukan OTP atau bukti lokasi. QR umum boleh dikongsi.

## Kaunter urus setia

Buka `/admin/imbas`. Masukkan KP, semak nama, kementerian/agensi dan meja bagi sesi aktif, kemudian sahkan. Database merekod identiti admin bagi pengesahan di kaunter. Pengesahan semula tidak menukar waktu atau nombor asal.

**Semakan QR kad** menerima URL tiket pada hos aplikasi (`/kad/TOKEN` atau `/pasport/TOKEN`) dan memaparkan No. Peserta, meja (jika ada) serta waktu hadir. Kamera memerlukan kebenaran pelayar dan HTTPS. Jika kamera gagal, gunakan input KP.

## Pembetulan rekod

Sebelum hadir, KP boleh dibetulkan melalui borang edit. Selepas hadir, KP dikunci oleh UI dan database. Edit nama atau kementerian/agensi tidak menulis semula maklumat kehadiran yang sudah disahkan; hanya **No. meja** dikemas kini pada tiket. Pembetulan identiti selepas hadir perlu melalui pentadbir database dengan sandaran dan jejak perubahan; tiada butang gabung atau tukar identiti.

## Cabutan bertuah

Buka `/admin/cabutan` pada tablet pengendali, dan **Paparan dewan** (`/admin/cabutan/paparan`) pada skrin projektor. Kedua-dua peranti perlu log masuk admin.

1. Di **Tetapan cabutan**, tetapkan jumlah pemenang untuk sesi (1–10,000). Jumlah tidak boleh kurang daripada pemenang sedia ada.
2. Setiap klik memilih seorang pemenang. Database memilih secara rawak daripada peserta yang **sudah hadir**, **tidak dikecualikan** dan **belum pernah menang** dalam sesi itu, kemudian nombor bergilir sebelum keputusan dipaparkan.
3. Untuk mengecualikan peserta (contohnya VIP atau urus setia), tandakan pilihan **Cabutan bertuah** di bawah **Pengecualian cabutan** pada halaman Peserta. Pilihan ini boleh ditetapkan sebelum atau selepas hadir.
4. Skrin memaparkan pemenang terkini, baki cabutan dan senarai semua pemenang. Projektor dikemas kini secara langsung dan menyemak semula database jika sambungan terputus.

Jika permintaan timeout atau halaman disegar semasa cabutan, gunakan **Cuba semula** supaya ID cabutan yang sama digunakan. Jangan mulakan cabutan baharu untuk menggantikan keputusan yang mungkin sudah disimpan, dan jangan kosongkan storan pelayar semasa cabutan belum selesai. Tetapkan seorang pengendali pentas sahaja.

## Menutup majlis dan laporan

Tutup pengesahan pada dashboard apabila selesai. Pengesahan baharu ditolak apabila sesi ditutup; tiket yang sudah diterima masih boleh dibuka. QR umum tidak dipaparkan apabila tiada sesi aktif.

Dashboard memaparkan jumlah dipradaftar, hadir, belum hadir dan kadar kehadiran, disemak setiap 10 saat. Muat turun laporan Excel di `/admin/peserta` selepas trafik reda, dan padankan jumlahnya dengan dashboard sebelum memuktamadkan laporan.

Semua perubahan pada sesi, peserta, kehadiran, atur cara dan pemenang direkod di `/admin/audit`.

## Keselamatan dan pemulihan

- Aplikasi bercakap dengan database melalui gateway server sahaja. Panggilan terus ke Supabase dengan kunci awam ditolak.
- Jika aplikasi gagal membaca data selepas perubahan konfigurasi, semak `APP_SECURITY_SECRET` di Vercel sepadan dengan digest dalam `security_private.server_keys`. Sebagai langkah kecemasan, gateway boleh dibatalkan dengan `ALTER ROLE authenticator RESET pgrst.db_pre_request; NOTIFY pgrst,'reload config';`.
- Jangan edarkan token tiket, senarai KP atau kredensial admin.
