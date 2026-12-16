# Naik taraf database Majlis Pengiktirafan ARPA 2026

> **Status hosted (8 Disember 2026):** semua migrasi hingga `20261204021421_shared_rate_limits.sql` telah wujud pada database produksi ARPA, digest `APP_SECURITY_SECRET` telah didaftarkan dan `enable-rate-limit-gateway.sql` telah diaktifkan. Catatan "belum diterapkan pada hosted" di bawah ialah sejarah. Jadual `supabase_migrations.schema_migrations` tidak lengkap kerana database dipasang daripada `schema.sql`; semak kewujudan objek, bukan sejarah migrasi sahaja.

Panduan semasa: 31 Oktober 2026. Nama fail dikekalkan supaya pautan lama terus berfungsi. Tiada migrasi live, penyediaan akaun atau deployment dianggap selesai melalui perubahan repositori ini.

## Pilih laluan pemasangan

### Susunan meja manual daripada Excel (migrasi 23)

> **Status hosted (8 Disember 2026):** `20261208100000_manual_table_seating.sql` **belum diterapkan** pada database produksi.

Jalankan `supabase/migrations/20261208100000_manual_table_seating.sql` selepas migrasi 22, kemudian deploy aplikasi sepadan. Pemasangan kosong menggunakan `supabase/schema.sql`. Migrasi ini idempoten dan selamat dijalankan semula.

- Menambah `pendaftaran_peserta.no_meja` (teks 1–20 aksara, NULL = tiada meja), diisi melalui lajur `NO. MEJA` Excel atau borang peserta.
- Menukar `kehadiran_peserta.no_meja` daripada integer kepada teks; nombor meja rawak sedia ada dikekalkan (contohnya `3` menjadi `'3'`). Tiket lama terus memaparkan meja yang sama.
- Membuang trigger agihan rawak `attendance_assign_table`, fungsi `assign_attendance_table`/`available_event_table` serta RPC `set_event_seating`, `create_event_with_seating` dan `update_event_with_seating`. Aplikasi kembali menggunakan `create_event` dan `update_event_details`. Lajur `perhimpunan.jumlah_meja`/`peserta_semeja` dikekalkan untuk sejarah tetapi tidak lagi digunakan.
- `preregister_participants` menerima `no_meja` (rentetan atau null) bagi setiap peserta.
- `update_preregistered_participant` mendapat parameter kelapan `table_number` (NULL mengekalkan meja, `''` membuang meja). Jika peserta sudah hadir, `kehadiran_peserta.no_meja` dikemas kini dalam transaksi yang sama.
- `record_participant_check_in` menyalin meja prapendaftaran ke rekod kehadiran. Ralat `P0003` (meja penuh) tidak lagi wujud.
- `get_passport` mengekalkan bentuk objek yang sama; `no_meja` kini teks atau null.

Turutan rollout: sandaran, jalankan migrasi, deploy aplikasi. Antara migrasi dan deploy, aplikasi lama masih boleh mengesahkan kehadiran dan mengimport peserta (tanpa meja), tetapi **Daftar sesi** dan **Edit sesi** pada aplikasi lama gagal kerana RPC meja rawak telah dibuang; elakkan mengubah sesi dalam tempoh itu. Allowlist gateway `/api/data` (`lib/supabase/data-policy.ts`) telah dikemas kini.

Ujian: `node --test tests/database/seating.test.mjs tests/unit/preregistration-excel.test.mjs tests/unit/passport-card.test.mjs`. `npm run test:concurrency` (dengan `TEST_DATABASE_URL` dan `ALLOW_DATABASE_TESTS=true`) kini menyemak edit meja serentak dengan pengesahan dan ketiadaan had kapasiti.

### Tiket dengan meja rawak (sejarah, digantikan oleh migrasi 23)

Jalankan `supabase/migrations/20261203090000_ticket_seating.sql` selepas migrasi terdahulu dan sebelum deploy aplikasi baharu. Pemasangan kosong menggunakan `supabase/schema.sql`. Migrasi hosted belum dijalankan melalui perubahan repositori ini.

