// Pelan dewan: "Cadangan Susun Atur Dewan" (slaid 21), dewan 61.8 m x 32.4 m, 8 Disember 2026.
//
// Cara mengemas kini pelan:
// - Koordinat menggunakan unit viewBox (lebar `width`, tinggi `height`); x ke kanan, y ke bawah.
//   Dinding atas = skrin LED, pentas utama di dinding kiri, pintu masuk di bawah (hujung karpet merah).
//   Pelan tidak mengikut skala tepat.
// - Setiap meja: `label` mesti SAMA dengan nilai lajur NO. MEJA dalam Excel prapendaftaran.
//   Padanan tidak mengira huruf besar/kecil, ruang atau awalan "Meja " (contoh: "meja 5", "5" dan
//   "vvip"/"VVIP" dianggap sama).
// - Tambah, buang atau alihkan meja dengan mengubah senarai `tables`. Label mesti unik.
// - `kind: 'vip'` dipaparkan dengan bingkai emas; `'normal'` untuk meja biasa.
// - `areas` ialah ruang yang tidak boleh diletakkan meja (pentas, band, teknikal dan lain-lain);
//   `carpet` ialah karpet merah berbentuk L yang diikut oleh laluan ke meja (`hallRoute`).
// - Selepas mengubah, jalankan `npm test` (ujian integriti pelan dan laluan) dan semak /admin/pelan.
//
// Penomboran (CADANGAN, menunggu pengesahan urus setia): VVIP di sebelah pentas; blok atas 1–59,
// blok kiri bawah 60–83, blok kanan 84–108. Dalam setiap blok, barisan dari atas (dinding LED) ke
// bawah, setiap barisan dari kiri (sebelah pentas) ke kanan.

export type HallTableKind = 'vip' | 'normal';
export type HallTable = { label: string; x: number; y: number; kind: HallTableKind };
export type HallRect = { x: number; y: number; width: number; height: number; label: string };
export type HallAreaKind = 'stage' | 'screen' | 'feature' | 'band' | 'tech';
export type HallArea = HallRect & { kind: HallAreaKind };
export type HallLayout = {
  width: number;
  height: number;
  tableRadius: number;
  /** Fixed features tables must not overlap. Drawn in order (later on top). */
  areas: HallArea[];
  /** Red carpet: vertical strip from the entrance, then the strip across to the VVIP table. */
  carpet: { up: HallRect; across: HallRect };
  entrance: HallRect;
  /** Guest route: up the carpet; tables above the carpet are reached along `crossY`, then up a column gap. */
  routing: { crossY: number; rowGap: number; columnGap: number };
  tables: HallTable[];
};

