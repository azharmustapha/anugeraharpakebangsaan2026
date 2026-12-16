// Pelan dewan: susun atur 100 meja + 1 meja VVIP (lampiran urus setia, 16 Disember 2026;
// meja 101–104, lajur paling kanan di atas karpet, dibuang atas permintaan urus setia).
//
// Cara mengemas kini pelan:
// - Koordinat menggunakan unit viewBox (lebar `width`, tinggi `height`); x ke kanan, y ke bawah.
//   `wall` ialah dinding dewan. Pentas utama di dinding kiri, Pintu 1–6 di dinding atas,
//   Pintu 1–7 di dinding bawah; Pintu 5 bawah ialah Pintu Utama (hujung karpet merah).
//   Pelan tidak mengikut skala tepat.
// - Setiap meja: `label` mesti SAMA dengan nilai lajur NO. MEJA dalam Excel prapendaftaran.
//   Padanan tidak mengira huruf besar/kecil, ruang atau awalan "Meja " (contoh: "meja 5", "5" dan
//   "vvip"/"VVIP" dianggap sama).
// - Nombor meja biasa ditetapkan dalam `TABLE_GRID` di bawah, disusun SAMA seperti lukisan pelan
//   (8 barisan x 13 lajur; 12 lajur di atas karpet). Tukar nombor terus dalam grid; label mesti unik.
// - `kind: 'vip'` dipaparkan dengan bingkai emas; `'normal'` untuk meja biasa.
// - `areas` ialah ruang yang tidak boleh diletakkan meja (pentas, emcee, teknikal dan lain-lain);
//   `carpet` ialah karpet merah berbentuk L yang diikut oleh laluan ke meja (`hallRoute`).
// - Selepas mengubah, jalankan `npm test` (ujian integriti pelan dan laluan) dan semak /admin/pelan.
//
// Nota: lampiran asal menunjukkan "32" dua kali (lajur ke-4, blok kiri bawah) dan tiada 31.
// Meja paling bawah dalam lajur itu dianggap 31 (menunggu pengesahan urus setia).

export type HallTableKind = 'vip' | 'normal';
export type HallTable = { label: string; x: number; y: number; kind: HallTableKind };
export type HallRect = { x: number; y: number; width: number; height: number; label: string };
export type HallAreaKind = 'stage' | 'screen' | 'feature' | 'band' | 'tech';
export type HallArea = HallRect & { kind: HallAreaKind };
/** A door in the top or bottom wall, centred on `x`. */
export type HallDoor = { x: number; side: 'top' | 'bottom'; label: string; main?: boolean };
export type HallLayout = {
  width: number;
  height: number;
  tableRadius: number;
  /** The hall's walls; doors and their labels sit on and just outside it. */
  wall: { x: number; y: number; width: number; height: number };
  doors: HallDoor[];
  /** Fixed features tables must not overlap. Drawn in order (later on top). */
  areas: HallArea[];
  /** Red carpet: vertical strip from the entrance, then the strip across to the VVIP table. */
  carpet: { up: HallRect; across: HallRect };
  entrance: HallRect;
  /** Guest route: up the carpet; tables above the carpet are reached along `crossY`, then up a column gap. */
  routing: { crossY: number; rowGap: number; columnGap: number };
  tables: HallTable[];
};

// Lajur meja dari kiri (sebelah pentas) ke kanan: 8 lajur kiri karpet, 5 lajur kanan karpet.
const COLUMN_X = [540, 632, 724, 816, 908, 1000, 1092, 1184, 1372, 1464, 1556, 1648, 1740];
// Barisan meja dari atas (Pintu 1–6) ke bawah: 4 barisan di atas karpet, 4 barisan di bawah.
const ROW_Y = [155, 240, 325, 410, 580, 665, 750, 835];
// Nombor meja, disusun seperti lukisan pelan (barisan x lajur).
const TABLE_GRID: string[][] = [
  ['8', '12', '21', '28', '37', '44', '53', '60', '72', '76', '85', '92'],
  ['7', '11', '22', '27', '38', '43', '54', '59', '71', '75', '86', '91'],
  ['6', '10', '23', '26', '39', '42', '55', '58', '70', '74', '87', '90'],
  ['5', '9', '24', '25', '40', '41', '56', '57', '69', '73', '88', '89'],
  // ---------------------------- karpet merah ----------------------------
  ['4', '13', '20', '32', '33', '48', '49', '64', '68', '77', '84', '93', '100'],
  ['3', '14', '19', '29', '34', '47', '50', '63', '67', '78', '83', '94', '99'],
  ['2', '15', '18', '30', '35', '46', '51', '62', '66', '79', '82', '95', '98'],
  ['1', '16', '17', '31', '36', '45', '52', '61', '65', '80', '81', '96', '97'],
];

