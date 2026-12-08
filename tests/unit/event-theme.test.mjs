import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveEventTheme } from '../../lib/event-theme.ts';

test('the saved local image choice resolves to METAMORFOSIS artwork', () => {
  assert.deepEqual(resolveEventTheme(' /metamorfosis.png '), {
    kind: 'image', src: '/metamorfosis.png', alt: 'METAMORFOSIS', width: 2172, height: 724,
  });
});

test('text themes, including METAMORFOSIS, retain their text representation', () => {
  for (const text of ['METAMORFOSIS', 'Custom theme\nSecond line', 'https://example.com/image.png', '/other.png']) {
    assert.deepEqual(resolveEventTheme(` ${text} `), {kind: 'text', text});
  }
});

test('optional blank themes use the ARPA awards default', () => {
  for (const value of [null, undefined, '', ' \n ']) assert.deepEqual(resolveEventTheme(value), { kind: 'text', text: 'Majlis Pengiktirafan Agenda Reformasi Perkhidmatan Awam (ARPA) Tahun 2026' });
});
