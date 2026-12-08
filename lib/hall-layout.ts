// Pelan dewan (SEMENTARA): dilukis daripada lakaran tangan urus setia, 8 Disember 2026.
//
// Cara mengemas kini pelan:
// - Koordinat menggunakan unit viewBox (lebar `width`, tinggi `height`); x ke kanan, y ke bawah.
//   Pentas di atas, pintu masuk di bawah kiri.
// - Setiap meja: `label` mesti SAMA dengan nilai lajur NO. MEJA dalam Excel prapendaftaran.
//   Padanan tidak mengira huruf besar/kecil, ruang atau awalan "Meja " (contoh: "meja 5", "5" dan
//   "VIP1"/"VIP 1" dianggap sama).
// - Tambah, buang atau alihkan meja dengan mengubah senarai `tables`. Label mesti unik.
// - `kind: 'vip'` dipaparkan dengan bingkai emas; `'normal'` untuk meja biasa.
// - Selepas mengubah, jalankan `npm test` (ujian integriti pelan) dan semak /admin/pelan.
//
// Penomboran sementara (menunggu pengesahan urus setia): VIP 1–8 dari kiri ke kanan, barisan hadapan
// dahulu; blok kiri 1–24 kemudian blok kanan 25–52, setiap blok dari hadapan ke belakang, kiri ke kanan.

export type HallTableKind = 'vip' | 'normal';
export type HallTable = { label: string; x: number; y: number; kind: HallTableKind };
export type HallRect = { x: number; y: number; width: number; height: number; label: string };
export type HallLayout = {
  width: number;
  height: number;
  tableRadius: number;
  stage: HallRect;
  aisle: HallRect;
  walkway: HallRect;
  door: HallRect;
  tables: HallTable[];
};

export const HALL_LAYOUT: HallLayout = {
  width: 1300,
  height: 1390,
  tableRadius: 40,
  stage: { x: 205, y: 40, width: 670, height: 70, label: 'PENTAS' },
  aisle: { x: 680, y: 330, width: 50, height: 960, label: 'Laluan tengah' },
  walkway: { x: 30, y: 1210, width: 700, height: 80, label: 'Laluan Masuk' },
  door: { x: 0, y: 1205, width: 30, height: 90, label: 'Pintu Masuk' },
  tables: [
  // Meja VIP
  { label: 'VIP 1', x: 330, y: 370, kind: 'vip' },
  { label: 'VIP 2', x: 520, y: 370, kind: 'vip' },
  { label: 'VIP 3', x: 890, y: 370, kind: 'vip' },
  { label: 'VIP 4', x: 1080, y: 370, kind: 'vip' },
  { label: 'VIP 5', x: 420, y: 465, kind: 'vip' },
  { label: 'VIP 6', x: 590, y: 465, kind: 'vip' },
  { label: 'VIP 7', x: 820, y: 465, kind: 'vip' },
  { label: 'VIP 8', x: 990, y: 465, kind: 'vip' },
  // Blok kiri: meja 1–24
  { label: '1', x: 257, y: 630, kind: 'normal' },
  { label: '2', x: 402, y: 630, kind: 'normal' },
  { label: '3', x: 547, y: 630, kind: 'normal' },
  { label: '4', x: 185, y: 718, kind: 'normal' },
  { label: '5', x: 330, y: 718, kind: 'normal' },
  { label: '6', x: 475, y: 718, kind: 'normal' },
  { label: '7', x: 620, y: 718, kind: 'normal' },
  { label: '8', x: 257, y: 806, kind: 'normal' },
  { label: '9', x: 402, y: 806, kind: 'normal' },
  { label: '10', x: 547, y: 806, kind: 'normal' },
  { label: '11', x: 185, y: 894, kind: 'normal' },
  { label: '12', x: 330, y: 894, kind: 'normal' },
  { label: '13', x: 475, y: 894, kind: 'normal' },
  { label: '14', x: 620, y: 894, kind: 'normal' },
  { label: '15', x: 257, y: 982, kind: 'normal' },
  { label: '16', x: 402, y: 982, kind: 'normal' },
  { label: '17', x: 547, y: 982, kind: 'normal' },
  { label: '18', x: 185, y: 1070, kind: 'normal' },
  { label: '19', x: 330, y: 1070, kind: 'normal' },
  { label: '20', x: 475, y: 1070, kind: 'normal' },
  { label: '21', x: 620, y: 1070, kind: 'normal' },
  { label: '22', x: 257, y: 1158, kind: 'normal' },
  { label: '23', x: 402, y: 1158, kind: 'normal' },
  { label: '24', x: 547, y: 1158, kind: 'normal' },
  // Blok kanan: meja 25–52
  { label: '25', x: 862, y: 615, kind: 'normal' },
  { label: '26', x: 1007, y: 615, kind: 'normal' },
  { label: '27', x: 1152, y: 615, kind: 'normal' },
  { label: '28', x: 790, y: 703, kind: 'normal' },
  { label: '29', x: 935, y: 703, kind: 'normal' },
  { label: '30', x: 1080, y: 703, kind: 'normal' },
  { label: '31', x: 1225, y: 703, kind: 'normal' },
  { label: '32', x: 862, y: 791, kind: 'normal' },
  { label: '33', x: 1007, y: 791, kind: 'normal' },
  { label: '34', x: 1152, y: 791, kind: 'normal' },
  { label: '35', x: 790, y: 879, kind: 'normal' },
  { label: '36', x: 935, y: 879, kind: 'normal' },
  { label: '37', x: 1080, y: 879, kind: 'normal' },
  { label: '38', x: 1225, y: 879, kind: 'normal' },
  { label: '39', x: 862, y: 967, kind: 'normal' },
  { label: '40', x: 1007, y: 967, kind: 'normal' },
  { label: '41', x: 1152, y: 967, kind: 'normal' },
  { label: '42', x: 790, y: 1055, kind: 'normal' },
  { label: '43', x: 935, y: 1055, kind: 'normal' },
  { label: '44', x: 1080, y: 1055, kind: 'normal' },
  { label: '45', x: 1225, y: 1055, kind: 'normal' },
  { label: '46', x: 862, y: 1143, kind: 'normal' },
  { label: '47', x: 1007, y: 1143, kind: 'normal' },
  { label: '48', x: 1152, y: 1143, kind: 'normal' },
  { label: '49', x: 790, y: 1231, kind: 'normal' },
  { label: '50', x: 935, y: 1231, kind: 'normal' },
  { label: '51', x: 1080, y: 1231, kind: 'normal' },
  { label: '52', x: 1225, y: 1231, kind: 'normal' },
  ],
};