Semasa **Daftar Sesi**, urus setia wajib memasukkan **Jumlah meja tersedia** (1–10000) dan **Bilangan peserta setiap meja** (1–1000). Tetapan juga boleh dikemas kini melalui **Edit maklumat sesi dan penganjur**. Borang memaparkan jumlah kapasiti. Simpanan butiran sesi dan kapasiti adalah satu transaksi.

Sesi lama kekal tanpa agihan meja sehingga kapasiti disimpan. Simpanan pertama menetapkan meja rawak untuk semua peserta yang sudah hadir, tanpa menukar token atau nombor peserta. Simpanan ditolak sepenuhnya jika kapasiti tidak mencukupi. Meja yang sudah ditetapkan dikekalkan; kapasiti tidak boleh dikurangkan di bawah nombor meja atau bilangan penghuni sedia ada.

Pengesahan kendiri dan urus setia menggunakan agihan yang sama. Meja dipilih secara rawak daripada meja yang belum penuh. Jika penuh, kehadiran baharu tidak direkodkan dan peserta dirujuk kepada urus setia. Pengesahan semula memulangkan tiket dan meja asal. Nombor meja turut disertakan dalam eksport PNG/PDF tiket dan semakan QR admin.

Ujian fungsi: `node --test tests/database/seating.test.mjs tests/unit/passport-card.test.mjs`. Ujian PostgreSQL berasingan: `npm run test:concurrency`, dengan `TEST_DATABASE_URL` untuk database ujian pakai buang yang telah dimigrasi dan `ALLOW_DATABASE_TESTS=true`. Skrip ini merangkumi perebutan tempat terakhir dan pengurangan kapasiti serentak dengan pengesahan; ia tidak berjalan tanpa konfigurasi tersebut.

### Cabutan biasa dengan jumlah pemenang boleh ditetapkan

**Pengecualian tunggal:** Selepas migrasi cabutan biasa, jalankan `supabase/migrations/20261203081200_unified_lucky_draw_exclusion.sql`. Halaman Peserta kini hanya mempunyai satu pilihan **Cabutan bertuah** di bawah pengecualian. Jika mana-mana pengecualian lama ditanda, peserta kekal dikecualikan. RPC admin `set_lucky_draw_exclusion(event_id,registration_id,attendance_id,excluded)` menyimpan kedua-dua medan legasi dalam satu transaksi dan menyelaraskan kehadiran berkaitan; membuang tanda membenarkan penyertaan semula. Database dan klien cabutan biasa menggunakan gabungan kedua-dua nilai lama. Medan lama dikekalkan untuk keserasian dan sejarah, tanpa dua kategori dalam paparan baharu. Migrasi hosted belum diterapkan.

Keluaran 3 Disember 2026 menggantikan paparan slot tetap dengan cabutan biasa: admin menyimpan jumlah pemenang sesi (1–10000), kemudian setiap klik memilih seorang pemenang. Jalankan `supabase/migrations/20261203073500_configurable_simple_draw.sql` pada database sedia ada sebelum menggunakan skrin baharu. Database kosong menggunakan `supabase/schema.sql` yang sudah merangkuminya. Migrasi ini belum diterapkan pada database hosted melalui perubahan repositori ini.

`perhimpunan.jumlah_cabutan` bermula dengan `NULL`; admin perlu menetapkannya melalui **Tetapan cabutan**. Rekod pemenang, nombor hadiah dan snapshot terdahulu dikekalkan serta diambil kira dalam jumlah sesi. Jumlah tidak boleh kurang daripada bilangan pemenang yang masih sah. Pemenang utama lama yang menunggu masih perlu disahkan atau ditandakan tidak hadir dahulu. Cabutan biasa menggunakan satu **Pengecualian cabutan bertuah** seperti diterangkan di atas. Pemenang terdahulu, termasuk yang tidak hadir, tidak dipilih semula.

