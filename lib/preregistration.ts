import type { PendaftaranPeserta } from '../types/database';

// bahagian_unit is the technical column for the user-facing "Kementerian/Agensi" label.
export type PreregistrationInput = Pick<PendaftaranPeserta, 'nama_pegawai' | 'no_kp' | 'bahagian_unit' | 'emel' | 'jawatan' | 'no_telefon_bimbit' | 'no_meja'>;

export function normalizeIdentity(value: string): string {
  if (!/^[\d\s-]+$/.test(value)) throw new Error('Nombor KP mesti mengandungi 12 digit sahaja.');
  const digits = value.replace(/[\s-]/g, '');
  if (!/^\d{12}$/.test(digits)) throw new Error('Nombor KP mesti mengandungi 12 digit sahaja.');
  return digits;
}

export function maskIdentity(value: string): string {
  return `******-**-${normalizeIdentity(value).slice(-4)}`;
}

export function prepareTableNumber(value: string | null | undefined): string | null {
  const table = value?.trim().replace(/\s+/g, ' ') || null;
  if (table && table.length > 20) throw new Error('No. meja maksimum 20 aksara.');
  return table;
}

export function preparePreregistration(input: { nama_pegawai: string; no_kp: string; bahagian_unit?: string | null; emel?: string | null; jawatan?: string | null; no_telefon_bimbit?: string | null; no_meja?: string | null }): PreregistrationInput {
  const name = input.nama_pegawai.trim().toUpperCase();
  const division = input.bahagian_unit?.trim() || null;
  const job = input.jawatan?.trim() || null;
  const phone = input.no_telefon_bimbit?.trim() || null;
  const email = input.emel?.trim().toLowerCase() || null;
  if (!name || name.length > 200) throw new Error('Nama diperlukan (maksimum 200 aksara).');
  if ((division && division.length > 200) || (job && job.length > 200)) throw new Error('Jawatan dan kementerian/agensi maksimum 200 aksara.');
  if (phone && (phone.length > 30 || !/^\+?[0-9][0-9\s()-]*$/.test(phone) || phone.replace(/\D/g, '').length < 7)) throw new Error('Nombor telefon bimbit tidak sah.');
  if (email && (email.length > 254 || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i.test(email))) throw new Error('Alamat e-mel tidak sah.');
  const table = prepareTableNumber(input.no_meja);
  return { nama_pegawai: name, no_kp: normalizeIdentity(input.no_kp), bahagian_unit: division, emel: email, jawatan: job, no_telefon_bimbit: phone, no_meja: table };
}

function importHeader(value: string): string {
  const key = value.trim().toLowerCase().replace(/\([^)]*pilihan[^)]*\)/g, '').replace(/[\s_./-]/g, '');
  const aliases: Record<string, string> = {
    namapegawai: 'nama_pegawai', namapenuh: 'nama_pegawai', nama: 'nama_pegawai',
    nokp: 'no_kp', nomborkp: 'no_kp', nokadpengenalan: 'no_kp', nomborkadpengenalan: 'no_kp',
    kementerianagensi: 'bahagian_unit', kementerian: 'bahagian_unit', agensi: 'bahagian_unit',
    // Older templates used BAHAGIAN / BAHAGIAN / UNIT for the same column.
    bahagianunit: 'bahagian_unit', bahagian: 'bahagian_unit', unit: 'bahagian_unit',
    nomeja: 'no_meja', nombormeja: 'no_meja', meja: 'no_meja',
    emel: 'emel', email: 'emel',
    jawatan: 'jawatan', notelefonbimbit: 'no_telefon_bimbit',
  };
  return aliases[key] || key;
}

function isImportHeader(header: string[]): boolean {
  const headers = header.map(importHeader);
  return ['nama_pegawai', 'no_kp'].every(key => headers.includes(key)) && new Set(headers).size === headers.length
    && headers.every(key => ['nama_pegawai', 'no_kp', 'jawatan', 'bahagian_unit', 'no_telefon_bimbit', 'emel', 'no_meja'].includes(key));
}

// RFC4180 quoting, plus the separators and display headers used by Excel.
export function parsePreregistrationCsv(source: string): PreregistrationInput[] {
  if (source.length > 2_000_000) throw new Error('Fail terlalu besar. Maksimum 2 MB teks CSV.');
  let text = source.replace(/^\uFEFF/, '');
  const hint = /^sep=([,;\t])\r?\n/i.exec(text);
  if (hint) text = text.slice(hint[0].length);
  const separators = new Map([ [',', 0], [';', 0], ['\t', 0] ]);
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '"') {
      if (inQuotes && text[i + 1] === '"') i++;
      else inQuotes = !inQuotes;
    } else if (!inQuotes) {
      if (text[i] === '\r' || text[i] === '\n') break;
      if (separators.has(text[i])) separators.set(text[i], separators.get(text[i])! + 1);
    }
  }
  const delimiter = hint?.[1] || [...separators].sort((a, b) => b[1] - a[1])[0][0];
  const table: string[][] = [];
  let row: string[] = [], field = '', quoted = false, closed = false;
  const pushRow = () => { row.push(field); if (row.some(cell => cell.trim())) table.push(row); row = []; field = ''; closed = false; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') { quoted = false; closed = true; }
      else field += c;
    } else if (c === delimiter) { row.push(field); field = ''; closed = false; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; pushRow(); }
    else if (c === '"' && !field && !closed) quoted = true;
    else if (c === '"' || closed) throw new Error('Format petikan CSV tidak sah.');
    else field += c;
  }
  if (quoted) throw new Error('Petikan CSV tidak ditutup.');
  pushRow();
  return parsePreregistrationTable(table, 'CSV');
}

