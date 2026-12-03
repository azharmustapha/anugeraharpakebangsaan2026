# White & Denim — Kelab JPA

Tarikh: 27 Oktober 2026 (Asia/Kuala_Lumpur)
Status: Diluluskan pengguna pada 27 Oktober 2026. Implementasi tempatan tersedia; migrasi database sebenar dan deployment belum dijalankan.

Semakan pembina bebas pada 27 Oktober 2026: tiada persoalan penting tambahan. Pengguna kemudian meluluskan pembangunan dan menegaskan semua halaman lama, termasuk admin dan paparan, mesti dikekalkan.

Mockup interaktif disediakan di luar kod produk, dalam direktori visualisasi chat. Ia merangkumi tab pengesahan, kad kehadiran dan roda cabutan dengan data sintetik. Butang eksport hanya menerangkan fungsi yang akan disambungkan; putaran ialah simulasi, bukan cabutan database sebenar.

## Arahan yang telah ditetapkan pengguna

- Gantikan keseluruhan konsep Meta Airlines, termasuk warna, bahasa dan reka bentuk, dengan White & Denim.
- Penganjur semasa ialah Kelab JPA, menggantikan BRSA.
- Gantikan konsep pasport dengan bentuk yang sesuai dengan tema.
- Gunakan wheel of fortune untuk cabutan bertuah.
- Pegawai pendaftar membuat prapendaftaran peserta.
- Pada hari majlis, peserta mengimbas QR umum di dewan, kemudian memasukkan nombor kad pengenalan untuk mengesahkan kehadiran sendiri. Pilihan ini disahkan pengguna dalam chat.
- Urus setia juga boleh memasukkan nombor kad pengenalan bagi mengesahkan kehadiran.
- Kemas kini semua dokumentasi yang terkesan, termasuk reka bentuk, konsep dan database.
- Pengguna meminta melihat mockup sebelum reka bentuk dimuktamadkan.

## Hasil yang mahu dicapai

Sistem mengurus dua perkara yang berbeza: senarai jemputan yang dipradaftar dan rekod peserta yang benar-benar mengesahkan kehadiran. Prapendaftaran tidak menaikkan jumlah hadir dan tidak memasukkan peserta ke cabutan. Selepas pengesahan, peserta menerima Kad Kehadiran digital Kelab JPA dan boleh menyimpan PNG/PDF.

Semua halaman semasa, termasuk login, dashboard, sesi, atur cara, skrin dewan, pengimbas dan cabutan, menggunakan identiti White & Denim yang sama. Tiada pesawat, boarding pass, label penerbangan, logo Meta Airlines atau pautan Jom Kenali BRSA dalam pengalaman baharu.

## Arah visual — cadangan pembina

- Putih `#FFFFFF` ialah permukaan utama; putih kebiruan `#F2F6FA` untuk ruang sekunder.
- Denim gelap `#234D77` untuk tindakan utama dan permukaan tumpuan.
- Denim sederhana `#587EA3`, denim pudar `#BFD1E0`, dan dakwat `#142D45` melengkapkan palet.
- Tekstur tenunan dan garisan jahitan halus digunakan pada beberapa permukaan denim sahaja. Kebolehbacaan diutamakan.
- Tajuk bertema mempunyai karakter editorial yang lembut; borang, jadual dan angka menggunakan sans serif yang jelas. Font akhir dipilih semasa pelaksanaan tanpa menambah kebergantungan rangkaian yang tidak diperlukan.
- Kad Kehadiran berbentuk kad ahli/akses majlis dengan panel denim dan nombor peserta besar; bukan tiket penerbangan.
- Roda cabutan menjadi elemen utama di skrin pentas. Skrin lain menggunakan susun atur tenang dan ruang putih.
- Responsif, kawalan papan kekunci, fokus jelas dan pilihan reduced motion kekal disokong.
- Tiada logo rasmi Kelab JPA dibekalkan; gunakan wordmark teks yang jelas, bukan rekaan yang mendakwa sebagai logo rasmi.

## Penambahbaikan halaman utama — 27 Oktober 2026

