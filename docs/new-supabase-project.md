# Menyambungkan projek Supabase baharu

Kod telah dipisahkan daripada database projek terdahulu. Belum ada projek hosted dicipta atau data live dipindahkan. Semua peraturan pengesahan kehadiran, akses admin, privasi dan cabutan dikekalkan.

## 1. Cipta projek

Cipta projek Supabase baharu dan tunggu sehingga sedia. Simpan database password dengan selamat. Aplikasi hanya memerlukan **Project URL** dan **publishable key** (`sb_publishable_...`), bukan database password atau secret/service-role key.

## 2. Pasang skema

Pada SQL Editor projek yang **baharu dan kosong**, jalankan keseluruhan [`supabase/schema.sql`](../supabase/schema.sql). Fail ini mengandungi kontrak akhir termasuk prapendaftaran, pengesahan, audit, cabutan 174 hadiah, pengecualian dan pengesahan hadiah utama. Jangan jalankan semua migrasi sejarah selepas skema ini: migrasi ialah panduan naik taraf database lama.

Pemasangan normal tidak mencipta sesi atau atur cara demo. `app.seed_demo` hanya untuk ujian database pakai buang; jangan aktifkannya pada projek sebenar. Tajuk, tema dan penganjur lalai kini menggunakan identiti ARPA. Tiada tarikh, tempat atau peserta acara sebenar direka.

Jalankan [`supabase/verify-setup.sql`](../supabase/verify-setup.sql) untuk menyemak jadual, RLS dan fungsi utama. Fail semakan ini hanya membaca metadata dan bilangan rekod.

## 3. Sediakan admin

Cipta pengguna Auth yang disahkan melalui alat pentadbiran Supabase. Tambahkan UUID pengguna itu melalui SQL Editor:

```sql
INSERT INTO public.admin_users (user_id)
VALUES ('GANTIKAN-DENGAN-UUID-PENGGUNA-AUTH')
ON CONFLICT (user_id) DO NOTHING;
```

Jangan gunakan placeholder UUID tersebut tanpa menggantikannya. Akaun Auth sahaja tidak memberikan akses urus setia; allowlist `admin_users` masih diperlukan.

## 4. Hubungkan aplikasi

Tetapkan dalam `.env.local` dan environment hos produksi:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://PROJECT-REF.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_GANTIKAN
```

`NEXT_PUBLIC_SUPABASE_ANON_KEY` masih diterima untuk keserasian. Gunakan satu pasangan URL/kunci projek yang sama. Semua fail environment sebenar diabaikan Git. Mulakan semula dev server atau bina semula dan deploy selepas menukar nilai.

Sebelum disambungkan, halaman awam tetap memaparkan identiti majlis dan menyatakan pengesahan belum dibuka. Tiada fallback ke database lama. Akaun dan halaman admin tidak boleh digunakan sehingga konfigurasi lengkap.

## 5. Sediakan majlis sebenar

Log masuk `/admin/login`, cipta sesi dengan tarikh, masa, lokasi dan kod sesi yang disahkan, tambah atur cara dan pradaftar jemputan. Kod pakaian pada laman ialah **Batik Malaysia**. Semak peserta ujian, pengesahan, QR/PNG/PDF, paparan dewan, pengimbas kamera, audit serta cabutan sebelum operasi sebenar. Padam data ujian mengikut prosedur urus setia sebelum kemasukan jemputan sebenar.

Maklumat yang diperlukan untuk sambungan seterusnya: **Project URL, publishable key, dan e-mel admin yang telah dicipta**. Jangan hantar database password atau secret key ke dalam kod frontend.

Rujukan: [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys).
