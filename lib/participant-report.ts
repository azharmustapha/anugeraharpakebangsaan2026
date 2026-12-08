export async function createParticipantReportExcel(rows: string[][], attendanceOnly = false): Promise<ArrayBuffer> {
  const XLSX = await import('xlsx');
  // String cells keep participant-supplied values literal, including leading '='.
  const sheet = XLSX.utils.aoa_to_sheet([
    ['NAMA PEGAWAI', 'KEMENTERIAN/AGENSI', 'E-MEL', 'STATUS', 'NO. PESERTA', 'NO. MEJA', 'WAKTU HADIR'],
    ...rows,
  ]);
  sheet['!cols'] = [{ wch: 40 }, { wch: 36 }, { wch: 36 }, { wch: 16 }, { wch: 16 }, { wch: 14 }, { wch: 30 }];
  sheet['!autofilter'] = { ref: sheet['!ref']! };
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, attendanceOnly ? 'Kehadiran' : 'Status Peserta');
  return XLSX.write(workbook, { type: 'array', bookType: 'xlsx' });
}
