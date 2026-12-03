# E-mel pilihan dan persetujuan sejarah

Panduan semasa: 27 Oktober 2026. Nama fail dikekalkan untuk pautan lama. Borang pendaftaran terbuka yang mewajibkan e-mel dan akur janji telah diganti oleh prapendaftaran serta pengesahan KP. Ia tidak lagi merupakan aliran awam semasa.

## Aliran semasa

Pegawai pendaftar memasukkan nama, KP, unit dan e-mel pilihan di `/admin/peserta`, secara individu atau CSV. Alamat kosong menjadi null; alamat yang dibekalkan mesti sah, maksimum 254 aksara, ditrim dan disimpan dengan huruf kecil. Tiada penghantaran e-mel automatik.

Peserta di `/daftar` hanya memasukkan KP yang dipradaftar. Pengesahan menyimpan kehadiran dan menyalin nama/unit/e-mel semasa daripada prapendaftaran. Ia tidak meminta atau mereka akur janji. `akur_janji_pada` kekal kosong bagi kehadiran baharu yang tidak membuat persetujuan lama itu.

KP ialah teks 12 digit dan hanya boleh dibaca pentadbir allowlist. E-mel pilihan boleh dilihat dalam skrin/laporan pentadbir yang berkenaan. Laporan CSV biasa tidak memasukkan KP; kad, QR, RPC `get_passport`, PNG dan PDF tidak memasukkan KP atau e-mel. Kendalikan fail CSV pentadbiran sebagai data peribadi dan hadkan edaran kepada petugas yang memerlukannya.

## Migrasi sejarah

`202610080001_registration_email_and_pledge.sql` memperkenalkan e-mel wajib dan masa akur janji bagi aliran lama. Jalankannya mengikut turutan naik taraf kerana skema seterusnya bergantung pada lajur tersebut, kemudian jalankan hingga `202610270001_white_denim_preregistration.sql`. Migrasi baharu menggugurkan pintu masuk pendaftaran lama dan menggunakan RPC check-in. Pemasangan baharu menjalankan `supabase/schema.sql` untuk kontrak akhir yang setara.

Nilai e-mel/persetujuan yang sah pada rekod lama dikekalkan. Rekod yang asalnya tiada e-mel atau persetujuan tidak diisi secara rekaan, dan teks persetujuan lama tidak ditafsir sebagai persetujuan untuk kegunaan baharu. Keperluan retensi/pembetulan hendaklah diputuskan pemilik data mengikut proses organisasi.

Ayat akur janji sejarah yang pernah digunakan ialah:

> Saya bersetuju untuk bersama-sama mendukung dan menjayakan agenda Reformasi Perkhidmatan Awam demi meningkatkan kualiti penyampaian perkhidmatan kepada rakyat.

Ayat ini direkodkan sebagai sejarah sahaja; jangan memaparkannya sebagai langkah wajib pengesahan White & Denim. Rujuk [operasi semasa](operasi-kelab-jpa.md) dan [turutan migrasi](database-upgrade.md).
