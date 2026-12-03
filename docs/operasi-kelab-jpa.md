# Operasi majlis Kelab JPA — White & Denim

Panduan untuk pegawai pendaftar dan urus setia. Kedua-duanya menggunakan akaun Supabase Auth yang berada dalam allowlist admin sedia ada. Tiada peranan berasingan atau akaun awam peserta diperlukan.

## Sebelum majlis

1. Pastikan aplikasi dan database menggunakan keluaran/migrasi yang sepadan. Selesaikan semakan staging dalam [panduan database](database-upgrade.md).
2. Log masuk di `/admin/login`. Cipta sesi atau pilih sesi yang hendak digunakan. Sesi baharu menggunakan penganjur Kelab JPA dan tema lalai White & Denim.
3. Semak tajuk, tarikh, masa, lokasi dan kod sebelum mengedarkan QR. Pemasangan baharu mempunyai sesi demo aktif `KJPA-DEMO`; edit metadata/tarikh/lokasi sebenar atau cipta sesi majlis yang betul sebelum digunakan.
4. Sesi sejarah dikekalkan bersama metadata penganjur sejarah. Menyimpan **Edit maklumat sesi** melalui dashboard sengaja menetapkan penganjur Kelab JPA; jangan membuat perubahan itu pada rekod sejarah yang sepatutnya kekal.
5. Buka `/admin/peserta`, pilih sesi dan pradaftar jemputan. Jumlah dipradaftar ialah senarai jemputan, bukan jumlah hadir.

## Pradaftar individu dan Excel

Nama penuh, nombor KP dan bahagian/unit diperlukan. E-mel pilihan. KP disimpan sebagai teks 12 digit; ruang/tanda sempang dibenarkan pada input. Dua nama sama dibenarkan jika KP berbeza. KP sama dalam sesi yang sama ditolak, termasuk apabila format tanda sempangnya berbeza.

Muat turun **templat Excel** pada skrin Peserta. Format yang diterima: `.xlsx`, `.xls`, `.xlsm`, `.xlsb`, `.xltx`, `.xltm`, `.xlt`, `.xlam`, `.xla`, `.xlm`, `.xlw` dan `.xml` Excel (SpreadsheetML). CSV tidak diterima untuk import. Helaian pertama sahaja dibaca. Had satu fail ialah 2 MB dan 1–1,000 peserta; lajur e-mel boleh ditinggalkan atau dikosongkan. Fail dilindungi kata laluan perlu dibuka dan disimpan tanpa kata laluan sebelum import.

Tajuk lajur ialah `Nama Pegawai`, `No. KP`, `Bahagian / Unit` dan `E-mel (pilihan)`; nama `nama_pegawai`, `no_kp`, `bahagian_unit` dan `emel` juga diterima. Lajur tambahan atau berulang ditolak. Tetapkan KP sebagai **teks** supaya sifar di hadapan tidak hilang; templat telah menyediakan format teks untuk 1,000 sel KP. Sifar yang telah hilang tidak diteka. Formula mesti ditampal sebagai nilai sebelum import; makro tidak dijalankan.

Contoh berikut sintetik sahaja; jangan gunakan sebagai identiti sebenar:

| Nama Pegawai | No. KP (teks) | Bahagian / Unit | E-mel (pilihan) |
| --- | --- | --- | --- |
| PESERTA CONTOH A | 990000000001 | UNIT CONTOH | |
| PESERTA CONTOH, B | 990000000002 | UNIT CONTOH | peserta@example.invalid |

Pilih fail dan semak pratonton bertopeng. Butang import menghantar seluruh kelompok selepas semakan. Satu baris tidak sah/pendua menyebabkan seluruh transaksi ditolak. Jika sambungan terputus selepas penghantaran, muat semula senarai dan semak hasil sebelum mengimport semula; prapendaftaran kelompok tidak mempunyai ID permintaan idempoten dan retry selepas simpanan berjaya akan ditolak sebagai pendua.

Jadual memaparkan KP bertopeng. Carian/edit KP penuh hanya dalam konteks admin, bukan URL atau storage pelayar. Laporan **CSV status (tanpa KP)** membezakan belum hadir/hadir, dengan No. Peserta dan waktu hanya selepas hadir. Ia bukan fail untuk import semula kerana laporan tidak mengandungi KP. Fail laporan masih boleh mengandungi nama/unit/e-mel; simpan dan edar secara terkawal.

## Hari majlis: pengesahan sendiri

1. Buka `/tayangan` dan semak sesi yang betul. QR umum membuka `/daftar?sesi=KOD`. Gunakan pilihan skrin penuh untuk dewan.
2. Peserta mengimbas QR lalu memasukkan KP yang dipradaftar. Tiada borang awam untuk mencipta nama baharu atau mencari senarai jemputan.
3. Pengesahan berjaya membuka Kad Kehadiran. No. Peserta dan waktu hadir datang daripada database. Cubaan berulang semasa sesi aktif membuka kad sama.
4. Peserta boleh menyimpan PNG/PDF atau menggunakan perkongsian peranti jika disokong. PDF mempunyai pautan QR boleh klik.
5. Jika rekod tidak ditemui, peserta ke kaunter. Jangan mengesahkan KP orang lain atau menambah KP sebenar ke chat/log untuk diagnosis.

KP ialah mekanisme padanan rekod, bukan OTP atau bukti lokasi fizikal. QR umum boleh dikongsi; jangan mendakwa sistem mengesahkan kehadiran geografi secara automatik.

## Kaunter urus setia

Buka `/admin/imbas`. Masukkan KP, semak ringkasan nama/unit bagi sesi aktif dan tekan pengesahan. Database merekodkan identiti admin untuk kehadiran baharu yang disahkan kaunter. Pengesahan semula tidak menggantikan waktu/nombor/kaedah rekod asal.