export const HALL_LAYOUT: HallLayout = {
  width: 1860,
  height: 1000,
  tableRadius: 26,
  areas: [
    { x: 712, y: 12, width: 356, height: 40, label: 'LED', kind: 'screen' },
    { x: 40, y: 30, width: 200, height: 60, label: 'Backdrop', kind: 'feature' },
    { x: 260, y: 110, width: 110, height: 50, label: 'Rostrum', kind: 'feature' },
    { x: 10, y: 200, width: 40, height: 420, label: 'LED', kind: 'screen' },
    { x: 60, y: 200, width: 280, height: 420, label: 'PENTAS UTAMA', kind: 'stage' },
    { x: 220, y: 545, width: 110, height: 50, label: 'Rostrum', kind: 'feature' },
    { x: 350, y: 225, width: 80, height: 45, label: 'Piala', kind: 'feature' },
    { x: 20, y: 690, width: 300, height: 270, label: 'Band', kind: 'band' },
    { x: 720, y: 925, width: 300, height: 55, label: 'Teknikal', kind: 'tech' },
  ],
  carpet: {
    up: { x: 1145, y: 492, width: 90, height: 508, label: 'Karpet merah' },
    across: { x: 480, y: 492, width: 755, height: 60, label: 'Karpet merah' },
  },
  entrance: { x: 1140, y: 988, width: 100, height: 12, label: 'Pintu Masuk' },
  routing: { crossY: 482, rowGap: 39, columnGap: 55 },
  tables: [
    // Meja VVIP (di sebelah pentas, hujung karpet merah)
    { label: 'VVIP', x: 440, y: 522, kind: 'vip' },
    // Blok atas: meja 1–59
    { label: '1', x: 530, y: 130, kind: 'normal' },
    { label: '2', x: 640, y: 130, kind: 'normal' },
    { label: '3', x: 750, y: 130, kind: 'normal' },
    { label: '4', x: 860, y: 130, kind: 'normal' },
    { label: '5', x: 970, y: 130, kind: 'normal' },
    { label: '6', x: 1080, y: 130, kind: 'normal' },
    { label: '7', x: 1190, y: 130, kind: 'normal' },
    { label: '8', x: 1300, y: 130, kind: 'normal' },
    { label: '9', x: 1410, y: 130, kind: 'normal' },
    { label: '10', x: 1520, y: 130, kind: 'normal' },
    { label: '11', x: 1630, y: 130, kind: 'normal' },
    { label: '12', x: 1740, y: 130, kind: 'normal' },
    { label: '13', x: 530, y: 208, kind: 'normal' },
    { label: '14', x: 640, y: 208, kind: 'normal' },
    { label: '15', x: 750, y: 208, kind: 'normal' },
    { label: '16', x: 860, y: 208, kind: 'normal' },
    { label: '17', x: 970, y: 208, kind: 'normal' },
    { label: '18', x: 1080, y: 208, kind: 'normal' },
    { label: '19', x: 1190, y: 208, kind: 'normal' },
    { label: '20', x: 1300, y: 208, kind: 'normal' },
    { label: '21', x: 1410, y: 208, kind: 'normal' },
    { label: '22', x: 1520, y: 208, kind: 'normal' },
    { label: '23', x: 1630, y: 208, kind: 'normal' },
    { label: '24', x: 1740, y: 208, kind: 'normal' },
    { label: '25', x: 530, y: 286, kind: 'normal' },
    { label: '26', x: 640, y: 286, kind: 'normal' },
    { label: '27', x: 750, y: 286, kind: 'normal' },
    { label: '28', x: 860, y: 286, kind: 'normal' },
    { label: '29', x: 970, y: 286, kind: 'normal' },
    { label: '30', x: 1080, y: 286, kind: 'normal' },
    { label: '31', x: 1190, y: 286, kind: 'normal' },
    { label: '32', x: 1300, y: 286, kind: 'normal' },
    { label: '33', x: 1410, y: 286, kind: 'normal' },
    { label: '34', x: 1520, y: 286, kind: 'normal' },
    { label: '35', x: 1630, y: 286, kind: 'normal' },
    { label: '36', x: 1740, y: 286, kind: 'normal' },
    { label: '37', x: 530, y: 364, kind: 'normal' },
    { label: '38', x: 640, y: 364, kind: 'normal' },
    { label: '39', x: 750, y: 364, kind: 'normal' },
    { label: '40', x: 860, y: 364, kind: 'normal' },
    { label: '41', x: 970, y: 364, kind: 'normal' },
    { label: '42', x: 1080, y: 364, kind: 'normal' },
    { label: '43', x: 1190, y: 364, kind: 'normal' },
    { label: '44', x: 1300, y: 364, kind: 'normal' },
    { label: '45', x: 1410, y: 364, kind: 'normal' },
    { label: '46', x: 1520, y: 364, kind: 'normal' },
    { label: '47', x: 1630, y: 364, kind: 'normal' },
    { label: '48', x: 1740, y: 364, kind: 'normal' },
    { label: '49', x: 640, y: 442, kind: 'normal' },
    { label: '50', x: 750, y: 442, kind: 'normal' },
    { label: '51', x: 860, y: 442, kind: 'normal' },
    { label: '52', x: 970, y: 442, kind: 'normal' },
    { label: '53', x: 1080, y: 442, kind: 'normal' },
    { label: '54', x: 1190, y: 442, kind: 'normal' },
    { label: '55', x: 1300, y: 442, kind: 'normal' },
    { label: '56', x: 1410, y: 442, kind: 'normal' },
    { label: '57', x: 1520, y: 442, kind: 'normal' },
    { label: '58', x: 1630, y: 442, kind: 'normal' },
    { label: '59', x: 1740, y: 442, kind: 'normal' },
    // Blok kiri bawah: meja 60–83
    { label: '60', x: 530, y: 610, kind: 'normal' },
    { label: '61', x: 640, y: 610, kind: 'normal' },
    { label: '62', x: 750, y: 610, kind: 'normal' },
    { label: '63', x: 860, y: 610, kind: 'normal' },
    { label: '64', x: 970, y: 610, kind: 'normal' },
    { label: '65', x: 1080, y: 610, kind: 'normal' },
    { label: '66', x: 530, y: 688, kind: 'normal' },
    { label: '67', x: 640, y: 688, kind: 'normal' },
    { label: '68', x: 750, y: 688, kind: 'normal' },
    { label: '69', x: 860, y: 688, kind: 'normal' },
    { label: '70', x: 970, y: 688, kind: 'normal' },
    { label: '71', x: 1080, y: 688, kind: 'normal' },
    { label: '72', x: 530, y: 766, kind: 'normal' },
    { label: '73', x: 640, y: 766, kind: 'normal' },
    { label: '74', x: 750, y: 766, kind: 'normal' },
    { label: '75', x: 860, y: 766, kind: 'normal' },
    { label: '76', x: 970, y: 766, kind: 'normal' },
    { label: '77', x: 1080, y: 766, kind: 'normal' },
    { label: '78', x: 530, y: 844, kind: 'normal' },
    { label: '79', x: 640, y: 844, kind: 'normal' },
    { label: '80', x: 750, y: 844, kind: 'normal' },
    { label: '81', x: 860, y: 844, kind: 'normal' },
    { label: '82', x: 970, y: 844, kind: 'normal' },
    { label: '83', x: 1080, y: 844, kind: 'normal' },
    // Blok kanan: meja 84–108
    { label: '84', x: 1300, y: 522, kind: 'normal' },
    { label: '85', x: 1410, y: 522, kind: 'normal' },
    { label: '86', x: 1520, y: 522, kind: 'normal' },
    { label: '87', x: 1630, y: 522, kind: 'normal' },
    { label: '88', x: 1740, y: 522, kind: 'normal' },
    { label: '89', x: 1300, y: 610, kind: 'normal' },
    { label: '90', x: 1410, y: 610, kind: 'normal' },
    { label: '91', x: 1520, y: 610, kind: 'normal' },
    { label: '92', x: 1630, y: 610, kind: 'normal' },
    { label: '93', x: 1740, y: 610, kind: 'normal' },
    { label: '94', x: 1300, y: 688, kind: 'normal' },
    { label: '95', x: 1410, y: 688, kind: 'normal' },
    { label: '96', x: 1520, y: 688, kind: 'normal' },
    { label: '97', x: 1630, y: 688, kind: 'normal' },
    { label: '98', x: 1740, y: 688, kind: 'normal' },
    { label: '99', x: 1300, y: 766, kind: 'normal' },
    { label: '100', x: 1410, y: 766, kind: 'normal' },
    { label: '101', x: 1520, y: 766, kind: 'normal' },
    { label: '102', x: 1630, y: 766, kind: 'normal' },
    { label: '103', x: 1740, y: 766, kind: 'normal' },
    { label: '104', x: 1300, y: 844, kind: 'normal' },
    { label: '105', x: 1410, y: 844, kind: 'normal' },
    { label: '106', x: 1520, y: 844, kind: 'normal' },
    { label: '107', x: 1630, y: 844, kind: 'normal' },
    { label: '108', x: 1740, y: 844, kind: 'normal' },
  ],
};

