import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { transpileModule, ModuleKind, JsxEmit } from 'typescript';
import * as React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import { renderToStaticMarkup } from 'react-dom/server';
import { QRCodeSVG } from 'qrcode.react';
import { passportNumber, tableLabel } from '../../lib/attendance.ts';
import { formatDate, formatTime } from '../../lib/date.ts';

async function renderCard(no_meja) {
  const source = await readFile(new URL('../../components/passport-card.tsx', import.meta.url), 'utf8');
  const compiled = transpileModule(source, { compilerOptions: { module: ModuleKind.CommonJS, jsx: JsxEmit.ReactJSX } }).outputText;
  const exports = {};
  const imports = {
    react: { ...React, useSyncExternalStore: (_subscribe, snapshot) => snapshot() },
    'react/jsx-runtime': jsxRuntime,
    'next/image': { default: (props) => { const imageProps = { ...props }; delete imageProps.unoptimized; return jsxRuntime.jsx('img', imageProps); } },
    '@/components/brand-logo': { BrandLogo: () => jsxRuntime.jsx('span', { children: 'Kj' }) },
    '@/components/event-theme': { EventTheme: () => jsxRuntime.jsx('p', { children: 'White & Denim' }) },
    'qrcode.react': { QRCodeSVG },
    'lucide-react': { CheckCircle2: () => null, Award: () => null, Disc3: () => null },
    '@/components/concert-artwork': { MusicWave: () => null },
    '@/lib/attendance': { passportNumber, tableLabel }, '@/lib/date': { formatDate, formatTime },
  };
  new Function('exports', 'require', 'window', compiled)(exports, name => {
    assert.ok(name in imports, `Known dependency: ${name}`);
    return imports[name];
  }, { location: { origin: 'https://majlis.example' } });
  const data = { nama_pegawai: 'Peserta Contoh', bahagian_unit: 'Unit Contoh', no_pasport: 28,
    waktu_hadir: '2026-10-31T00:24:00Z', token_pasport: 'PAS-11111111', no_meja,
    no_kp: '001231101234', emel: 'private@example.com',
    perhimpunan: { tajuk: 'Majlis Contoh', tarikh: '2026-10-31', lokasi: 'Dewan Contoh', kod_sesi: 'KJ26' } };
  return renderToStaticMarkup(exports.PassportCard({ data }));
}

test('attendance card links its QR to the same-origin canonical token URL', async () => {
  const html = await renderCard();
  assert.match(html, /data-passport-qr-link="true" href="https:\/\/majlis\.example\/kad\/PAS-11111111"/);
  const qr = renderToStaticMarkup(React.createElement(QRCodeSVG, { value: 'https://majlis.example/kad/PAS-11111111', size: 100, level: 'H', marginSize: 4, title: 'Kod QR tiket kehadiran' }));
  assert.ok(html.includes(qr), 'QR encodes the same canonical URL as the card link');
  assert.match(html, /No\. Peserta/);
});

test('ticket shows the assigned table, or asks guests without one to go to the counter', async () => {
  assert.match(await renderCard('12'), /<strong>Meja 12<\/strong>/);
  assert.match(await renderCard('VIP 1'), /<strong>Meja VIP 1<\/strong>/);
  assert.match(await renderCard('Meja A3'), /<strong>Meja A3<\/strong>/);
  assert.ok(!(await renderCard('12')).includes('Tiada no. meja'));
  for (const empty of [null, undefined, '', '  ']) {
    const html = await renderCard(empty);
    assert.match(html, /<strong>Tiada no\. meja<\/strong>/, `no-table notice for ${JSON.stringify(empty)}`);
    assert.match(html, /Sila ke kaunter pendaftaran untuk bantuan\./);
    assert.ok(!html.includes('dimohon duduk di meja'));
  }
});

test('attendance card does not expose private identity fields or retired folder content', async () => {
  const html = await renderCard();
  for (const text of ['001231101234', 'private@example.com', 'drive.google', 'BRSA', 'META AIRLINES', 'Boarding Pass']) assert.ok(!html.includes(text), text);
  assert.match(html, /<strong>Majlis Pengiktirafan ARPA Tahun 2026<\/strong>/);
  assert.match(html, /Tiket Kehadiran/);
});