Pengimbas menerima URL kad pada hos aplikasi dengan path `/kad/TOKEN` atau `/pasport/TOKEN`, serta token lama yang sah. URL hos lain, path salah dan sesi yang tidak aktif ditolak. QR kad tidak mengandungi KP. QR daripada kad yang sudah hadir menyemak rekod hadir sedia ada; ia bukan cara mempradaftar orang yang belum berada dalam senarai.

Kamera memerlukan kebenaran pelayar/peranti dan konteks HTTPS yang sesuai. Jika kamera gagal, gunakan input KP di kaunter. Semak kamera telefon sebenar sebelum acara; ujian kod tidak menggantikan ujian peranti.

## Pembetulan dan rekod lama

Sebelum hadir, pendaftar boleh membetulkan KP melalui borang edit. Selepas hadir, KP dikunci oleh UI dan database. Edit nama/unit/e-mel prapendaftaran tidak menulis semula snapshot kehadiran yang telah disahkan. Jika perlu membetulkan identiti atau rekod hadir selepas pengesahan, hentikan tindakan terhadap peserta itu dan minta pentadbir database/pemilik data menilai rekod berkaitan melalui proses pentadbiran terkawal: sandaran, bukti identiti yang sesuai, semakan rekod hadir/cabutan, perubahan berjejak dan pengesahan selepas pembetulan. Tiada butang pertukaran identiti atau gabung rekod automatik disediakan.

Kehadiran sejarah tanpa KP/prapendaftaran kekal sah sebagai rekod lama. Ia termasuk dalam count/dashboard/cabutan mengikut syarat biasa. Jangan mencipta prapendaftaran baharu untuk mengesahkan semula orang sama dalam sesi sejarah tanpa semakan pemilik data, kerana tiada padanan nama automatik kepada rekod lama.

## Cabutan bertuah

Buka `/admin/cabutan` pada tablet VIP bagi sesi aktif, kemudian buka **Paparan utama** (`/admin/cabutan/paparan`) pada skrin dewan sebelum cabutan bermula. Kedua-dua peranti memerlukan login admin. Hanya rekod **hadir**, No. Peserta lebih daripada 5 dan belum menang layak. Database memilih dan menyimpan pemenang bersama snapshot calon sebelum nombor/nama bergilir selama 2 saat, kemudian keputusan tersimpan dipaparkan.

Skrin utama menyemak keputusan setiap 0.5 saat. Keputusan baharu dipaparkan mengikut turutan, satu demi satu, dengan sela paparan pemenang 1.5 saat jika ada barisan. Sejarah ketika halaman mula dibuka tidak dimainkan semula. Grid Slot 1 memuat 75 nombor (cabutan 1–75) dan Slot 2 memuat 80 nombor (76–155), diikuti cabutan utama tanpa had tetap (156 dan seterusnya). Pemenang dipilih secara rawak tanpa nama atau kuota pencabut. Pilihan **Sela masa** dan **Skrin penuh** dikawal pada skrin dewan; cabutan baharu beralih ke paparan langsung secara automatik. Cabutan utama boleh diteruskan selagi masih ada peserta yang layak.

Jika permintaan timeout atau halaman disegar ketika cabutan belum disahkan, gunakan tindakan sambung/cuba semula bagi ID cabutan yang sama. Jangan membuka cabutan baharu untuk menggantikan keputusan yang mungkin sudah disimpan. Sejarah pemenang dipulihkan daripada database. ID pending disimpan pada pelayar; jangan membersihkan storan pelayar semasa permintaan belum dipastikan. Dua admin masih dilindungi transaksi dan keunikan pemenang, tetapi koordinasikan seorang pengendali pentas untuk mengelakkan dua pengumuman berbeza.

Skrin reduced motion mengelakkan pertukaran bingkai/animasi nombor; keputusan yang sama tetap didedahkan selepas 2 saat. Kegagalan respons/simpanan tidak diumumkan sebagai kemenangan disahkan.

## Menutup majlis dan laporan

Tutup pengesahan pada dashboard apabila selesai. Pengesahan baharu dan retry check-in melalui KP ditolak apabila sesi tertutup; kad melalui token yang sudah diterima masih boleh dibuka. QR umum tidak dipaparkan apabila tiada sesi aktif.

Dashboard memaparkan jumlah dipradaftar, semua kehadiran, jemputan belum hadir dan kadar kehadiran jemputan. Kadar ini menggunakan rekod hadir yang dipautkan kepada prapendaftaran; rekod kehadiran lama tidak menaikkan peratus tersebut. Carta bahagian dan ketibaan menyertakan semua rekod hadir, dengan masa Malaysia. Data disemak setiap 10 saat; mesej ralat menggantikan statistik apabila bacaan gagal.

Senarai lengkap dan kedua-dua laporan CSV berada di `/admin/peserta`. **CSV status (tanpa KP)** menyertakan semua jemputan serta rekod hadir lama; **Laporan CSV kehadiran** menyertakan peserta hadir sahaja. Semua peserta hadir mempunyai tindakan **Buka kad**, **Salin pautan** dan **Jana semula kad**, termasuk muat turun PNG/PDF. Rekod prapendaftaran turut boleh diedit. Kedua-dua laporan tidak mengandungi KP. Paginasi memuat semua halaman, tetapi bacaan semasa penulisan serentak bukan snapshot transaksi; selepas majlis reda, refresh dan padankan count sebelum memuktamadkan laporan.

Simpan fail menurut proses organisasi. Jangan edarkan token kad, senarai KP atau kredensial admin. Migrasi, rate limit deployment, ujian kapasiti, backup dan polisi retensi ialah tanggungjawab rollout sebenar; kod tempatan tidak membuktikan semuanya telah dilakukan.