RPC baharu `set_draw_total(event_id,winner_total)` dan `draw_simple_winner(draw_id,event_id)` memerlukan admin allowlist. Kedua-duanya mengunci baris sesi supaya tetapan dan permintaan cabutan menggunakan jumlah yang sama. Retry ID sama memulangkan snapshot asal, termasuk selepas sesi ditutup atau jumlah selesai. Laluan cabutan lama turut menggunakan had baharu apabila sesi telah ditetapkan. Skrin gagal dengan mesej naik taraf jika lajur baharu belum tersedia.

CLI Supabase tidak tersedia dan percubaan mengaksesnya melalui npm gagal kerana rangkaian registry tidak dapat dicapai; SQL migrasi disediakan terus dan diuji dengan PGlite untuk pemasangan bersih, naik taraf berisi pemenang serta aplikasi semula migrasi. Tiada dependency baharu dipasang. Sebelum operasi, terapkan SQL ini dan semak cabutan serentak menggunakan sambungan Postgres berasingan pada staging, serta fullscreen pada pelayar/peranti dewan sebenar.

Database baharu menggunakan `supabase/schema.sql`, yang mengandungi kontrak akhir selepas semua perubahan. Skema tidak mencipta sesi demo (sesi `ARPA-DEMO` hanya dicipta jika `app.seed_demo=true` ditetapkan pada database ujian pakai buang); cipta sesi majlis sebenar melalui panel urus setia. Database sedia ada menjalankan hanya migrasi yang belum digunakan, mengikut turutan berikut dalam `supabase/migrations/`:

1. `202610070001_security_and_sessions.sql`
2. `202610070002_passport_numbers.sql`
3. `202610080001_registration_email_and_pledge.sql`
4. `202610130001_create_event_time_compatibility.sql`
5. `202610130002_agenda_management.sql`
6. `202610130003_optional_agenda_start.sql`
7. `202610140001_cabutan_winners.sql`
8. `202610170001_cabutan_exclude_passports.sql`
9. `202610270001_white_denim_preregistration.sql`
10. `202610310001_all_attendees_cabutan.sql`
11. `202610310002_audit_trail.sql`
12. `20261102060232_participant_draw_exclusions.sql`
13. `20261103050504_cabutan_countdown_and_live_sync.sql`
14. `20261103051742_main_prize_confirmation_and_redraw.sql`
15. `20261103073646_cabutan_174.sql`
16. `20261103100207_participant_excel_headers.sql`
17. `20261103103328_optional_preregistration_fields.sql`
18. `20261203073500_configurable_simple_draw.sql`
19. `20261203081200_unified_lucky_draw_exclusion.sql`
20. `20261203090000_ticket_seating.sql`
21. `20261204020149_explicit_table_rls.sql`
22. `20261204021421_shared_rate_limits.sql`
23. `20261208100000_manual_table_seating.sql` (belum diterapkan pada hosted; juga menukar penganjur dan tema lalai `create_event`/`update_event_details` kepada nama majlis baharu tanpa mengubah sesi sedia ada)
24. `20261216120000_event_rate_limits.sql` (had kadar setiap IP untuk malam majlis: check-in 3,000/min, tiket 3,000/min, API 6,000/min; supaya jemputan yang berkongsi Wi-Fi dewan tidak ditolak)

Selepas migrasi 22, daftar digest `APP_SECURITY_SECRET` (`node scripts/provision-app-security.mjs`), tetapkan pemboleh ubah itu pada semua instans deployment, deploy aplikasi, kemudian barulah jalankan `supabase/enable-rate-limit-gateway.sql`.

Migrasi ketiga ialah langkah struktur sejarah; ia tidak bermaksud borang e-mel/akur janji lama dibuka semula. Migrasi kesembilan menggugurkan kedua-dua overload pendaftaran awam lama dan laluan simpan pemenang pilihan klien. Migrasi kesepuluh membenarkan semua peserta yang sudah hadir, termasuk No. Peserta 1–5, menyertai cabutan; pemenang terdahulu kekal dikecualikan. Slot 1 mempunyai 75 cabutan dan Slot 2 mempunyai 80 cabutan, diikuti cabutan utama tanpa had tetap. Jangan jalankan aplikasi lama terhadap kontrak baharu, atau aplikasi baharu sebelum SQL sepadannya tersedia.

## Jejak audit pentadbir