function parsePreregistrationTable(table: string[][], format: string, rowNumbers?: number[]): PreregistrationInput[] {
  const [header, ...rows] = table;
  const headers = header?.map(importHeader);
  if (!headers || !isImportHeader(header)) throw new Error(`Lajur ${format} tidak sepadan. Nama penuh dan nombor kad pengenalan diperlukan. Jawatan, kementerian/agensi, telefon bimbit, e-mel dan no. meja ialah pilihan.`);
  if (!rows.length || rows.length > 1000) throw new Error('Import mesti mengandungi 1 hingga 1,000 peserta.');
  const seen = new Set<string>();
  return rows.map((cells, index) => {
    const rowNumber = rowNumbers?.[index + 1] ?? index + 2;
    if (cells.length !== headers.length) throw new Error(`Bilangan lajur baris ${rowNumber} tidak sepadan.`);
    const record = Object.fromEntries(headers.map((key, i) => [key, cells[i]]));
    let parsed: PreregistrationInput;
    try {
      parsed = preparePreregistration({nama_pegawai:record.nama_pegawai,no_kp:record.no_kp,bahagian_unit:record.bahagian_unit,emel:record.emel,jawatan:record.jawatan,no_telefon_bimbit:record.no_telefon_bimbit,no_meja:record.no_meja});
    }
    catch (error) { throw new Error(`Baris ${rowNumber}: ${error instanceof Error ? error.message : 'Maklumat tidak sah.'}`); }
    if (seen.has(parsed.no_kp)) throw new Error(`Nombor KP berulang pada baris ${rowNumber}.`);
    seen.add(parsed.no_kp);
    return parsed;
  });
}

export const EXCEL_FILE_ACCEPT = '.xlsx,.xls,.xlsm,.xlsb,.xltx,.xltm,.xlt,.xlam,.xla,.xlm,.xlw,.xml';

