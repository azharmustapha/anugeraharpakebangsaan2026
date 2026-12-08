# Langkah ujian beban pada Windows — Majlis Pengiktirafan ARPA 2026

Panduan semasa: 27 Oktober 2026. Contoh ini ialah baseline HTTP yang **belum menjadi bukti kapasiti staging**. Ia menyediakan prapendaftaran melalui admin sekali, kemudian membuat pengesahan awam, retry, bacaan kad dan polling. Gunakan [pelan lengkap 100–400](load-testing-100-400.md) untuk campuran trafik, ketahanan, cabutan dan ambang penerimaan penuh.

## 1. Sediakan sasaran ujian

Gunakan aplikasi staging dan projek Supabase **berasingan serta boleh dilupuskan**. Ikut [panduan database](database-upgrade.md) untuk skema/migrasi, allowlist dan konfigurasi. Jangan gunakan data atau acara sebenar.

Bina aplikasi menggunakan konfigurasi awam projek ujian sebelum `npm run build`. Pada PowerShell dalam direktori repositori:

```powershell
npm ci
npm run build
npm start
```

Localhost sesuai untuk latihan sahaja. Run kapasiti menggunakan URL staging dengan mesin penjana berasingan. Pasang k6 melalui kaedah rasmi yang sesuai dengan mesin anda dan semak `k6 version`; alat ini tidak ditambah sebagai dependency aplikasi.

Log masuk sebagai admin ujian dan cipta sesi aktif khusus, contohnya `UJIAN-ARPA-001`. Catat UUID sesi melalui alat pentadbiran dipercayai. Setiap run rasmi menggunakan sesi baharu supaya bilangan peserta mudah direkonsiliasi. Jangan gunakan sesi ujian ini sebagai majlis sebenar.

Sediakan satu token akses Supabase Auth admin ujian sementara daripada sesi yang disahkan. Jangan gunakan service-role key, menyalin refresh token atau mengomit token ke fail. JWT admin hanya digunakan oleh `setup()` untuk prapendaftaran; operasi peserta menggunakan kunci awam. Login/mendapatkan JWT bukan ukuran beban dalam contoh ini.

## 2. Simpan contoh k6

Cipta fail tempatan `load-tests/checkin.js` (bahan run ujian, bukan fail kod aplikasi) dan salin contoh berikut. Semua KP ialah data sintetik 12 digit; ia tidak perlu menepati tarikh lahir sebenar. Tiada KP dimasukkan ke URL, label metrik atau output.