Atas permintaan pengguna selepas pembangunan awal, halaman utama diperhalus: tajuk sesi sebenar menjadi tajuk halaman; kad majlis menggabungkan tema bertipografi serif, tekstur denim dan aksen label kain, diikuti tarikh, masa, lokasi, kod pakaian dan jumlah hadir. Panel putih di sebelahnya menonjolkan input KP serta tindakan pengesahan. Kad tersimpan menggantikan borang bagi pelayar yang mempunyai token sesi tersebut. Pautan atur cara dan panduan tiga langkah berada berdekatan. Paparan telefon disusun menegak dengan pautan pantas ke pengesahan/kad. Kontrak database, QR dewan dan aliran pengesahan kekal sama.

## Aliran prapendaftaran — cadangan pembina

Pegawai pendaftar menggunakan akaun pentadbir allowlist sedia ada. Untuk keluaran ini, pegawai pendaftar dan urus setia ialah fungsi kerja di bawah akses admin yang sama; tiada peranan atau kuasa baharu yang berasingan.

1. Pilih sesi perhimpunan.
2. Masukkan nama penuh, nombor KP, bahagian/unit dan e-mel pilihan.
3. Sistem menormalkan nombor KP kepada 12 digit, mengekalkan sifar di hadapan. Ruang dan tanda sempang dibenarkan sebagai format; huruf atau aksara lain ditolak.
4. Keunikan menggunakan sesi + nombor KP. Dua orang dengan nama sama dibenarkan jika nombor KP berbeza.
5. Rekod baharu berstatus dipradaftar/belum hadir. Tiada masa hadir atau nombor peserta direka lebih awal.
6. Import CSV disediakan untuk prapendaftaran pukal, dengan pratonton, pengesahan medan dan laporan pendua. Import yang tidak sah ditolak sebelum simpanan; tiada import separa yang dilaporkan sebagai kejayaan penuh.
7. Maklumat peserta yang belum hadir boleh dibetulkan oleh pendaftar. Selepas hadir, nombor KP tidak boleh ditukar melalui borang biasa bagi mengelakkan pertukaran identiti dan rekod berganda. Pembetulan identiti kes khas memerlukan proses pentadbiran yang didokumenkan.

## Pengesahan kehadiran

### Peserta sendiri

QR umum pada `/tayangan` membuka `/daftar?sesi=KOD`. Laluan `/daftar` kini bermaksud pengesahan kehadiran, bukan pendaftaran terbuka.

- Paparkan maklumat sesi, penganjur Kelab JPA dan tema White & Denim.
- Peserta memasukkan nombor KP. Tiada borang awam untuk mencipta peserta baharu atau mencari nama.
- Satu tindakan pengesahan memadankan rekod prapendaftaran dan sesi aktif, kemudian merekodkan kehadiran secara atomik.
- Jika tiada padanan, paparkan arahan menghubungi urus setia tanpa mendedahkan senarai peserta atau butiran orang lain.
- Cubaan berulang bagi nombor KP/sesi yang telah hadir membuka kad sama; tidak menghasilkan peserta, nombor atau masa hadir baharu.
- Sesi tertutup menolak pengesahan baharu. Pautan kad yang sudah diterima masih boleh dibuka.
- Nombor KP ialah mekanisme padanan yang diminta pengguna, bukan pengesahan identiti berasaskan OTP atau bukti lokasi fizikal. Tiada tuntutan sedemikian dipaparkan dalam UI.

### Urus setia

Skrin pengesahan admin menyediakan input nombor KP serta imbas QR Kad Kehadiran. Input nombor KP menunjukkan ringkasan peserta hanya kepada admin; urus setia kemudian menekan Sahkan hadir. Pengesahan merekodkan masa dan identiti admin yang bertindak.

QR kad mengandungi pautan token kad, tidak mengandungi nombor KP. Pengimbas menerima pautan kad baharu dan token lama yang sah; hos/path pautan diperiksa dan token diekstrak dengan selamat. Kad mesti sepadan dengan sesi yang sedang aktif untuk pengesahan semasa.

## Kad Kehadiran

- Nama paparan: Kad Kehadiran Kelab JPA. Nombor yang dipaparkan: No. Peserta.
- Kandungan: nama, bahagian/unit, nombor peserta, tajuk sesi, tarikh, lokasi dan masa kehadiran.
- Tiada nombor KP atau e-mel dalam kad, QR, RPC kad awam atau fail eksport kad.
- QR membuka kad/token peserta yang betul, menggantikan pautan folder BRSA.
- PNG dan PDF menggunakan komponen kad yang sama; pautan QR dalam PDF boleh diklik.
- Cadangan URL utama `/kad/[token]`; `/pasport/[token]` dikekalkan sebagai laluan serasi bagi pautan sedia ada.
- Storage baharu menggunakan awalan Kelab JPA; token tersimpan melalui awalan lama masih boleh dibaca dan dipindahkan secara beransur.
- Apple/Google Wallet tidak termasuk dalam perubahan ini.