export async function parsePreregistrationExcel(data: ArrayBuffer, filename: string): Promise<PreregistrationInput[]> {
  if (data.byteLength > 2_000_000) throw new Error('Fail terlalu besar. Maksimum 2 MB.');
  if (!EXCEL_FILE_ACCEPT.split(',').some(extension => filename.toLowerCase().endsWith(extension))) throw new Error('Pilih fail Excel yang disokong. Fail CSV tidak diterima.');
  // SheetJS also reads plain text. Require an Excel container or SpreadsheetML
  // signature so renaming a CSV file cannot bypass the Excel-only upload.
  const bytes = new Uint8Array(data);
  const zip = bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 3 && bytes[3] === 4;
  const compound = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1].every((value, index) => bytes[index] === value);
  const biff = bytes[0] === 9 && [0, 2, 4, 8].includes(bytes[1]);
  const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8';
  const xml = !zip && !compound && !biff && new TextDecoder(encoding).decode(bytes).includes('urn:schemas-microsoft-com:office:spreadsheet');
  if (!zip && !compound && !biff && !xml) throw new Error('Fail Excel tidak sah atau rosak. Sila gunakan templat Excel.');
  const XLSX = await import('xlsx');
  if (compound || biff) XLSX.set_cptable(await import('xlsx/dist/cpexcel'));
  let workbook: import('xlsx').WorkBook;
  try {
    workbook = XLSX.read(data, { type: 'array', cellNF: true, cellFormula: true });
  } catch {
    throw new Error('Fail Excel tidak dapat dibaca. Pastikan fail tidak rosak atau dilindungi kata laluan.');
  }
  // Select the first participant table; unrelated quota/notes sheets may contain errors.
  const sheet = workbook.SheetNames.map(name => workbook.Sheets[name]).find(candidate => {
    let firstRow = Infinity;
    const header = new Map<number, string>();
    for (const address of Object.keys(candidate)) {
      if (!/^[A-Z]+\d+$/.test(address)) continue;
      const cell = candidate[address] as import('xlsx').CellObject;
      if (cell.v == null || !String(cell.v).trim()) continue;
      const { r, c } = XLSX.utils.decode_cell(address);
      if (r < firstRow) { firstRow = r; header.clear(); }
      if (r === firstRow) header.set(c, String(cell.v));
    }
    return isImportHeader([...header].sort(([a], [b]) => a - b).map(([, value]) => value));
  });
  if (!sheet) throw new Error('Lajur Excel tidak sepadan. Tiada helaian peserta dengan header nama penuh dan nombor kad pengenalan.');
  // Walk populated cells, not the declared sheet range: blank formatting and
  // separators must not count as participants or require scanning a million rows.
  const populated = new Map<number, Map<number, import('xlsx').CellObject>>();
  let firstColumn = Infinity, lastColumn = -1;
  for (const address of Object.keys(sheet)) {
    if (!/^[A-Z]+\d+$/.test(address)) continue;
    const cell = sheet[address] as import('xlsx').CellObject;
    const { r, c } = XLSX.utils.decode_cell(address);
    // Read only Excel's saved result; never evaluate formula expressions here.
    if ((cell.f || cell.F) && cell.v == null) throw new Error(`Baris ${r + 1} (${address}): Hasil formula belum disimpan. Kira semula dan simpan fail dalam Excel, atau tampal sebagai nilai sebelum import.`);
    if (cell.t === 'e') throw new Error(`Baris ${r + 1} (${address}): Sel mengandungi ralat Excel. Betulkan sel ini sebelum import.`);
    if (cell.v == null || !String(cell.v).trim()) continue;
    if (!populated.has(r)) populated.set(r, new Map());
    populated.get(r)!.set(c, cell);
    firstColumn = Math.min(firstColumn, c); lastColumn = Math.max(lastColumn, c);
    if (populated.size > 1001) throw new Error('Import mesti mengandungi 1 hingga 1,000 peserta.');
  }
  if (lastColumn - firstColumn > 6) throw new Error('Lajur Excel tidak sepadan. Gunakan templat Excel.');
  const orderedRows = [...populated].sort(([a], [b]) => a - b);
  const headerCells = orderedRows[0]?.[1];
  const identityColumn = headerCells && [...headerCells].find(([, cell]) => importHeader(String(cell.v)) === 'no_kp')?.[0];
  const table = orderedRows.map(([row, cells], index) => {
    const values: string[] = [];
    for (let column = firstColumn; column <= lastColumn; column++) {
      const cell = cells.get(column);
      if (cell?.t === 'n' && index > 0 && column === identityColumn) {
        if (!Number.isSafeInteger(cell.v) || Number(cell.v) < 0) throw new Error(`Baris ${row + 1}: Nombor KP mesti mengandungi 12 digit sahaja.`);
        // Only explicit zero padding may add leading digits. Other display
        // formats can round numbers or replace their value with literal text.
        const digits = String(cell.v);
        const format = typeof cell.z === 'string' ? cell.z.replace(/\\-|"-"|-/g, '') : '';
        values.push(/^0+$/.test(format) ? digits.padStart(format.length, '0') : digits);
      } else values.push(cell ? XLSX.utils.format_cell(cell) : '');
    }
    return values;
  });
  return parsePreregistrationTable(table, 'Excel', orderedRows.map(([row]) => row + 1));
}

export async function createPreregistrationExcelTemplate(): Promise<ArrayBuffer> {
  const XLSX = await import('xlsx');
  const sheet = XLSX.utils.aoa_to_sheet([
    ['NAMA PENUH', 'JAWATAN', 'KEMENTERIAN/AGENSI', 'NO. KAD PENGENALAN', 'NO. TELEFON BIMBIT', 'NO. MEJA'],
    ['PESERTA CONTOH', 'PEGAWAI CONTOH', 'KEMENTERIAN CONTOH', '001231140001', '0123456789', '1'],
  ]);
  // Preserve leading zeros in identifiers and mobile numbers; table labels stay as typed (e.g. 'VIP 1').
  for (let row = 2; row <= 1001; row++) {
    sheet[`D${row}`] = { t: 's', v: row === 2 ? '001231140001' : '', z: '@' };
    sheet[`E${row}`] = { t: 's', v: row === 2 ? '0123456789' : '', z: '@' };
    sheet[`F${row}`] = { t: 's', v: row === 2 ? '1' : '', z: '@' };
  }
  sheet['!ref'] = 'A1:F1001';
  sheet['!cols'] = [{ wch: 32 }, { wch: 32 }, { wch: 32 }, { wch: 24 }, { wch: 24 }, { wch: 14 }];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, 'Peserta');
  return XLSX.write(workbook, { type: 'array', bookType: 'xlsx' });
}

/** Domain rasmi aplikasi. Kad yang dicetak dengan domain lama masih sah selepas tukar domain. */
export const APP_ORIGINS = ['https://pengiktirafanarpa2026.vercel.app', 'https://anugeraharpakebangsaan2026.vercel.app'] as const;

export function extractCardToken(value: string, origin: string | readonly string[]): string | null {
  const valid = (token: string) => /^PAS-(?:[a-f0-9]{8}|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i.test(token);
  if (valid(value)) return value;
  try {
    const url = new URL(value);
    const allowed = (typeof origin === 'string' ? [origin] : origin).map((o) => new URL(o).origin);
    if (!allowed.includes(url.origin) || url.search || url.hash || url.username || url.password) return null;
    const match = /^\/(?:kad|pasport)\/([^/]+)$/.exec(url.pathname);
    const token = match ? decodeURIComponent(match[1]) : '';
    return valid(token) ? token : null;
  } catch { return null; }
}