```javascript
import http from 'k6/http';
import { check, sleep } from 'k6';
import exec from 'k6/execution';
import { Rate } from 'k6/metrics';

const app = (__ENV.APP_URL || '').replace(/\/$/, '');
const sb = (__ENV.SUPABASE_URL || '').replace(/\/$/, '');
const key = __ENV.SUPABASE_PUBLIC_KEY || '';
const adminToken = __ENV.ADMIN_ACCESS_TOKEN || '';
const eventId = __ENV.EVENT_ID || '';
const code = (__ENV.SESSION_CODE || '').trim().toUpperCase();
const vus = Number(__ENV.USERS || 5);
if (!app || !sb || !key || !adminToken || !eventId || !code) {
  throw new Error('Lengkapkan konfigurasi staging dan token admin ujian sementara.');
}
if (!Number.isInteger(vus) || vus < 1 || vus > 400) {
  throw new Error('USERS mesti nombor bulat 1 hingga 400.');
}

const successful = new Rate('checkin_success');
const cardValid = new Rate('card_valid');
const retryStable = new Rate('retry_stable');
export const options = {
  scenarios: { cohort: { executor: 'per-vu-iterations', vus, iterations: 1, maxDuration: '10m' } },
  // Nama operasi tetap mengelakkan token/URL individu menjadi label metrik.
  systemTags: ['status', 'method', 'name', 'scenario', 'expected_response'],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    checkin_success: ['rate>0.99'], card_valid: ['rate>0.99'], retry_stable: ['rate==1'],
    'http_req_duration{name:rpc_check_in_participant}': ['p(95)<1500', 'p(99)<4000'],
    'http_req_duration{name:rpc_get_passport}': ['p(95)<750', 'p(99)<2000'],
  },
};
function headers(admin = false) {
  const h = { apikey: key, 'Content-Type': 'application/json' };
  if (admin) h.Authorization = `Bearer ${adminToken}`;
  else if (key.startsWith('eyJ')) h.Authorization = `Bearer ${key}`;
  return h;
}
function rpc(name, payload, admin = false) {
  return http.post(`${sb}/rest/v1/rpc/${name}`, JSON.stringify(payload), {
    headers: headers(admin), tags: { name: `rpc_${name}` }, timeout: '15s',
  });
}
function json(response) { try { return response.json(); } catch { return null; } }
function validCard(response, token) {
  const card = json(response);
  return response.status === 200 && card?.token_pasport === token
    && Number.isInteger(card.no_pasport) && card.no_pasport > 0
    && card.perhimpunan?.kod_sesi === code
    && !Object.prototype.hasOwnProperty.call(card, 'no_kp')
    && !Object.prototype.hasOwnProperty.call(card, 'emel');
}

export function setup() {
  // Satu kelompok admin sebelum VU bermula. Sesi mestilah baharu/kosong.
  const participants = Array.from({ length: vus }, (_, index) => ({
    nama_pegawai: `PESERTA UJIAN ${index + 1}`,
    no_kp: `99000000${String(index + 1).padStart(4, '0')}`,
    bahagian_unit: 'UNIT UJIAN', emel: null,
  }));
  const response = rpc('preregister_participants', { event_id: eventId, participants }, true);
  if (response.status !== 200 || json(response) !== vus) {
    throw new Error('Fixture belum dapat disahkan. Semak akses/sesi dan senarai sebelum mencuba semula.');
  }
  // Hanya fixture sintetik dalam memori runner; tiada output atau fail KP.
  return { identities: participants.map(person => person.no_kp) };
}

export default function (fixture) {
  const identity = fixture.identities[exec.vu.idInTest - 1];
  http.get(`${app}/daftar?sesi=${encodeURIComponent(code)}`, { tags: { name: 'page_checkin' } });
  sleep(1 + (exec.vu.idInTest % 5) * 0.4);
  const first = rpc('check_in_participant', { session_code: code, identity_number: identity });
  const token = json(first);
  const ok = first.status === 200 && typeof token === 'string'
    && /^PAS-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(token);
  successful.add(ok);
  check(first, { 'check-in returns a full token': () => ok });
  if (!ok) { cardValid.add(false); retryStable.add(false); return; }

  const before = rpc('get_passport', { passport_token: token });
  const beforeCard = json(before);
  const cardOk = validCard(before, token);
  cardValid.add(cardOk);
  check(before, { 'card matches event and excludes private fields': () => cardOk });
  const page = http.get(`${app}/kad/${encodeURIComponent(token)}`, { tags: { name: 'page_card' } });
  check(page, { 'card page is reachable': r => r.status === 200 });

  sleep(1);
  const retry = rpc('check_in_participant', { session_code: code, identity_number: identity });
  const after = rpc('get_passport', { passport_token: token });
  const afterCard = json(after);
  const stable = retry.status === 200 && json(retry) === token && cardOk && validCard(after, token)
    && afterCard.no_pasport === beforeCard.no_pasport
    && afterCard.waktu_hadir === beforeCard.waktu_hadir;
  retryStable.add(stable);
  check(retry, { 'retry keeps token, number and attendance time': () => stable });

  for (let i = 0; i < 6; i++) {
    const session = http.get(`${sb}/rest/v1/perhimpunan?select=id,kod_sesi&status_aktif=eq.true`, {
      headers: headers(), tags: { name: 'read_active_session' },
    });
    check(session, { 'active session remains the fixture': r => {
      const rows = json(r);
      return r.status === 200 && Array.isArray(rows) && rows.length === 1 && rows[0].id === eventId;
    } });
    const count = rpc('get_attendance_count', { event_id: eventId });
    check(count, { 'attendance count is numeric': r => r.status === 200 && Number.isInteger(json(r)) && json(r) >= 0 });
    sleep(10); // Poll selepas respons selesai, seperti aplikasi.
  }
}
```

`setup()` mempunyai side effect: ia mempradaftar kohort dalam database ujian. Jika run gagal selepas setup, periksa senarai dahulu. Mengulang pada sesi sama akan ditolak kerana KP fixture sudah wujud. Jangan menukar fixture kepada nama rawak untuk menyembunyikan pendua; cipta sesi ujian baharu.

