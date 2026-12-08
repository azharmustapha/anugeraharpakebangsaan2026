# Log Perubahan (Changelog)

## 8 Disember 2026 — Pelan dewan: Cadangan Susun Atur Dewan

- `lib/hall-layout.ts` kini mengikut slaid "Cadangan Susun Atur Dewan" (61.8 m x 32.4 m): pentas utama dan LED di dinding kiri, rostrum, piala, band, Teknikal, LED dinding atas dan karpet merah berbentuk L dari Pintu Masuk ke Meja VVIP. 109 meja: VVIP, blok atas 1–59, blok kiri bawah 60–83, blok kanan 84–108 (penomboran cadangan, menunggu pengesahan). Label VIP 1–8 lama dibuang.
- Laluan pada tiket kini mengikut karpet merah dan celah antara barisan/lajur (`hallRoute`); ujian memastikan laluan ke setiap meja tidak melintasi meja lain. Tiada perubahan database.

## 8 Disember 2026 — Pelan dewan: lokasi meja peserta

- Butang **Lihat lokasi meja** pada tiket `/kad/[token]` (hanya jika no. meja sepadan dengan pelan) membuka pelan dewan SVG: meja peserta bercahaya emas, label "Meja anda" dan laluan dari pintu masuk. Animasi dimatikan jika pengguna memilih kurang gerakan. Pelan tidak dimasukkan ke PNG/PDF.
- Halaman baharu `/admin/pelan` (modul **Pelan dewan**): pelan penuh dengan bilangan peserta dipradaftar setiap meja, pratonton meja peserta dan senarai no. meja prapendaftaran yang tidak sepadan dengan pelan.
- Susun atur sementara daripada lakaran tangan disimpan dalam `lib/hall-layout.ts` (60 meja: VIP 1–8, blok kiri 1–24, blok kanan 25–52; penomboran menunggu pengesahan). Tiada perubahan database.

## 8 Disember 2026 — Nama majlis: Majlis Pengiktirafan ARPA

- Nama majlis ditukar daripada "Anugerah ARPA Kebangsaan 2026" kepada **Majlis Pengiktirafan Agenda Reformasi Perkhidmatan Awam (ARPA) Tahun 2026** pada metadata, laman utama, navbar, footer, log masuk, pentadbiran, kaunter, tiket, PNG/PDF, tayangan, cabutan bertuah dan karya seni (`arpa-invitation.svg`, `arpa-banner.svg`). Bentuk ringkas **Majlis Pengiktirafan ARPA 2026** digunakan di ruang sempit (tajuk PDF/kongsi, reben, skrin cabutan).
- Penganjur kini **Urus Setia Majlis Pengiktirafan ARPA**. Nama pada tiket dibenarkan berbalut ke baris kedua; wordmark navbar dikecilkan pada skrin ≤400px.
- Migrasi 23 juga menukar nilai lalai penganjur dan tema `create_event`/`update_event_details` serta lalai lajur `perhimpunan.penganjur`. Sesi sedia ada tidak dikemas kini secara pukal.
- Nama repositori, pakej, projek Vercel, cookie dan pengecam teknikal tidak berubah.

## 8 Disember 2026 — Kementerian/Agensi dan susunan meja manual