Migrasi ke-11 menyediakan `/admin/audit` (modul **Jejak audit**) dengan tapisan modul/tindakan, 50 rekod setiap halaman dan butiran sebelum/selepas. Trigger database merekod INSERT, UPDATE dan DELETE pada sesi, prapendaftaran, kehadiran, tentatif, pemenang cabutan dan keahlian pentadbir, termasuk perubahan melalui RPC. Ia merekod UUID/e-mel pelaku ketika perubahan, peranan panggilan dan masa database; paparan menggunakan waktu Malaysia. Perubahan tanpa perbezaan dan transaksi yang dibatalkan tidak menghasilkan sejarah tambahan. Login/logout dan bacaan/eksport bukan mutasi jadual dan tidak direkod di sini.

Sejarah bermula apabila migrasi digunakan; tiada sejarah lama direka atau diisi semula. No. KP dan token pasport dikecualikan daripada snapshot. Hanya pentadbir semasa boleh membaca jejak audit. Tiada keizinan INSERT/UPDATE/DELETE/TRUNCATE untuk peranan aplikasi, termasuk `service_role`; penulisan dibuat oleh trigger dalaman dalam schema `audit_private` yang tidak terdedah sebagai RPC. Trigger turut menolak UPDATE/DELETE/TRUNCATE audit melalui SQL pemilik biasa. TRUNCATE jadual yang diaudit ditolak kerana ia memintas trigger baris; gunakan DELETE yang diaudit. Tiada foreign key audit yang boleh menyebabkan pemadaman sejarah apabila sesi/pengguna dipadam.

Pemilik database yang boleh menggugurkan jadual, membuang trigger atau menukar keizinan masih mengawal database. Untuk perlindungan terhadap pengendali database sendiri, perlukan salinan log ke storan luaran yang dikunci. Tiada jaminan tersebut diberikan oleh jadual aplikasi ini.

Gunakan migrasi pada database sasaran sebelum deploy aplikasi sepadan. Ujian tempatan: `node --test tests/database/audit-trail.test.mjs tests/unit/audit-trail.test.mjs`; ia mengesahkan pemasangan baharu/naik taraf, rakaman automatik/RPC, hak akses, penolakan perubahan, rollback dan pengekalan sejarah. Migrasi disediakan mengikut penamaan repositori kerana CLI Supabase tidak tersedia dalam persekitaran pembangunan ini.

## Sandaran dan persediaan

Gunakan tempoh penyelenggaraan, hentikan pengesahan/cabutan, ambil sandaran database lengkap dan sahkan kaedah pemulihannya. Rekod jumlah sesi, kehadiran dan pemenang; simpan snapshot token/No. Peserta dalam saluran pentadbiran selamat untuk perbandingan selepas migrasi. Jangan masukkan data peribadi atau token sebenar ke chat, Git atau log CI.

Uji keseluruhan turutan pada salinan staging dahulu. Migrasi keselamatan lama mungkin berhenti pada polisi tambahan atau nama bertindih yang tidak dikenal pasti. Semak dengan pemilik data; jangan padam peserta, reka identiti atau membuka SELECT awam untuk memintas pemeriksaan. Selepas kontrak baharu tersedia, dua orang dengan nama sama dibenarkan berdasarkan KP berbeza.

Jika beberapa sesi aktif pada skema lama, migrasi keselamatan mengekalkan satu sesi mengikut turutan deterministik; semak sesi aktif yang dikehendaki selepas naik taraf. Migrasi baharu menggunakan transaksi serta kunci jadual/baris. Jangan menjalankan penulisan serentak semasa rollout.

## Perubahan kontrak akhir

