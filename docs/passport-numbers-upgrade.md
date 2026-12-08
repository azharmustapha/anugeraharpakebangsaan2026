# No. Peserta dan keserasian nombor lama

Istilah paparan semasa ialah **No. Peserta** pada **tiket digital Anugerah ARPA**. Nama fail ini, lajur `no_pasport`, kaunter `next_passport_number` dan nama teknikal eksport dikekalkan untuk keserasian. Ia bukan nombor KP atau bukti identiti.

## Bila nombor diberikan

- Prapendaftaran belum mempunyai No. Peserta atau waktu hadir.
- Pengesahan berjaya melalui `check_in_participant` atau `admin_check_in_participant` mengagihkan nombor bermula 1 bagi setiap sesi.
- Database mengunci sesi dan rekod prapendaftaran, menaikkan kaunter serta menyimpan hadir/token dalam transaksi yang sama.
- Cubaan berulang semasa sesi aktif memulangkan token asal tanpa menukar nombor atau waktu hadir. Kegagalan transaksi tidak menggunakan nombor.
- Nombor tidak berubah kerana refresh atau susunan jadual pelayar. Nombor rekod yang dipadam tidak digunakan semula oleh kaunter.
- Kad, pengimbas, CSV dan paparan cabutan menggunakan nombor database yang sama. Jangan mereka nombor daripada indeks senarai.

Nombor 1–5 dikecualikan daripada cabutan baharu. Nombor 6 ke atas hanya layak selepas hadir dan selagi belum menang. Pemenang sejarah yang bernombor 1–5 tidak dipadam; retry bagi keputusan yang sudah disimpan mengekalkan keputusan itu.

## Migrasi dan rekod lama

Ikut keseluruhan turutan dalam [panduan database](database-upgrade.md). Migrasi `202610070002_passport_numbers.sql` asal memberi nombor kepada kehadiran lama mengikut `waktu_hadir`, kemudian `dicipta_pada` dan `id` untuk turutan tetap. Migrasi `202610270001_white_denim_preregistration.sql` menggunakan nombor/kaunter itu, membuang keunikan nama lama dan menambah hubungan prapendaftaran untuk rekod baharu.

Naik taraf tidak menomborkan semula nombor/token/pemenang sedia ada, tidak mencipta KP dan tidak menukar kehadiran lama menjadi prapendaftaran palsu. Rekod lama tanpa hubungan prapendaftaran masih dianggap telah hadir. Elakkan mengesahkan semula orang yang sama melalui prapendaftaran baharu dalam sesi sejarah tanpa rekonsiliasi pemilik data.

Laluan utama kad ialah `/kad/TOKEN`; `/pasport/TOKEN` masih boleh dibuka. QR mengandungi URL token pada hos aplikasi, bukan nombor peserta, KP atau folder luar. No. Peserta sahaja tidak memberi akses kepada kad. Storage baharu menggunakan `kelab_jpa_kad_`, dengan pembacaan awalan sejarah dikekalkan.

Ambil sandaran sebelum migrasi dan uji pengulangan di staging. Nombor yang tidak tersedia dipaparkan sebagai `—`; jangan menutup masalah migrasi dengan nombor sementara.

## Semakan

```sql
-- Tiada nombor bertindih dalam satu sesi; hasil mestilah kosong.
SELECT perhimpunan_id,no_pasport,count(*)
FROM public.kehadiran_peserta
GROUP BY perhimpunan_id,no_pasport HAVING count(*)>1;
-- Kaunter seterusnya mesti melebihi nombor tertinggi yang telah digunakan.
SELECT p.id FROM public.perhimpunan p
WHERE p.next_passport_number <= coalesce((
  SELECT max(k.no_pasport) FROM public.kehadiran_peserta k WHERE k.perhimpunan_id=p.id
),0);
```

Ujian tempatan tersedia melalui `npm test`. Semak permintaan serentak pada projek ujian berasingan menggunakan `scripts/test-session-concurrency.mjs` mengikut panduan database; unit/PGlite sahaja tidak membuktikan koordinasi beberapa sambungan deployment.