## Cabutan wheel of fortune

- Roda bersektor dengan penunjuk tetap, butang Putar roda dan paparan pemenang selepas roda berhenti.
- Hanya peserta yang sudah mengesahkan kehadiran layak. Peserta dipradaftar tetapi belum hadir tidak masuk roda.
- Pemenang terdahulu dikecualikan. Peraturan lama mengecualikan nombor 1–5 dikekalkan sebagai andaian pembina sehingga pengguna mengubahnya; perlu dinyatakan dalam UI/dokumentasi.
- RPC baharu memilih serta menyimpan pemenang di database dalam satu transaksi. Animasi roda menunjukkan keputusan yang telah disimpan, bukan memilih pemenang lain di pelayar.
- Setiap putaran mempunyai ID permintaan unik untuk cubaan semula yang idempotent. Timeout tidak membenarkan putaran kedua menggantikan keputusan yang mungkin sudah disimpan.
- Putaran serentak daripada dua pelayar tidak boleh memberikan kemenangan kedua kepada peserta sama.
- Data calon disegarkan sebelum putaran. Jika ramai peserta, roda menggunakan nombor peserta ringkas dan senarai calon berasingan; tidak mengecilkan ratusan nama hingga tidak boleh dibaca.
- Reduced motion memendekkan animasi dan masih menunjukkan keputusan yang sama.
- Sejarah pemenang kekal dan dipulihkan selepas refresh. Kegagalan simpanan tidak diumumkan sebagai kemenangan yang disahkan.

## Struktur data dan keselamatan — cadangan pembina

Kekalkan Next.js, React, Supabase SSR/Auth/RLS, PostgreSQL dan alat eksport sedia ada. Tidak menukar platform atau menambah servis penghantaran e-mel.

Tambah jadual prapendaftaran `pendaftaran_peserta`, terikat kepada `perhimpunan`, dengan nama, nombor KP sebagai teks, bahagian/unit, e-mel pilihan, masa dan identiti pendaftar. Indeks unik ialah `(perhimpunan_id, no_kp)`.

Jadual `kehadiran_peserta` kekal sebagai rekod hadir dan ditambah rujukan unik `pendaftaran_id`, kaedah pengesahan dan identiti admin yang mengesahkan jika berkenaan. Nama/bahagian/e-mel disalin ketika pengesahan. Kaunter nombor per sesi terus mengagihkan nombor ketika pengesahan berjaya.

Kekangan unik nama per sesi yang lama diganti bagi rekod baharu dengan kekangan berdasarkan prapendaftaran. Rekod lama kekal boleh dibaca. Rekod lama tidak diberi nombor KP atau persetujuan yang direka.

Sediakan RPC terhad bagi prapendaftaran/import/pembetulan admin, pengesahan awam, pengesahan admin, kiraan hadir, kad token dan cabutan atomik. Pintu masuk `register_attendance` lama yang membenarkan pendaftaran awam digugurkan atau dibatalkan hak pelaksanaannya dalam keluaran baharu. Laluan simpan pemenang yang dipilih oleh klien turut dihentikan apabila cabutan berpindah ke server.

Nombor KP hanya boleh dibaca oleh admin yang diberi akses. Paparan jadual menggunakan nombor bertopeng secara lalai; input carian pengesahan menerima nombor penuh. Nombor KP tidak dimasukkan ke URL, localStorage, log, analitik atau eksport CSV biasa. CSV standard membezakan dipradaftar dan hadir tanpa memasukkan nombor KP penuh. Import ialah saluran masuk data, bukan eksport identiti awam.

Operasi awam hanya memulangkan hasil pengesahan dan token kad yang diperlukan. Tiada SELECT awam ke jadual prapendaftaran atau kehadiran. Operasi admin masih memerlukan allowlist dan RLS. Kawalan kadar permintaan pada persekitaran deployment mesti dinyatakan; kawalan dalam memori satu proses tidak boleh didakwa melindungi deployment berbilang instans.