/** Walking route from the entrance to a table, as [x, y] points. */
export function hallRoute(table: HallTable, layout: HallLayout = HALL_LAYOUT): [number, number][] {
  const r = layout.tableRadius;
  const { up, across } = layout.carpet;
  const { crossY, rowGap, columnGap } = layout.routing;
  const carpetX = up.x + up.width / 2;
  const start: [number, number] = [carpetX, layout.entrance.y];
  // Beside the carpet (the VVIP table): walk up, then along the carpet.
  if (table.x + r <= across.x) {
    const y = across.y + across.height / 2;
    return [start, [carpetX, y], [table.x + r, y]];
  }
  // Tables above the carpet: walk to the top of the carpet, across, then up the gap right of the table.
  if (table.y < across.y) {
    const gapX = table.x + columnGap;
    return [start, [carpetX, crossY], [gapX, crossY], [gapX, table.y], [table.x + r, table.y]];
  }
  // Tables below the carpet strip: walk up to the gap above the row, across, then down to the table.
  const gapY = table.y - rowGap;
  return [start, [carpetX, gapY], [table.x, gapY], [table.x, table.y - r]];
}

export type HallTableLocation = { area: string; directions: string };

/** Plain-language location of a table, from the guest's point of view entering at the foot of the carpet. */
export function hallTableLocation(table: HallTable, layout: HallLayout = HALL_LAYOUT): HallTableLocation {
  const r = layout.tableRadius;
  const { up, across } = layout.carpet;
  if (table.x + r <= across.x) return { area: 'Sebelah pentas', directions: 'Ikut karpet merah hingga ke hujungnya. Meja ini di sebelah pentas utama.' };
  const upper = table.y < across.y;
  const left = table.x < up.x;
  const block = layout.tables.filter(other => other.x + r > across.x && (other.y < across.y) === upper && (upper || (other.x < up.x) === left));
  // Rows are counted from the carpet (upper block) or from the entrance (blocks beside the carpet): nearest first.
  const rows = [...new Set(block.map(other => other.y))].sort((a, b) => b - a);
  const row = rows.indexOf(table.y) + 1;
  const inRow = block.filter(other => other.y === table.y).map(other => other.x)
    .sort((a, b) => upper ? a - b : Math.abs(a - up.x) - Math.abs(b - up.x));
  const seat = inRow.indexOf(table.x) + 1;
  if (upper) return { area: 'Seberang karpet (arah skrin LED)', directions: `Ikut karpet merah hingga ke selekoh. Meja ini di seberang karpet: barisan ke-${row} dari karpet, meja ke-${seat} dari arah pentas.` };
  const side = left ? 'kiri' : 'kanan';
  return { area: `Sebelah ${side} karpet`, directions: `Ikut karpet merah dari pintu masuk. Meja ini di sebelah ${side} karpet: barisan ke-${row} dari pintu masuk, meja ke-${seat} dari karpet.` };
}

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
  for (const table of layout.tables) for (const area of [...layout.areas, layout.carpet.up, layout.carpet.across]) {
    const nx = Math.max(area.x, Math.min(table.x, area.x + area.width));
    const ny = Math.max(area.y, Math.min(table.y, area.y + area.height));
    if (Math.hypot(table.x - nx, table.y - ny) < r) issues.push(`Meja ${table.label} bertindih dengan ${area.label}.`);
  }
  return issues;
}