| Data/operasi | Kontrak semasa |
| --- | --- |
| `pendaftaran_peserta` | Nama, KP teks 12 digit, kementerian/agensi (`bahagian_unit`), jawatan, telefon, e-mel dan `no_meja` teks pilihan, sesi, masa/identiti pendaftar; unik `(perhimpunan_id,no_kp)` |
| `kehadiran_peserta` | Rekod hadir, `pendaftaran_id` unik bagi rekod baharu, `kaedah_pengesahan`, `disahkan_oleh`, masa/token/No. Peserta, `no_meja` teks disalin daripada prapendaftaran |
| `cabutan_permohonan` | Snapshot keputusan/calon per ID cabutan; tiada akses jadual bagi role API |
| `perhimpunan.penganjur` | Sesi lama tanpa metadata ditandakan `BRSA (sejarah)`; sesi baharu `Urus Setia Majlis Pengiktirafan ARPA` |
| `preregister_participants(event_id,participants)` | Admin, JSON array 1–1000 objek; sahkan seluruh kelompok, pulangkan jumlah import; gagal seluruh transaksi jika tidak sah/pendua |
| `update_preregistered_participant(registration_id,officer_name,identity_number,division,email_address,job_title,mobile_number,table_number)` | Admin; KP tidak boleh berubah selepas hadir; `table_number` NULL kekal, `''` buang, dan meja disegerakkan ke rekod kehadiran |
| `check_in_participant(session_code,identity_number)` | Awam/admin; padan KP dipradaftar dan sesi aktif, pulangkan token sahaja |
| `admin_check_in_participant(event_id,identity_number)` | Admin; kontrak hadir sama, merekod identiti admin |
| `get_passport(passport_token)` | Awam melalui token; objek kad tanpa KP/e-mel atau null |
| `get_attendance_count(event_id)` | Kiraan rekod hadir sahaja |
| `draw_cabutan_winner(draw_id,event_id)` | Admin; pilih/simpan pemenang dan snapshot dalam satu transaksi, pulangkan `{winner,candidates}` |
| `update_event_details(event_id,event_title,event_theme,event_date,start_time,venue)` | Admin; edit metadata, tetapkan penganjur Urus Setia Majlis Pengiktirafan ARPA; tidak mengubah status aktif |
| `create_event(event_title,event_theme,event_date,start_time,venue,session_code)` | Admin; sesi baharu Urus Setia Majlis Pengiktirafan ARPA, tema kosong menjadi Majlis Pengiktirafan Agenda Reformasi Perkhidmatan Awam (ARPA) Tahun 2026, pertukaran sesi atomik |
| `set_active_event(event_id)` | Admin; aktifkan satu sesi; null menutup semua sesi |

Objek import menggunakan `{nama_pegawai,no_kp,bahagian_unit,emel}`. KP mesti JSON string; ruang/tanda sempang dibuang dan huruf ditolak. Nama ditrim/ditukar kepada huruf besar, unit ditrim dan e-mel pilihan dinormalisasi kepada huruf kecil. Nama/unit 1–200 aksara; e-mel sah maksimum 254; tema maksimum 500. Had import Excel UI ialah 2 MB dan 1–1,000 peserta daripada helaian pertama.

`register_attendance` dan `save_cabutan_winner` digugurkan. Helper dalaman `normalize_identity_number` dan `record_participant_check_in` tidak boleh dilaksanakan oleh role API. Hanya admin allowlist boleh membaca prapendaftaran/kehadiran melalui RLS; tiada SELECT awam bagi kedua-dua jadual.

## Data sejarah dan pengulangan migrasi

Migrasi baharu tidak memadam atau menomborkan semula rekod/token/pemenang lama, dan tidak mereka KP, e-mel atau persetujuan. Rekod hadir lama kekal tanpa `pendaftaran_id`, dengan kaedah `legasi`. Ia tetap dikira hadir dan tertakluk kepada syarat cabutan biasa. Jangan mempradaftar semula peserta lama yang sudah hadir dalam sesi sama tanpa rekonsiliasi oleh pemilik data; tiada padanan automatik nama kepada KP.

Tajuk, kod, tarikh, tema dan agenda sejarah tidak ditulis semula secara pukal. Menyimpan edit maklumat sesi melalui dashboard sengaja menetapkan penganjur Urus Setia Majlis Pengiktirafan ARPA. `supabase/seeds/20261019_brsa2026_agenda.sql` ialah import sejarah khusus BRSA2026, bukan seed untuk majlis ARPA.