const GRID_TABLES: HallTable[] = TABLE_GRID.flatMap((row, r) => row.map((label, c) => ({ label, x: COLUMN_X[c], y: ROW_Y[r], kind: 'normal' as const })))
  .sort((a, b) => Number(a.label) - Number(b.label) || a.label.localeCompare(b.label));

export const HALL_LAYOUT: HallLayout = {
  width: 1900,
  height: 990,
  tableRadius: 26,
  wall: { x: 20, y: 40, width: 1860, height: 900 },
  doors: [
    { x: 88, side: 'top', label: 'Pintu 1' },
    { x: 332, side: 'top', label: 'Pintu 2' },
    { x: 801, side: 'top', label: 'Pintu 3' },
    { x: 1009, side: 'top', label: 'Pintu 4' },
    { x: 1264, side: 'top', label: 'Pintu 5' },
    { x: 1741, side: 'top', label: 'Pintu 6' },
    { x: 81, side: 'bottom', label: 'Pintu 1' },
    { x: 332, side: 'bottom', label: 'Pintu 2' },
    { x: 556, side: 'bottom', label: 'Pintu 3' },
    { x: 793, side: 'bottom', label: 'Pintu 4' },
    { x: 1278, side: 'bottom', label: 'Pintu 5 (Pintu Utama)', main: true },
    { x: 1527, side: 'bottom', label: 'Pintu 6' },
    { x: 1755, side: 'bottom', label: 'Pintu 7' },
  ],
  areas: [
    { x: 42, y: 346, width: 128, height: 272, label: 'PENTAS UTAMA', kind: 'stage' },
    { x: 304, y: 434, width: 52, height: 128, label: 'VVIP', kind: 'feature' },
    { x: 42, y: 640, width: 48, height: 200, label: 'Meja Hadiah', kind: 'feature' },
    { x: 150, y: 704, width: 100, height: 44, label: 'Emcee', kind: 'feature' },
    { x: 106, y: 852, width: 164, height: 72, label: 'Tech PA / ICT', kind: 'tech' },
  ],
  carpet: {
    up: { x: 1240, y: 462, width: 76, height: 478, label: 'Karpet merah' },
    across: { x: 486, y: 462, width: 830, height: 70, label: 'Karpet merah' },
  },
  entrance: { x: 1233, y: 934, width: 90, height: 12, label: 'Pintu Utama' },
  routing: { crossY: 449, rowGap: 42, columnGap: 46 },
  tables: [
    // Meja VVIP (bulat, di sebelah pentas, hujung karpet merah)
    { label: 'VVIP', x: 416, y: 497, kind: 'vip' },
    // Meja 1–100 (daripada TABLE_GRID)
    ...GRID_TABLES,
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
  const block = layout.tables.filter(other => other.x + r > across.x && (other.y < across.y) === upper && (other.x < up.x) === left);
  // Rows are counted from the carpet (above it) or from the entrance (below it): nearest first.
  const rows = [...new Set(block.map(other => other.y))].sort((a, b) => b - a);
  const row = rows.indexOf(table.y) + 1;
  const inRow = block.filter(other => other.y === table.y).map(other => other.x).sort((a, b) => Math.abs(a - up.x) - Math.abs(b - up.x));
  const seat = inRow.indexOf(table.x) + 1;
  const side = left ? 'kiri' : 'kanan';
  if (upper) return { area: `Seberang karpet, sebelah ${side}`, directions: `Ikut karpet merah hingga ke selekoh. Meja ini di seberang karpet, sebelah ${side}: barisan ke-${row} dari karpet, meja ke-${seat} dari karpet.` };
  return { area: `Sebelah ${side} karpet`, directions: `Ikut karpet merah dari Pintu Utama. Meja ini di sebelah ${side} karpet: barisan ke-${row} dari pintu, meja ke-${seat} dari karpet.` };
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

export type TableSeatStatus = 'empty' | 'partial' | 'full' | 'over';
export type TableSeating<T> = { table: HallTable; count: number; limit: number; free: number; status: TableSeatStatus; people: T[] };

/** Every layout table (in layout order) with its preregistered participants and fill state against `limit`. */
export function tableSeating<T extends { no_meja?: string | null }>(rows: T[], limit: number, layout: HallLayout = HALL_LAYOUT): TableSeating<T>[] {
  const people = new Map<string, T[]>();
  for (const row of rows) {
    const table = findHallTable(row.no_meja, layout);
    if (!table) continue;
    const list = people.get(table.label) ?? [];
    list.push(row);
    people.set(table.label, list);
  }
  return layout.tables.map(table => {
    const list = people.get(table.label) ?? [];
    const count = list.length;
    const status: TableSeatStatus = count === 0 ? 'empty' : count < limit ? 'partial' : count === limit ? 'full' : 'over';
    return { table, count, limit, free: Math.max(0, limit - count), status, people: list };
  });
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