- Label **Bahagian / Unit** ditukar kepada **Kementerian/Agensi** pada templat Excel, borang dan jadual peserta, carian, kaunter, dashboard, tiket, laporan Excel dan mesej pengesahan. Nama lajur database `bahagian_unit` dikekalkan. Header Excel lama (`BAHAGIAN`, `BAHAGIAN / UNIT`, `UNIT`) masih diterima.
- Susunan meja kini disediakan secara manual oleh urus setia: lajur pilihan `NO. MEJA` (teks 1–20 aksara, contohnya `12`, `VIP 1`, `A3`) pada templat Excel, import, borang pradaftar dan edit peserta.
- Pengesahan kendiri dan kaunter menyalin meja daripada prapendaftaran. Agihan rawak dan penolakan "Semua meja telah penuh" dibuang. Edit meja selepas hadir mengemas kini tiket dan semakan QR serta-merta.
- Tetapan **jumlah meja / peserta semeja** dibuang daripada daftar dan edit sesi; lajur lama dikekalkan tanpa digunakan.
- Tiket, PNG/PDF dan `/admin/imbas` memaparkan meja hanya jika ada nilai. Laporan Excel menambah lajur `NO. MEJA`; jadual peserta menambah lajur No. meja.
- Amaran meja terlebih penuh: medan **Had peserta semeja** (lalai 10) pada panel import; pratonton Excel dan borang tambah/edit memaparkan meja yang melebihi had, termasuk peserta sedia ada. Amaran sahaja, tanpa perubahan database.
- Migrasi `20261208100000_manual_table_seating.sql` (migrasi 23) disediakan dan `schema.sql` dikemas kini; **belum diterapkan pada database hosted**.

## 8 Disember 2026 — Keselamatan dilaksanakan di produksi

- Sesi admin dalam cookie HttpOnly, log keluar di server, gateway data `/api/data` dengan allowlist, semakan admin di server pada setiap halaman, penyegerakan cabutan melalui server, had kadar dikongsi dan RLS eksplisit (komit `5b3abc7`).
- Migrasi `20261203081200_unified_lucky_draw_exclusion.sql` dan `20261204021421_shared_rate_limits.sql` diterapkan pada database hosted selepas sandaran data. Migrasi Disember lain sudah sedia ada.
- `APP_SECURITY_SECRET` ditetapkan di Vercel, digestnya didaftarkan dan `supabase/enable-rate-limit-gateway.sql` diaktifkan. Panggilan REST terus dengan kunci awam kini ditolak.
- Dokumentasi dikemas kini kepada Anugerah ARPA Kebangsaan 2026: TODO baharu, [panduan operasi majlis](docs/operasi-majlis-arpa.md), status migrasi hosted dan ujian beban.

## 3 Disember 2026 — Pengecualian cabutan tunggal

- Gabungkan pilihan cabutan slot/utama kepada satu **Cabutan bertuah**, termasuk bantuan pada halaman Peserta dan skrin cabutan.
- Mana-mana pengecualian lama kekal berkuat kuasa; satu simpanan admin menghidupkan/mematikan kedua-dua medan legasi secara atomik sebelum atau selepas daftar hadir.
- Selaraskan calon yang dipaparkan dan pilihan server supaya peserta dengan mana-mana pengecualian lama tidak terpilih. Migrasi `20261203081200_unified_lucky_draw_exclusion.sql` diperlukan; belum diterapkan pada database hosted.

## 3 Disember 2026 — Tiket dan agihan meja rawak

- Tambah jumlah meja, peserta semeja dan pratonton kapasiti pada daftar/edit sesi.
- Tetapkan meja secara rawak dalam transaksi pengesahan kendiri atau urus setia; ulang pengesahan mengekalkan tiket/meja dan kapasiti penuh menolak kehadiran baharu.
- Paparkan meja pada tiket digital, eksport PNG/PDF dan semakan QR urus setia.
- Konfigurasi sesi lama mengisi meja peserta hadir secara atomik; perubahan kapasiti mengekalkan meja sedia ada.
- Migrasi `20261203090000_ticket_seating.sql` disediakan untuk database sedia ada; belum diterapkan pada hosted database.

## 3 Disember 2026 — Rombakan cabutan bertuah

- Gantikan susunan slot tetap pada skrin dengan cabutan biasa dan jumlah pemenang sesi yang boleh disimpan admin.
- Reka semula skrin admin dan projektor navy/emas, nombor besar, sejarah pemenang, baki cabutan serta mod paparan penuh dengan fallback pelayar.
- Kuatkuasakan had di database, kekalkan rekod lama dan pulihkan ID cabutan sama selepas refresh/gangguan walaupun sesi sudah ditutup.
- Migrasi `20261203073500_configurable_simple_draw.sql` diperlukan untuk database sedia ada; belum diterapkan pada hosted database.