Migrasi `202610270001` boleh dijalankan semula: jadual/lajur/indeks sedia ada digunakan, fungsi/polisi diganti, dan metadata sejarah hanya diisi apabila penganjur null. Uji ulang pada staging dan bandingkan snapshot; jangan anggap keselamatan ulangan menggantikan sandaran. Jika SQL Editor kekal dalam transaksi dibatalkan, jalankan `ROLLBACK;`, siasat punca dan cuba semula selepas dibetulkan.

## Akaun dan konfigurasi

Cipta pengguna Supabase Auth, lengkapkan pengesahan e-mel, kemudian tambah UUID sebenar menggunakan alat pentadbiran dipercayai:

```sql
-- Gantikan UUID contoh dengan UUID pengguna yang sudah disahkan.
INSERT INTO public.admin_users(user_id)
VALUES ('00000000-0000-4000-8000-000000000001')
ON CONFLICT (user_id) DO NOTHING;
```

Pendaftar dan urus setia menggunakan akses admin allowlist yang sama; tiada peranan akaun tambahan. Akaun biasa tidak boleh memasukkan dirinya ke allowlist. Pembatalan entri menolak operasi seterusnya, tetapi data yang sudah dimuat ke pelayar tidak boleh ditarik balik secara retroaktif.

Gunakan `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY` (publishable/anon sahaja). Jangan letakkan service-role/secret key pada aplikasi. Tetapkan nilai sebelum binaan; perubahan URL/kunci memerlukan binaan semula. Fail `.env.local`, `.env.production` dan `.env.test` sebenar tidak dikomit.

```powershell
npm ci
npm run build
npm start
```

Jika menggunakan reverse proxy, tetapkan hos awam sebenar dengan betul. Kamera/perkongsian telefon memerlukan konteks HTTPS yang sesuai. Semak had/rate limit pada rangkaian dan platform sasaran; perlindungan teragih untuk endpoint KP tidak boleh disimpulkan daripada ujian satu proses.

## Pengecualian cabutan peserta

Migrasi sejarah `20261102060232_participant_draw_exclusions.sql` menyediakan medan pengecualian legasi yang bermula dengan `false`. Keluaran semasa menggabungkan kedua-duanya kepada satu **Cabutan bertuah** melalui migrasi `20261203081200_unified_lucky_draw_exclusion.sql` dan RPC admin `set_lucky_draw_exclusion`. Tetapan sebelum hadir disalin ketika pengesahan dan perubahan seterusnya menyelaraskan rekod pendaftaran/kehadiran. Mana-mana pengecualian lama kekal berkuat kuasa sehingga admin membuang tanda pilihan tunggal itu. Nombor peserta, pemenang dan snapshot cabutan terdahulu dikekalkan.

## SQL penerimaan selepas migrasi

Jalankan bacaan berikut dengan akaun pemilik. Hasil kiraan pelanggaran mestilah 0 dan akses awam yang dilarang mestilah false. Query ini tidak mencetak KP atau token.