Status satu sesi aktif dan transaksi pengesahan-versus-tutup mesti kekal terjamin di database. Semua masa menggunakan timestamp database dan dipaparkan dalam Asia/Kuala_Lumpur.

## Data sedia ada dan penukaran penganjur

- Migrasi baharu bersifat tambahan dan mengekalkan sesi, token, nombor peserta dan sejarah pemenang sedia ada.
- Rekod kehadiran lama dianggap rekod hadir lama; tidak dijadikan rekod prapendaftaran dengan identiti palsu.
- Jangan menulis semula tajuk, kod sesi, agenda atau penganjur sejarah secara pukal hanya kerana identiti aplikasi bertukar.
- Sesi baharu menggunakan penganjur Kelab JPA dan tema White & Denim. Tambah metadata penganjur serta kawalan edit maklumat sesi untuk mengemas kini sesi semasa secara sengaja melalui admin.
- Import agenda BRSA2026 yang lama kekal sebagai artifak sejarah; tidak dijalankan pada sesi Kelab JPA.
- Asset Meta Airlines/BRSA tidak dirender oleh UI baharu. Fail lama yang diperlukan untuk sejarah tidak dianggap sebagai identiti semasa.
- `schema.sql` pemasangan baharu dan migrasi upgrade mesti menghasilkan kontrak fungsi/polisi yang setara.

## Dokumentasi yang perlu dikemas kini semasa implementasi

1. README: aliran baharu, peranan operasi, laluan, tema, kad, roda, setup dan had.
2. TODO: keluarkan status lama yang tidak tepat; asingkan fungsi siap daripada semakan deployment.
3. CHANGELOG: versi perubahan konsep dan perubahan kontrak database.
4. Panduan database-upgrade: turutan migrasi, backup, data lama, KP, RLS, pengesahan, cabutan dan rollout serentak.
5. Panduan nombor pasport: istilah No. Peserta, agihan ketika pengesahan dan keserasian nombor lama.
6. Panduan e-mel/akur janji: jelaskan bahawa e-mel prapendaftaran ialah pilihan dan persetujuan lama tidak direka semula; dokumen asal dilabel sejarah apabila tidak lagi terpakai.
7. Kedua-dua panduan load testing: payload dan senario prapendaftaran/pengesahan/roda, sasaran ujian dan bukti yang masih belum tersedia.
8. Spesifikasi, pelan dan ledger lama: tambah notis sejarah/superseded serta pautan kepada spesifikasi baharu. Kandungan rekod sejarah tidak ditulis semula seolah-olah perubahan ini wujud pada tarikh lama.
9. Panduan operasi baharu bagi pegawai pendaftar dan urus setia, contoh CSV sintetik, serta kontrak data/RPC.
10. Docker/env/example dan skrip ujian dikemas kini jika kontrak deployment berubah.

## Pengesahan penerimaan

- Audit semua skrin untuk identiti lama dan istilah penerbangan.
- Uji prapendaftaran tunggal/pukal, KP berformat/sifar depan/pendua, nama sama dengan KP berbeza dan pengguna bukan admin.
- Uji pengesahan sendiri/admin, belum dipradaftar, sesi tertutup, pengesahan berulang, transaksi serentak dan nombor peserta stabil.
- Count, dashboard, CSV dan calon roda mesti membezakan prapendaftaran daripada hadir.
- Uji RPC awam tidak memulangkan KP/e-mel/senarai peserta; QR/token tidak mengandungi KP.
- Uji kad lama/baharu, QR pengimbas, PNG/PDF dengan pautan yang sepadan.
- Uji cabutan tanpa calon, pengecualian, simpanan atomik, cubaan semula, dua pelayar dan sejarah.
- Jalankan unit/PGlite, TypeScript, ESLint dan production build. Ujian sambungan sebenar hanya pada projek ujian yang dikenal pasti.
- Semak halaman mudah alih, desktop dan fullscreen dewan dengan browser; peranti kamera sebenar dilaporkan berasingan jika tidak tersedia.

## Batas kerja semasa

Mockup ialah bahan reka bentuk; kod produk kini melaksanakan arah yang diluluskan. Migrasi live, provisioning akaun dan deployment produksi ialah operasi berasingan dan tidak didakwa selesai melalui penghantaran kod tempatan. Semakan akhir dan keputusan ujian direkodkan dalam pelan pelaksanaan.