Contoh menggunakan satu iterasi bagi setiap VU: setiap VU mewakili seorang peserta, satu check-in baharu dan satu retry. Ia menguji cohort/lonjakan awal disusuli kira-kira seminit polling; ia **bukan** run tahan tahap 10 minit atau ujian keseluruhan aliran pelayar. Ubah profil secara sengaja untuk rancangan penuh, dengan kohort prapendaftaran yang mencukupi.

## 3. Jalankan smoke dahulu

Tetapkan pemboleh ubah hanya kepada projek ujian. UUID/kod sesi mesti sepadan. Nilai berikut ialah placeholder:

```powershell
$env:APP_URL = 'https://staging.example.invalid'
$env:SUPABASE_URL = 'https://your-test-project.supabase.co'
$env:SUPABASE_PUBLIC_KEY = 'test-publishable-or-anon-key'
$env:EVENT_ID = '00000000-0000-4000-8000-000000000010'
$env:SESSION_CODE = 'UJIAN-ARPA-001'
$env:USERS = '5'
# Baca JWT ujian tanpa menulis nilainya ke sejarah perintah.
$taskAdminJwt = Read-Host 'JWT akses admin ujian sementara' -AsSecureString
$env:ADMIN_ACCESS_TOKEN = [System.Net.NetworkCredential]::new('', $taskAdminJwt).Password
k6 run .\load-tests\checkin.js
Remove-Item Env:ADMIN_ACCESS_TOKEN
```

Jangan gunakan `--http-debug` atau mencetak body RPC kerana payload mengandungi KP, walaupun fixture ini sintetik. Jangan berkongsi token/kredensial dalam screenshot hasil. Run smoke mesti disemak pada dashboard: 5 dipradaftar, 5 hadir, count 5 dan retry tanpa tambahan. Semak laporan tanpa KP dan kad tanpa KP/e-mel. Setup tidak menambah count sebelum VU bermula.

## 4. Tahap rasmi dan rekonsiliasi

Untuk setiap tahap, cipta sesi baharu dan ubah `EVENT_ID`, `SESSION_CODE` serta `USERS` kepada 100/200/300/400. Dapatkan JWT ujian yang masih sah untuk setup. Rekod konfigurasi hosting, rantau, tier, versi aplikasi/migrasi dan kadar permintaan sebenar. Ulang tahap serta profil tahan/campuran dalam pelan lengkap; jangan menyamakan VU dengan requests/s.

Selepas beban reda, semak sebagai admin:

```sql
-- Gantikan UUID hanya dengan sesi sintetik run yang dikenal pasti.
SELECT count(*) AS preregistered FROM public.pendaftaran_peserta
WHERE perhimpunan_id='00000000-0000-4000-8000-000000000010';
SELECT count(*) AS attended,count(DISTINCT pendaftaran_id) AS unique_registrations,
       count(DISTINCT no_pasport) AS unique_numbers,count(DISTINCT token_pasport) AS unique_tokens
FROM public.kehadiran_peserta
WHERE perhimpunan_id='00000000-0000-4000-8000-000000000010';
```

Run berjaya mesti mempunyai jumlah hadir sama dengan check-in unik yang committed, tanpa nombor/token/pendaftaran berganda. Respons timeout mungkin committed; semak rekonsiliasi sebelum menganggap data hilang. Jangan mencetak senarai KP/token untuk membuat perbandingan jumlah.

Uji kes negatif dan cabutan secara berasingan: KP tidak dipradaftar/tidak sah, sesi tertutup, akaun biasa, dua check-in serentak, dua admin draw, timeout/retry `draw_id` sama, nombor 1–5 dan pemenang terdahulu. Jangan mencampurkan penolakan yang dijangka ke metrik ralat trafik sah baseline.

## 5. Rekod batas bukti

GET halaman 200 tidak mengesahkan hidrasi React, kandungan QR selepas hidrasi atau eksport imej. Uji pelayar/telefon: borang KP, kad lama/baharu, QR sama hos, PNG/PDF, pautan PDF, kamera, Wi-Fi dewan, reduced motion dan fullscreen. Ujian sambungan tiga klien dalam repositori ialah ujian integriti, bukan beban 400 pengguna.

Laporkan setiap tahap sebagai lulus/gagal/belum diuji bersama p95/p99 setiap operasi dan rekonsiliasi. Jika tiada persekitaran sasaran atau run belum dilakukan, tulis **kapasiti belum diukur**. Cleanup menggunakan alat admin selepas mengesahkan UUID sesi sintetik; jangan padam semua sesi atau data acara sebenar.