```sql
SELECT count(*) AS active_sessions FROM public.perhimpunan WHERE status_aktif; -- 0 atau 1
SELECT count(*) AS invalid_identity_rows FROM public.pendaftaran_peserta
WHERE no_kp !~ '^[0-9]{12}$';
SELECT count(*) AS duplicate_registration_groups FROM (
  SELECT 1 FROM public.pendaftaran_peserta
  GROUP BY perhimpunan_id,no_kp HAVING count(*)>1
) d;
SELECT count(*) AS duplicate_attendance_groups FROM (
  SELECT 1 FROM public.kehadiran_peserta WHERE pendaftaran_id IS NOT NULL
  GROUP BY pendaftaran_id HAVING count(*)>1
) d;
SELECT count(*) AS cross_event_links FROM public.kehadiran_peserta k
JOIN public.pendaftaran_peserta p ON p.id=k.pendaftaran_id
WHERE p.perhimpunan_id<>k.perhimpunan_id;
SELECT count(*) AS publicly_disclosed_cards FROM public.kehadiran_peserta k
WHERE public.get_passport(k.token_pasport) ?| ARRAY['no_kp','emel','akur_janji_pada'];
SELECT to_regprocedure('public.register_attendance(text,text,text)') IS NULL AS old_short_rpc_removed,
       to_regprocedure('public.register_attendance(text,text,text,text,boolean)') IS NULL AS old_registration_removed,
       to_regprocedure('public.save_cabutan_winner(uuid,uuid,uuid)') IS NULL AS client_draw_removed;
SELECT has_table_privilege('anon','public.pendaftaran_peserta','SELECT') AS public_preregistration_read,
       has_table_privilege('anon','public.kehadiran_peserta','SELECT') AS public_attendance_read,
       has_table_privilege('authenticated','public.cabutan_permohonan','SELECT') AS direct_snapshot_read;
SELECT has_function_privilege('anon','public.check_in_participant(text,text)','EXECUTE') AS public_checkin_allowed,
       has_function_privilege('anon','public.preregister_participants(uuid,jsonb)','EXECUTE') AS public_preregister_forbidden,
       has_function_privilege('anon','public.record_participant_check_in(uuid,text,uuid)','EXECUTE') AS internal_checkin_forbidden;
SELECT tablename,policyname,roles,cmd,qual,with_check FROM pg_policies
WHERE schemaname='public' AND tablename IN
('admin_users','perhimpunan','pendaftaran_peserta','kehadiran_peserta','atur_cara','cabutan_pemenang','cabutan_permohonan')
ORDER BY tablename,policyname;
```

- [ ] Bandingkan jumlah/token/nombor/pemenang lama dengan snapshot sebelum migrasi; jangan memaparkan snapshot secara awam.
- [ ] Uji nama sama/KP berbeza, KP berformat/sifar depan, pendua kelompok dan import tidak sah tanpa simpanan separa.
- [ ] Uji awam/akaun biasa tidak boleh membaca prapendaftaran atau melaksanakan mutasi admin.
- [ ] Uji belum dipradaftar, KP tidak sah dan sesi tertutup; tiada senarai peserta dibocorkan.
- [ ] Uji pengesahan berulang/serentak: satu token, satu masa, satu nombor; cuba serentak dengan penutupan sesi.
- [ ] Uji QR/kad lama dan baharu, PNG/PDF tanpa KP/e-mel, pengimbas sesi aktif dan hos/path QR yang tidak sah.
- [ ] Uji cabutan tanpa calon, nombor 1–5, pemenang terdahulu, dua admin serentak dan retry ID sama selepas timeout/refresh.
- [ ] Padankan count dengan rekod hadir, laporan status dengan prapendaftaran, dan sejarah pemenang selepas refresh.
- [ ] Uji login/refresh/expiry/logout, pelayar mudah alih, kamera, perkongsian dan fullscreen dewan.

## Ujian dan rollback

```powershell
npm test
npm run lint
npx tsc --noEmit --incremental false
npm run build
# Hanya projek ujian boleh dilupuskan dengan konfigurasi ujian berasingan:
node --env-file=.env.test scripts/test-database.mjs
node --env-file=.env.test scripts/test-session-concurrency.mjs
node --env-file=.env.test scripts/test-auth.mjs
```

`npm test` menggunakan unit/PGlite. Skrip database memerlukan `TEST_DATABASE_URL` dan `ALLOW_DATABASE_TESTS=true`; sambungan mesti menyokong fixture pemilik/pertukaran role. Skrip auth menggunakan URL/kunci dan akaun admin/member ujian dalam `.env.test`; `TEST_APP_URL` menambah semakan HTTP. Tiada fallback automatik kepada kelayakan produksi. `SKIPPED` ialah belum diuji. Ujian ini bukan bukti kapasiti 100–400 atau pengesahan kamera fizikal.

Jika rollout gagal, hentikan penulisan dan pulihkan database serta aplikasi versi sepadan menggunakan proses yang telah diuji. Nilai rekod sah yang dicipta selepas sandaran sebelum restore. Jangan menjalankan aplikasi lama dengan RPC baharu atau memulihkan akses awam ke jadual sebagai jalan pintas. Tiada migrasi turun automatik disediakan; backup dan rekonsiliasi data ialah sebahagian rancangan pemulihan.