/** Normalised key for a table label: lowercase, no whitespace, no leading "Meja". */
export function hallTableKey(value: string | number | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const key = String(value).trim().toLowerCase().replace(/^meja(?![a-z])/, '').replace(/\s+/g, '');
  return key || null;
}

export function findHallTable(value: string | number | null | undefined, layout: HallLayout = HALL_LAYOUT): HallTable | null {
  const key = hallTableKey(value);
  if (!key) return null;
  return layout.tables.find(table => hallTableKey(table.label) === key) ?? null;
}

export type UnmatchedTable = { value: string; count: number; names: string[] };

/** Preregistered table values that do not match any table in the layout (for typo checks). */
export function unmatchedTables(rows: { no_meja?: string | null; nama_pegawai?: string | null }[], layout: HallLayout = HALL_LAYOUT): UnmatchedTable[] {
  const known = new Set(layout.tables.map(table => hallTableKey(table.label)));
  const found = new Map<string, UnmatchedTable>();
  for (const row of rows) {
    const key = hallTableKey(row.no_meja);
    if (!key || known.has(key)) continue;
    const entry = found.get(key) ?? { value: String(row.no_meja).trim().replace(/\s+/g, ' '), count: 0, names: [] };
    entry.count += 1;
    if (row.nama_pegawai) entry.names.push(row.nama_pegawai);
    found.set(key, entry);
  }
  return [...found.values()].sort((a, b) => a.value.localeCompare(b.value, 'ms', { numeric: true }));
}

/** Seats per layout table, keyed by table label. */
export function tableOccupancy(rows: { no_meja?: string | null }[], layout: HallLayout = HALL_LAYOUT): Map<string, number> {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const table = findHallTable(row.no_meja, layout);
    if (table) counts.set(table.label, (counts.get(table.label) ?? 0) + 1);
  }
  return counts;
}

/** Problems that would make the plan ambiguous or draw tables off the canvas. Empty when valid. */
export function hallLayoutIssues(layout: HallLayout = HALL_LAYOUT): string[] {
  const issues: string[] = [];
  const seen = new Map<string, string>();
  const r = layout.tableRadius;
  for (const table of layout.tables) {
    const key = hallTableKey(table.label);
    if (!key) { issues.push(`Meja tanpa label di (${table.x}, ${table.y}).`); continue; }
    if (seen.has(key)) issues.push(`Label berganda: "${seen.get(key)}" dan "${table.label}".`);
    else seen.set(key, table.label);
    if (table.x - r < 0 || table.y - r < 0 || table.x + r > layout.width || table.y + r > layout.height) issues.push(`Meja ${table.label} terkeluar daripada pelan.`);
  }
  for (let i = 0; i < layout.tables.length; i += 1) for (let j = i + 1; j < layout.tables.length; j += 1) {
    const a = layout.tables[i], b = layout.tables[j];
    if (Math.hypot(a.x - b.x, a.y - b.y) < r * 2) issues.push(`Meja ${a.label} dan ${b.label} bertindih.`);
  }
  for (const table of layout.tables) for (const area of [layout.stage, layout.aisle, layout.walkway]) {
    const nx = Math.max(area.x, Math.min(table.x, area.x + area.width));
    const ny = Math.max(area.y, Math.min(table.y, area.y + area.height));
    if (Math.hypot(table.x - nx, table.y - ny) < r) issues.push(`Meja ${table.label} bertindih dengan ${area.label}.`);
  }
  return issues;
}