Ikon aplikasi dan navbar menggunakan Jata Negara rasmi.

Perubahan aplikasi **Anugerah ARPA Kebangsaan 2026** direkodkan di sini. Entri sebelum November 2026 merekodkan projek sumber (Kelab JPA / White & Denim) sebagai sejarah; istilah dan aliran lama di dalamnya bukan kontrak aplikasi semasa.

Format berpandukan piawaian [Keep a Changelog](https://keepachangelog.com/en/1.0.0/) dan projek ini mematuhi [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## Eksport laporan Excel — 2026-10-31

- Tukar laporan kehadiran dan status peserta daripada CSV kepada workbook XLSX dengan lajur sedia ada tanpa nombor KP. Nilai peserta disimpan sebagai teks, termasuk input yang menyerupai formula.

## Tema konsert White & Denim — 2026-10-29

- Ganti muat naik CSV peserta dengan import Excel (workbook, binari, makro, templat dan format lama), pratonton dan templat XLSX dengan lajur KP berformat teks. Had 2 MB/1,000 peserta dan semakan pendua dikekalkan.
- Kemas kini halaman utama, pengesahan, atur cara, tayangan dewan, shell admin dan paparan cabutan dengan identiti putih/denim serta motif muzik statik.
- Tukar identiti header/footer kepada Jabatan Perkhidmatan Awam dan gunakan Jata Negara rasmi yang dihoskan secara tempatan.
- Gaya semula kad selepas pengesahan sebagai Tiket Kehadiran dengan piring hitam, gelombang bunyi dan stub berlubang untuk No. Peserta/QR; selaraskan PNG, PDF dan perkongsian.
- Kekalkan semua token, nombor peserta, pautan lama, rekod sesi, kontrak pengesahan dan logik cabutan. Tiada migrasi pangkalan data diperlukan.
- Abaikan artifak pelayar sementara `.playwright-mcp/` dalam ESLint, selaras dengan `.gitignore`.

## Pembersihan struktur — 2026-10-28

- Buang 11 aset tema lama/ikon templat tanpa rujukan, artifak pelayar sementara serta dependency `clsx` dan `tailwind-merge` yang tidak digunakan.
- Buang geometri roda, validasi borang pendaftaran terbuka lama dan CSS tanpa pengguna. Logik snapshot/retry cabutan dikekalkan dalam `lib/draw-state.ts` bersama ujian berkaitan.
- Selaraskan panduan operasi dan TODO dengan nombor/nama bergilir 2 saat serta paparan 75/75/10. Pemetaan struktur dan keperluan direkodkan dalam [audit projek](docs/project-audit.md).
- Kekalkan migrasi, fixture/ujian sejarah, tema imej sejarah, kad/token lama dan semua laluan aplikasi.

## [Unreleased] - 2026-10-27

### Ditambah
- Prapendaftaran individu/edit dan import CSV berpratonton sehingga 1,000 peserta; nombor KP disimpan sebagai teks 12 digit dan unik setiap sesi.
- Pengesahan kehadiran sendiri/admin menggunakan KP dipradaftar, dengan transaksi idempoten bagi satu peserta/sesi dan audit admin bagi pengesahan baharu di kaunter.
- Laluan utama /kad/[token], Kad Kehadiran Kelab JPA, QR URL token sama hos, PNG/PDF dan pautan QR PDF boleh klik.
- Roda cabutan berdasarkan pilihan server yang disimpan bersama snapshot calon; ID permintaan sama memulihkan keputusan selepas timeout/refresh.
- Metadata penganjur, edit maklumat sesi yang disengajakan dan panduan operasi Kelab JPA.

### Diubah
- Halaman utama diperhalus dengan tajuk sesi sebenar, kad majlis bertekstur denim, butiran tarikh/masa/lokasi, borang putih yang lebih jelas dan pautan pantas pengesahan pada telefon. Kad tersimpan, kiraan hadir dan semua navigasi sedia ada dikekalkan.
- Semua halaman semasa menggunakan White & Denim dan wordmark teks Kelab JPA, menggantikan identiti airline. Istilah paparan ialah Kad Kehadiran dan No. Peserta.
- Prapendaftaran tidak dikira hadir; nombor/waktu/token hanya diberikan ketika check-in berjaya. Nama sama dibenarkan bagi KP berbeza.
- Borang awam hanya menerima KP; e-mel prapendaftaran pilihan dan tiada akur janji awam baharu.
- Laporan status membezakan dipradaftar/hadir, dan laporan CSV biasa tidak menyertakan KP. Kad/QR/RPC kad/PNG/PDF tidak memulangkan KP atau e-mel.
- Sesi baharu menggunakan Kelab JPA dan tema lalai White & Denim. Sesi lama mengekalkan tajuk/tema/agenda dan metadata penganjur sejarah hingga admin sengaja mengeditnya.
- Panduan migrasi, nombor peserta, e-mel/persetujuan sejarah dan ujian beban ditulis semula untuk kontrak baharu. Pelan/spec lama dilabel sejarah.

### Dihentikan dan dikekalkan
- Migrasi menggugurkan RPC pendaftaran terbuka lama serta simpanan pemenang yang dipilih klien.
- Laluan /pasport/[token], nama lajur/fail teknikal lama, token/nombor/pemenang lama dan pembacaan storage lama dikekalkan.
- Pengecualian No. Peserta 1–5 dan pemenang terdahulu kekal. Rekod lama tidak diberi KP atau persetujuan rekaan.

### Pelaksanaan
- Gunakan migrasi 202610270001_white_denim_preregistration.sql selepas semua migrasi terdahulu, bersama aplikasi sepadan; skema pemasangan baharu mengandungi kontrak akhir.
- Tiada migrasi live, provisioning akaun, deployment atau kapasiti 100–400 pengguna didakwa selesai. Kamera/peranti, rate limit teragih dan kapasiti perlu disahkan pada sasaran.

## [0.5.0] - 2026-10-07

### Ditambah
- Log masuk Supabase e-mel/kata laluan dengan allowlist `admin_users`, semakan server dan RLS.
- Migrasi keselamatan berulang, RPC pendaftaran/token pasport/count, token UUID penuh dan cap masa pangkalan data.
- Penciptaan dan pertukaran sesi atomik; satu sesi aktif maksimum, serta kawalan aktif/tutup pada dashboard.
- Ujian unit, PostgreSQL terbenam, SQL rollback dan skrip integrasi Supabase/concurrency pilihan.
- Panduan migrasi dan peruntukan pentadbir dalam `docs/database-upgrade.md`.

### Diubah
- Cookie PIN lama tidak lagi memberi akses; fail `proxy.ts` menggantikan konvensyen middleware lama.
- Kehadiran tidak boleh disenaraikan oleh pengguna awam; pasport memerlukan token dan count menggunakan agregat.
- Pendaftaran tanpa kod mencari sesi aktif; nama berganda tidak memulangkan token pasport orang lain.
- Homepage/tayangan menyegarkan sesi setiap 10 saat; QR ditutup apabila tiada sesi aktif.
- CSV melindungi input formula, meloloskan petikan dan memuat semua halaman rekod. QR urus setia memerlukan sesi aktif.
- Konfigurasi Supabase dibekalkan ketika binaan Docker; fail persekitaran sebenar tidak disalin ke imej.
- Butang Wallet ditandakan belum tersedia; sejarah cabutan kekal sementara pada pelayar.

### Pelaksanaan
- Migrasi SQL dan peruntukan akaun admin masih perlu dilakukan pada projek Supabase sasaran. Binaan tempatan bukan pengesahan pelaksanaan produksi.
- Entri versi terdahulu di bawah merekodkan tingkah laku lama; PIN dan tuntutan Wallet terdahulu telah diganti oleh versi ini.

## [0.4.0] - 2026-09-23

### Ditambah
- **Kawalan Keselamatan & Pengesahan Urus Setia:**
  - Next.js Edge Middleware (`middleware.ts`) untuk menyekat akses tanpa kebenaran ke seluruh laluan `/admin/*` (kecuali `/admin/login`).
  - Halaman Log Masuk Urus Setia (`/admin/login`) berpandukan pengesahan PIN/kata laluan pentadbir dengan penyimpanan cookie sesi selamat (`admin_brsa_auth`).
  - Fungsi Log Keluar Sistem yang memadam cookie sesi pentadbir dan mengalihkan pengguna kembali ke halaman log masuk.

- **Modul Pengimbas Kod QR Pasport Peserta (`/admin/imbas`):**
  - Integrasi enjin pengimbas kamera web/mudah alih menggunakan pustaka `html5-qrcode`.
  - Semakan pengesahan ketulenan pasport peserta secara langsung terhadap jadual `kehadiran_peserta` dalam pangkalan data Supabase.
  - Paparan visual status pasport: Lencana "Pasport Disahkan Tulen" (nama pegawai, bahagian, waktu masuk, dan token) atau status amaran "TIDAK SAH" jika kod tidak wujud.
  - Butang set semula untuk memudahkan urus setia mengimbas peserta seterusnya secara pantas.

- **Eksport Laporan Kehadiran CSV (`/admin`):**
  - Butang tindakan "Laporan CSV" (`handleMuatTurunLaporan`) pada Dashboard Admin untuk menjana dan memuat turun fail senarai kehadiran berformat CSV (`Laporan_Kehadiran_[KOD_SESI].csv`).

- **Pecahan Halaman Khusus Pengurusan Majlis:**
  - Halaman pendaftaran sesi baharu di `app/admin/sesi-baru/page.tsx`.
  - Halaman pengurusan aktiviti atur cara majlis di `app/admin/tentatif/page.tsx`.

- **Menu Tindakan Responsif (Hamburger Dropdown):**
  - Butang menu hamburger pada bahagian atas Dashboard Admin yang menyediakan pautan pintas ke seluruh modul sistem (Utama, Sesi Baharu, Urus Tentatif, Cabutan, Skrin Projektor, Imbas QR, dan Log Keluar).

- **Kebergantungan Pakej Baharu:**
  - Pakej `html5-qrcode` ditambah ke dalam `package.json` bagi menyokong keupayaan pengimbasan kamera.

### Diubah
- **Penyelarasan Identiti & Penjenamaan Rasmi JPA / BRSA:**
  - Menyelaraskan teks dan nama organisasi kepada **Jabatan Perkhidmatan Awam (JPA)** dan **Bahagian Reformasi Sektor Awam (BRSA)** di seluruh paparan sistem.
  - Integrasi imej visual rasmi JPA (`/jpa.jpg`) pada laman utama menggunakan komponen `next/image`.
  - Pengemaskinian tajuk skrin projektor dewan kepada **"PERHIMPUNAN BULANAN JPA"** dan **"Paparan Dewan Auditorium"**.
  - Penyelarasan lencana atur cara kepada **"Atur Cara Rasmi"**.
- **Penambahbaikan UX Laman Utama & Dashboard:**
  - Penyatuan lencana status kehadiran pegawai bersama kod rujukan sesi di atas tajuk utama.
  - Kad statistik terapung dipertingkatkan dengan kesan *backdrop-blur* dan bayang kontras tinggi (*shadow-2xl*).
  - Penambahan jadual pendaftaran masuk secara masa nyata dengan pengemaskinian automatik setiap 10 saat (*auto-polling*).

---

## [0.3.0] - 2026-09-23

### Ditambah
- **Panel Pengurusan Urus Setia (`/admin`):**
  - Antaramuka pengurusan majlis lengkap untuk urus setia mendaftarkan sesi perhimpunan baharu secara terus ke Supabase.
  - Fungsi pemilihan sesi perhimpunan berserta pemantauan pembilang kehadiran pegawai secara masa nyata.
  - Modul penambahan aktiviti atur cara majlis mengikut kronologi (waktu mula, waktu tamat, turutan, keterangan) berserta paparan senarai agenda semasa.
  - Navigasi pintas ke modul cabutan bertuah dan skrin projektor dewan.

- **Modul Cabutan Bertuah Digital (`/admin/cabutan`):**
  - Sistem undian cabutan bertuah digital berasaskan data sebenar rekod kehadiran pegawai dari pangkalan data Supabase.
  - Animasi putaran rawak berprofil tinggi (*roulette animation*) untuk paparan skrin pentas majlis.
  - Pengumuman pemenang rasmi memaparkan nama pegawai, bahagian/unit, dan kod unik pasport digital.
  - Mekanisme penapisan pintar bagi mengelakkan nama yang sama dicabut berulang kali (*anti-duplicate winner*).
  - Rekod paparan sejarah pemenang sesi semasa mengikut turutan pusingan cabutan.

- **Fungsi Eksport Pasport ke Galeri Imej:**
  - Integrasi pustaka `html-to-image` pada halaman pasport (`/pasport/[token]`) bagi menukar kad pasport kepada imej PNG beresolusi tinggi (pixelRatio: 3).
  - Pilihan perkongsian fail imej secara langsung atau muat turun automatik ke galeri peranti melalui *Web Share API*.

- **Pengecaman Pintar Dompet Digital (Apple / Google Wallet):**
  - Pengesanan jenis peranti automatik melalui ejen pelayar (*User-Agent*).
  - Memaparkan butang tindakan dinamik: **Tambah ke Apple Wallet** untuk peranti iOS/Apple atau **Simpan ke Google Wallet** untuk peranti Android dan lain-lain.

- **Pakej Kebergantungan Baharu:**
  - Penambahan pakej `html-to-image` dalam `package.json` untuk penjanaan pasport visual.

### Diubah
- **Transformasi Reka Bentuk Estetika Minimalis (*Monochrome Clean Overhaul*):**
  - Menukar keseluruhan sistem daripada tema gelap (*dark mode*) kepada tema minimalis moden hitam & putih (*clean monochrome*) yang kemas, profesional, dan menepati imej korporat rasmi jabatan.
  - **Laman Utama (`/`):** Pengenalan bar navigasi penuh, teks hero berskala besar, butang tindakan berprofil bulat, dan kad statistik terapung kehadiran langsung.
  - **Pendaftaran (`/daftar`):** Borang input moden dengan latar neutral (*slate-50/white*), kad ringkasan sesi aktif, dan paparan amaran ralat kemas.
  - **Kad Pasport (`/pasport/[token]`):** Susun atur tiket / *boarding pass* elegan dengan garisan berlubang tepi (*perforated line*) dan tipografi berkontras tinggi.
  - **Garis Masa Atur Cara (`/atur-cara`):** Penunjuk status visual aktiviti (acara selesai ditandakan dengan semakan dan garisan batal *strikethrough*, acara sedang berjalan dengan denyutan nadi).
  - **Tayangan Dewan (`/tayangan`):** Skrin projektor berkejelasan tinggi dengan tema kontras bersih, jam digital menonjol, dan kaunter kehadiran terapung.

---

## [0.2.0] - 2026-09-23

### Ditambah
- **Skema & Integrasi Pangkalan Data (PostgreSQL / Supabase):**
  - Fail skrip migrasi SQL `supabase/schema.sql` mengandungi struktur jadual `perhimpunan`, `kehadiran_peserta`, dan `atur_cara`.
  - Konfigurasi indeks carian berprestasi tinggi (`idx_perhimpunan_kod_sesi`, `idx_kehadiran_token`, dsb.).
  - Polisi Keselamatan Peringkat Baris (*Row Level Security* - RLS) untuk capaian bacaan awam serta pendaftaran kehadiran terbuka.
  - Fail definisi jenis TypeScript `types/database.ts` bagi mematuhi ketepatan jenis data di seluruh komponen frontend.
  - Inisialisasi klien Supabase terpusat di `lib/supabaseClient.ts`.
  - Data benih contoh (*seed data*) bagi sesi Perhimpunan Bulanan BRSA Bil. 10/2026 dan garis masa atur cara.

- **Paparan Skrin Projektor Dewan (`/tayangan`):**
  - Susun atur resolusi tinggi (1080p/4K) dengan pencahayaan ambien korporat.
  - Jam digital langsung berserta saat yang dikemas kini setiap detik.
  - Kod QR Induk berpusat dinamik berasaskan `qrcode.react` yang membawa pegawai terus ke pautan pendaftaran sesi aktif.
  - Widget pembilang kehadiran masa nyata (*live count attendee*) dengan pengemaskinian automatik berskala.

- **Modul Pendaftaran Kendiri Mudah Alih (`/daftar`):**
  - Antaramuka *mobile-first* pantas untuk pengisian Nama Pegawai dan Bahagian/Unit/Cawangan.
  - Logik pengesahan kendiri automatik (*self check-in*) tanpa memerlukan semakan pintu masuk oleh urus setia.
  - Pengendalian konflik pendaftaran berganda (ralat PostgreSQL 23505) yang secara automatik mendapatkan semula pasport pegawai.
  - Penyimpanan kunci pasport ke dalam `localStorage` pelayar peranti untuk capaian segera tanpa perlu mendaftar semula.

- **Kad Pasport Digital Interaktif (`/pasport/[token]`):**
  - Visual mewah bertema korporat premium berinspirasikan *boarding pass* fizikal dengan cop pengesahan "DISAHKAN HADIR".
  - Penjanaan Kod QR rujukan individu dan paparan token unik pasport.
  - Butang tindakan "Tambah ke Apple Wallet" (`.pkpass`) untuk persediaan integrasi dompet digital.
  - Ciri perkongsian natif (*Web Share API*) atau fungsi salin pautan pasport ke papan keratan (*clipboard*).

- **Portal Laman Utama & Atur Cara (`/` & `/atur-cara`):**
  - Laman utama interaktif (`/`) dengan paparan maklumat majlis aktif, tema bulanan, tarikh, masa, dan lokasi.
  - Pemasa kiraan detik (*countdown timer*) pintar menuju waktu mula perhimpunan.
  - Pengesanan status pendaftaran peranti; memaparkan butang "Papar Pasport Digital Saya" secara automatik jika pegawai sudah berdaftar.
  - Garis masa kronologi atur cara (`/atur-cara`) dengan penanda visual acara selesai dan acara seterusnya.

### Diubah
- **Persekitaran Kontena (Docker):** Menaik taraf imej asas `Dockerfile` kepada `node:20-alpine` bagi memenuhi keperluan versi Next.js terkini (>= 20.9.0) dan kejayaan binaan kontena `brsa-web-app`.
- **Penyusunan Struktur Repositori:** Memindahkan dokumentasi sistem ke direktori utama (`README.md`, `TODO.md`, `CHANGELOG.md`), menyimpan skema pangkalan data di `supabase/schema.sql`, serta menghapuskan folder pertindihan `Workspace/`.

---

## [0.1.0] - 2026-09-22

### Ditambah
- Fail peraturan pembangunan `AGENTS.md` untuk panduan automasi dan piawaian kod Next.js App Router.
- Fail persekitaran kontena: `Dockerfile`, `docker-compose.yml`, dan `.dockerignore`.
- Dokumentasi projek di direktori utama:
  - `README.md`: Panduan struktur dan cara menjalankan projek.
  - `TODO.md`: Senarai semak tugas pembangunan mengikut fasa.
  - `CHANGELOG.md`: Rekod sejarah pengemaskinian sistem.

### Diubah
- **Aliran Kehadiran:** Diringkaskan daripada pengesahan urus setia di pintu kepada **pendaftaran kendiri automatik (*self check-in*)**. Pegawai hanya perlu imbas QR skrin besar dan hantar borang untuk disahkan hadir serta-merta.
- **Bahasa Antara Muka:** Memperincikan standard sistem sepenuhnya ke dalam Bahasa Melayu dengan penekanan pada reka bentuk mudah alih premium (*mobile-first*).
